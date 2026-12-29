// Use an isolated local installation of the studio with ComfyUI connected. This review never starts a job.
import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { chromium } from "playwright-core";
import { createHash } from "node:crypto";

const output="coverage/workflow-list/";
const index=JSON.parse(readFileSync("workflows/comfyui/requirements.json"));
const ids=Object.keys(index.workflows).sort();
const widths=[390,1440];
const hash=file=>createHash("sha256").update(readFileSync(file)).digest("hex");
const [cmd,port] = process.argv.slice(2);
if(cmd==="--run"){
  assert(/^\d+$/.test(port));
  const origin="http://127.0.0.1:"+port;
  const status=await (await fetch(origin+"/api/status",{redirect:"error"})).json();
  assert(status.providers.comfyui.configured && !status.pool && !status.viewer && !status.remote && status.demoMode==="off");
  mkdirSync(output,{recursive:true});
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
  const results=[];
  try {
    for(const width of widths){
      const page=await browser.newPage({viewport:{width,height:width===390?844:900},serviceWorkers:"block",reducedMotion:"reduce"});
      const attempted=[];
      page.setDefaultTimeout(24000);
      await page.route("**/*",route=>{
        const req=route.request(),url=new URL(req.url());
        if(url.origin!==origin)return route.abort();
        if(["GET","HEAD"].includes(req.method()) || req.method()==="POST" && url.pathname==="/api/gpu/check") return route.continue();
        attempted.push(url.pathname);
        return route.abort();
      });
      const snap=async id=>{
        const file=output+width+"-"+id+".png";
        await page.evaluate(()=>document.fonts.ready);
        assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
        await page.screenshot({path:file,animations:"disabled"});
        return hash(file);
      };
      try{
        await page.goto(origin+"/connect",{waitUntil:"domcontentloaded"});
        await page.getByText("Advanced · Check all "+ids.length+" workflows",{exact:true}).click();
        const list=page.getByRole("list",{name:"Workflow checks"});
        const heads=list.getByRole("heading");
        assert.deepEqual(await heads.allTextContents(),ids);
        const search=page.getByLabel("Find a workflow",{exact:true});
        const filter=page.getByLabel("Workflow check",{exact:true});
        await filter.selectOption("unchecked");
        const unchecked=await heads.allTextContents();
        assert.deepEqual(unchecked,ids.filter(id=>!index.workflows[id].validated));
        await filter.selectOption("clear");
        const passed=await heads.allTextContents();
        await filter.selectOption("gaps");
        assert.deepEqual([...passed,...await heads.allTextContents()].sort(),ids);
        await filter.selectOption("all");
        await search.fill("missing-123xyz");
        await page.getByText(/No matches. Try another name/).waitFor();
        await search.fill("z image turbo");
        const name="z-image-turbo-t2i";
        const row=list.getByRole("button",{name:"Review setup for "+name,exact:true});
        await row.scrollIntoViewIfNeeded();
        const filtered=await snap("filtered");
        const [response]=await Promise.all([page.waitForResponse(r=>r.url()===origin+"/api/gpu/plan?ref="+encodeURIComponent("workflow:"+name)),row.click()]);
        assert(response.ok());
        await page.getByRole("dialog").last().getByText(name,{exact:false}).first().waitFor();
        const plan=await snap("plan");
        await page.keyboard.press("Escape");
        await search.fill("");
        assert.deepEqual(await heads.allTextContents(),ids);
        assert.deepEqual(attempted,[]);
        results.push({width,filtered,plan,ids,passed,unchecked});
      }catch(e){
        console.error(width,(await page.locator("body").innerText()).slice(-410),attempted);
        await page.screenshot({path:output+"failed.png"});
        throw e;
      }finally{await page.close();}
    }
  }finally{await browser.close();}
  writeFileSync(output+"review.json",JSON.stringify(results,null,2)+"\n");
}
const review=JSON.parse(readFileSync(output+"review.json"));
assert.deepEqual(review.map(r=>r.width),widths);
for (const row of review){
  assert.deepEqual(row.ids,ids);
  assert.deepEqual(row.unchecked,ids.filter(id=>!index.workflows[id].validated));
  for(const name of ["filtered","plan"])assert.equal(row[name],hash(output+row.width+"-"+name+".png"));
}
console.log("All",ids.length,"workflows listed. Search, filters and setup plan tested at",widths.join(" and "));
