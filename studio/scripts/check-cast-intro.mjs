import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync,readFileSync,writeFileSync } from "node:fs";
import { chromium } from "playwright-core";

const out="coverage/cast-entry/";
const widths=[390,1440];
const sizes={
  390:[[16,181,358,56],[40,584,310,100],[98,708,195,56],[125,796,141,28]],
  1440:[[240,350,960,96],[240,454,416,80],[240,558,211,56],[650,864,141,28]],
};
const hash=data=>createHash("sha256").update(data).digest("hex");
const [run,port]=process.argv.slice(2);
if(run==="--run"){
  assert(/^\d+$/.test(port));
  mkdirSync(out,{recursive:true});
  const origin="http://127.0.0.1:"+port;
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
  const rows=[];
  try{
    for(const width of widths){
      const page=await browser.newPage({viewport:{width,height:width===390?844:900},serviceWorkers:"block",reducedMotion:"reduce"});
      page.setDefaultTimeout(18000);
      const errors=[];
      page.on("pageerror",e=>errors.push(e.message));
      await page.route("**/*",r=>r.request().url().startsWith(origin+"/")&&["HEAD","GET"].includes(r.request().method())?r.continue():r.abort());
      await page.goto(origin+"/ai-influencer",{waitUntil:"domcontentloaded"});
      const hero=page.locator('[role="main"] section').first();
      await hero.waitFor();
      await page.evaluate(()=>document.fonts.ready);
      const geometry=await hero.locator("h1,p,a").evaluateAll(nodes=>nodes.map(node=>{
        const {left,top,width,height}=node.getBoundingClientRect();
        return [left,top,width,height].map(Math.round);
      }));
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      const shot=await page.screenshot({path:out+width+".png",animations:"disabled"});
      console.log(width,geometry);
      await hero.getByText("Explore tools").click();
      const rail=page.getByRole("region",{name:"Character tools"});
      const next=rail.getByRole("button",{name:"Next tool"});
      const prev=rail.getByRole("button",{name:"Previous tool"});
      const targets=[];
      for(let i=0;i<3;i++){
        targets.push(await rail.getByRole("link").getAttribute("href"));
        await next.click();
      }
      await prev.click();
      assert.equal(await rail.getByRole("link").getAttribute("href"),targets[2]);
      await hero.getByText("Create a character").click();
      await page.waitForURL(origin+"/influencer");
      await page.getByRole("radio",{name:"From scratch"}).waitFor();
      assert.deepEqual(errors,[]);
      rows.push({width,targets,geometry,sha:hash(shot)});
      await page.close();
    }
    writeFileSync(out+"evidence.json",JSON.stringify(rows,null,2)+"\n");
  } finally {await browser.close();}
}
const evidence=JSON.parse(readFileSync(out+"evidence.json"));
assert.deepEqual(evidence.map(r=>r.width),widths);
for(const r of evidence){
  assert.equal(r.sha,hash(readFileSync(out+r.width+".png")));
  assert.deepEqual(r.targets,["/influencer","/character-sheet","/fashion-factory"]);
  const differences=r.geometry.flat().map((value,i)=>value-sizes[r.width].flat()[i]);
  assert.equal(differences.length,16);
  assert(differences.every(n=>Math.abs(n)<=1),"Check hero "+r.width+": "+differences);
}
console.log("Character entry, tool carousel and handoff passed at 390 and 1440.");
