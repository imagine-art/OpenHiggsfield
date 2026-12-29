// Creates and deletes only this run's disposable projects. All generation routes are blocked.
import assert from "node:assert/strict";
import { createHash,randomUUID } from "node:crypto";
import { mkdirSync,readFileSync,writeFileSync } from "node:fs";
import { chromium } from "playwright-core";
import sharp from "sharp";
const [mode,port]=process.argv.slice(2);
const dir="coverage/studio-swap/";
const key="/api/swap-studio/projects";
const image="coverage/region-edit/390-edit-source.png";
const widths=[390,1440];
const hash=bytes=>createHash("sha256").update(bytes).digest("hex");
const files=["create","retry","restored","removed","missing"];
const filesFor=width=>files.map(f=>hash(readFileSync(dir+width+"-"+f+".png")));
async function run(){
  assert(mode==="--run" && /^\d+$/.test(port));
  const origin="http://127.0.0.1:"+port;
  const get=path=>{
    assert(new URL(path,origin).origin===origin && path.startsWith("/api/"));
    return fetch(origin+path,{redirect:"error"});
  };
  const status=await (await get("/api/status")).json();
  assert(!status.viewer&&!status.pool&&!status.remote&&status.demoMode==="off");
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
  const rows=[];
  mkdirSync(dir,{recursive:true});
  try{
    for(const width of widths){
      let id="",uploads=0,updates=0;
      const errors=[];
      const name="Review "+randomUUID().slice(0,7);
      const description="A stage performer wearing a fitted navy jacket";
      const page=await browser.newPage({viewport:{width,height:width===390?844:900},isMobile:width===390,hasTouch:width===390,reducedMotion:"reduce",serviceWorkers:"block"});
      page.setDefaultTimeout(14000);
      page.on("pageerror",e=>errors.push(e.message));
      await page.route("**/*",handler=>{
        const req=handler.request(),url=new URL(req.url());
        if(url.origin!==origin)return handler.abort();
        if(["GET","HEAD"].includes(req.method()))return handler.continue();
        if(req.method()==="POST"&&url.pathname===key&&!id&&req.postDataJSON().name===name&&req.postDataJSON().engine==="open")return handler.continue();
        if(id && url.pathname===key+"/"+id){
          if(req.method()==="DELETE")return handler.continue();
          if(req.method()==="PATCH"&&["character","rename"].includes(req.postDataJSON().type)){
            updates++;
            return handler.continue();
          }
        }
        if(req.method()==="POST" && url.pathname==="/api/uploads"){
          if(++uploads===1)return handler.fulfill({status:503,json:{error:"Upload interrupted. Try again."}});
          return handler.continue();
        }
        return handler.abort();
      });
      const capture=async label=>{
        assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
        await page.screenshot({path:dir+width+"-"+label+".png"});
      };
      const button=name=>page.getByRole("button",{name,exact:true});
      const title=page.getByRole("textbox",{name:"Project name",exact:true});
      const text=page.getByRole("textbox",{name:/Description/}).first();
      const save=async action=>{
        const done=page.waitForResponse(r=>r.url()===origin+key+"/"+id&&r.request().method()==="PATCH");
        await action();
        assert((await done).ok());
      };
      try{
        await page.goto(origin+"/character-swap");
        await title.fill(name);
        await capture("create");
        await button("New project · your GPU").click();
        await page.waitForURL(/\/character-swap\/[\w-]+$/);
        id=new URL(page.url()).pathname.split("/").at(-1);
        const view=await (await get(key+"/"+id)).json();
        assert.equal(view.project.name,name);
        await save(async()=>{await title.fill(name+" edited");await title.press("Enter");});
        await save(async()=>{await text.fill(description);await text.blur();});
        const file=page.locator('input[type=file][accept="image/*"]');
        const refused=page.waitForResponse(r=>r.status()===503&&r.url()===origin+"/api/uploads");
        await file.setInputFiles(image);
        await refused;
        await button("Add a picture of your character").scrollIntoViewIfNeeded();
        await capture("retry");
        await save(()=>file.setInputFiles(image));
        await page.reload();
        const replace=button("Replace the character picture");
        await replace.waitFor();
        assert.equal(await title.inputValue(),name+" edited");
        assert.equal(await text.inputValue(),description);
        const url=await replace.locator("img").getAttribute("src");
        assert.equal(hash(Buffer.from(await (await get(url)).arrayBuffer())),hash(readFileSync(image)));
        await replace.scrollIntoViewIfNeeded();
        await capture("restored");
        await save(()=>button("Remove character picture").click());
        await page.reload();
        await button("Add a picture of your character").waitFor();
        assert.equal(await text.inputValue(),description);
        await capture("removed");
        await page.goto(origin+"/character-swap");
        await button("Delete "+name+" edited").click();
        const deleted=page.waitForResponse(r=>r.request().method()==="DELETE"&&r.url()===origin+key+"/"+id);
        await button("Delete").click();
        assert((await deleted).ok());
        assert.equal((await get(key+"/"+id)).status,404);
        await page.goto(origin+"/character-swap/"+id);
        // The server's ownership check handles a fresh navigation before the client cache is used.
        await page.getByRole("heading",{name:"This page isn’t here",exact:true}).waitFor();
        await page.getByRole("link",{name:"Back to Home"}).waitFor();
        assert.equal(await title.count(),0);
        await capture("missing");
        assert.deepEqual(errors,[]);
        assert.deepEqual([uploads,updates],[2,4]);
        rows.push({width,uploads,updates,files:filesFor(width)});
        console.log(width,"project saved, recovered, cleared and removed");
      }catch(e){
        await page.screenshot({path:dir+width+"-failure.png"});
        console.error({errors,uploads,updates});
        throw e;
      }finally{await page.close();}
    }
    writeFileSync(dir+"review.json",JSON.stringify(rows,null,2)+"\n");
  }finally{await browser.close();}
}
if(mode)await run();
const rows=JSON.parse(readFileSync(dir+"review.json","utf8"));
assert.deepEqual(rows.map(r=>r.width),widths);
for(const row of rows){
  assert.deepEqual([row.uploads,row.updates],[2,4]);
  assert.deepEqual(row.files,filesFor(row.width));
  for(const f of files)assert.equal((await sharp(dir+row.width+"-"+f+".png").metadata()).width,row.width);
}
console.log("Character Swap projects verified. No generation.");
