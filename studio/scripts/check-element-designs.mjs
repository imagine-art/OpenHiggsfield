// Visit /elements and edit original descriptions with a disposable owner workspace. No job submission.
import assert from "node:assert/strict";
import { randomBytes, createHash } from "node:crypto";
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { chromium } from "playwright-core";

const folder="coverage/element-designs/";
const [flag,port]=process.argv.slice(2);
const hash=bytes=>createHash("sha256").update(bytes).digest("hex");
const types=["character","location","prop","style"];
const widths=[390,1440];
async function run(){
  assert.equal(flag,"--run");
  assert(/^\d+$/.test(port));
  const origin="http://127.0.0.1:"+port;
  const get=path=>fetch(origin+path,{redirect:"error"});
  const status=await (await get("/api/status")).json();
  assert(!status.pool && !status.remote && !status.viewer && status.demoMode==="off");
  mkdirSync(folder,{recursive:true});
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
  const rows=[];
  try{
    for(const width of widths){
      const mobile=width===390;
      const page=await browser.newPage({viewport:{width,height:mobile?844:900},hasTouch:mobile,isMobile:mobile,serviceWorkers:"block",reducedMotion:"reduce"});
      page.setDefaultTimeout(40000);
      // Keep dev hot-reload messages from navigating a test page during a source rebuild.
      await page.routeWebSocket(/\/_next\/(?:webpack-)?hmr(?:\?|$)/,()=>{});
      const name="Local"+randomBytes(5).toString("hex");
      const record={width,types:[],captures:{},errors:[]};
      let id;
      page.on("pageerror",e=>record.errors.push(e.message.slice(0,120)));
      const snap=async label=>{
        await page.waitForTimeout(250);
        assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
        record.captures[label]=hash(await page.screenshot({path:folder+width+"-"+label+".png",animations:"disabled"}));
      };
      await page.route("**/*",route=>{
        const r=route.request(),u=new URL(r.url());
        if(u.origin!==origin)return route.abort();
        if(["GET","HEAD"].includes(r.method()))return route.continue();
        if(r.method()==="POST" && u.pathname==="/api/elements" && r.postDataJSON().name===name && !id)return route.continue();
        if(/generations|training|providers|uploads/.test(u.pathname))record.errors.push(u.pathname);
        return route.abort();
      });
      try{
        for (const [i,kind] of types.entries()){
          await page.goto(origin+"/elements",{waitUntil:"domcontentloaded"});
          const box=page.getByRole("region",{name:"Design from words"});
          await box.waitFor();
          await page.evaluate(()=>document.fonts.ready);
          await page.waitForTimeout(550);
          const designs=box.getByRole("link");
          assert.equal(await designs.count(),4);
          await designs.nth(i).scrollIntoViewIfNeeded();
          if(!i) await snap("list");
          await designs.nth(i).click();
          const form=page.getByRole("dialog");
          await form.waitFor();
          const params=new URL(page.url()).searchParams;
          assert.equal(params.get("kind"),kind);
          assert.equal(params.get("new"),"1");
          assert((await form.locator("textarea").inputValue()).length>60);
          assert((await form.getByLabel("Name",{exact:true}).inputValue()).length>2);
          const create=form.getByRole("button",{name:"Create "+kind,exact:true});
          assert(await create.isEnabled());
          record.types.push(kind);
          if(!i){
            await form.getByLabel("Name",{exact:true}).fill(name);
            await snap("draft");
            const response=page.waitForResponse(r=>r.url()===origin+"/api/elements"&&r.request().method()==="POST");
            await create.click();
            const saved=await response;
            assert.equal(saved.status(),201);
            const item=await saved.json();
            assert.equal(item.name,name);
            assert.deepEqual(item.references,[]);
            id=item.id;
            await form.waitFor({state:"hidden"});
            await page.reload({waitUntil:"domcontentloaded"});
            await page.getByRole("link",{name:"Open "+name,exact:true}).waitFor();
            assert.equal(await form.count(),0);
            await snap("reopened");
          }else{
            await page.keyboard.press("Escape");
            await form.waitFor({state:"hidden"});
            assert(!new URL(page.url()).searchParams.has("new"));
          }
        }
        const absent=await get("/elements/start/description-that-does-not-exist");
        record.unknown=absent.status;
        assert.equal(record.unknown,404);
        assert.deepEqual(record.errors,[]);
        console.log(width,"four text designs, save, reload, dismiss and unknown address passed");
        rows.push(record);
      }catch(error){
        console.error(page.url(),record.errors,(await page.locator("body").innerText()).slice(-320));
        await page.screenshot({path:folder+width+"-failure.png"}).catch(()=>{});
        throw error;
      }finally{
        await page.close();
        if(id && /^[\w-]{10}$/.test(id)){
          const path="/api/elements/"+id;
          const saved=await (await get(path)).json();
          if(saved.id===id && saved.name===name) assert.equal((await fetch(origin+path,{method:"DELETE",redirect:"error"})).status,204);
        }
      }
    }
    writeFileSync(folder+"review.json",JSON.stringify(rows,null,2)+"\n");
  }finally{await browser.close();}
}
if(flag)await run();
const rows=JSON.parse(readFileSync(folder+"review.json"));
assert.deepEqual(rows.map(r=>r.width),widths);
for(const row of rows){
  assert.deepEqual(row.types,types);
  assert.equal(row.unknown,404);
  assert.deepEqual(row.errors,[]);
  for(const label of ["list","draft","reopened"])assert.equal(hash(readFileSync(folder+row.width+"-"+label+".png")),row.captures[label]);
}
console.log("Verified eight editable designs and both saved characters.");
