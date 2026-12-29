// Uses a disposable local owner studio. Only image uploads to its private Library can write.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { chromium } from "playwright-core";
import sharp from "sharp";

const [route,mode,port]=process.argv.slice(2);
const files={
  "character-sheet":["start","reference","cast","details"],
  "influencer":["start","choices","restored","cleared"],
}[route];
assert(files);
const isSheet=route==="character-sheet";
const widths=[390,1440];
const dir="coverage/review-"+route+"/";
const image="coverage/region-edit/390-edit-source.png";
const brief="An adult architect with a navy waistcoat and a lapel pin";
const hash=buffer=>createHash("sha256").update(buffer).digest("hex");
const hashes=width=>files.map(file=>hash(readFileSync(dir+width+"-"+file+".png")));

async function exercise(page,width,origin,network){
  const role=(type,name)=>page.getByRole(type,{name,exact:true});
  const button=name=>role("button",name);
  const tab=name=>role("tab",name);
  const input=name=>role("textbox",name);
  const capture=async label=>{
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await page.screenshot({path:dir+width+"-"+label+".png"});
  };
  const attach=async locator=>{
    const res=page.waitForResponse(r=>r.url()===origin+"/api/uploads" && r.request().method()==="POST");
    await locator.setInputFiles(image);
    return await res;
  };
  const add=async locator=>{
    const response=await attach(locator);
    assert(response.ok(),"Library upload failed");
    const preview=locator.locator("..").locator('img[src^="/api/files/"]').last();
    const reference=isSheet ? page.locator('main img[src^="/api/files/"]').first() : preview;
    const url=await reference.getAttribute("src");
    assert(url.startsWith("/api/files/"));
    const data=await fetch(origin+url,{redirect:"error"});
    assert.equal(hash(Buffer.from(await data.arrayBuffer())),hash(readFileSync(image)));
  };
  await page.goto(origin+"/"+route,{waitUntil:"domcontentloaded"});
  await page.locator("main").waitFor();
  await page.waitForLoadState("load");
  await page.waitForTimeout(550);
  await capture("start");
  if(isSheet){
    const ref=page.locator('input[type="file"][multiple]').first();
    await button("Create sheet").click();
    await page.getByText("Choose at least one image",{exact:true}).waitFor();
    assert.equal((await attach(ref)).status(),503);
    await button("Remove photo 1").waitFor({state:"detached"});
    await add(ref);
    await button("Remove photo 1").waitFor();
    await input("Details").fill("Preserve the brass pin");
    await page.waitForFunction(()=>JSON.parse(sessionStorage.getItem("fuobe:kept:character-sheet"))?.refs?.length===1);
    await page.reload();
    await button("Remove photo 1").waitFor();
    assert.equal(await input("Details").inputValue(),"Preserve the brass pin");
    await capture("reference");
    await button("Remove photo 1").click();
    await tab("Build from scratch").click();
    await button("Randomize").click();
    await page.getByText("Cast randomized",{exact:true}).waitFor();
    await capture("cast");
    await button("Reset").click();
    await tab("From a description").click();
    await input("Who is in the scene?").fill(brief);
    await page.waitForFunction(s=>JSON.parse(sessionStorage.getItem("fuobe:kept:character-sheet"))?.brief===s,brief);
    await page.reload();
    await page.waitForFunction(s=>document.querySelector("textarea")?.value===s,brief);
    await capture("details");
    await tab("From Reference").click();
    assert.equal(await button("Remove photo 1").count(),0);
    await input("Details").waitFor();
  }else{
    await button("Shuffle").click();
    await page.getByRole("list",{name:"Your picks"}).waitFor();
    await role("radio","From a reference").click();
    const ref=page.locator('input[type="file"]:not([multiple])').first();
    assert.equal((await attach(ref)).status(),503);
    await button("Remove reference image").waitFor({state:"detached"});
    await add(ref);
    await button("Remove reference image").waitFor();
    await add(page.locator('input[type="file"][multiple]').first());
    await button("Remove clothing reference 1").waitFor();
    await page.getByPlaceholder(/Who are they/).fill(brief);
    await capture("choices");
    await page.goto(origin+"/ai-influencer-studio");
    await button("Remove reference image").waitFor();
    await button("Remove clothing reference 1").waitFor();
    assert.equal(await page.getByPlaceholder(/Who are they/).inputValue(),brief);
    await page.getByPlaceholder(/Who are they/).scrollIntoViewIfNeeded();
    await capture("restored");
    await button("Remove reference image").click();
    await button("Remove clothing reference 1").click();
    await role("radio","From scratch").click();
    await page.reload();
    await page.waitForFunction(s=>document.querySelector("textarea")?.value===s,brief);
    assert.equal(await button("Remove clothing reference 1").count(),0);
    assert.equal(await role("radio","From scratch").getAttribute("aria-checked"),"true");
    await capture("cleared");
  }
  assert.deepEqual(network.errors,[]);
  assert.equal(network.posts,0);
  assert.equal(network.uploads,isSheet?2:3);
  return {width,files:hashes(width),...network};
}
async function run(){
  assert(mode==="--run" && /^\d+$/.test(port));
  const origin="http://127.0.0.1:"+port;
  const status=await (await fetch(origin+"/api/status",{redirect:"error"})).json();
  assert(!status.viewer&&!status.pool&&!status.remote&&status.demoMode==="off");
  mkdirSync(dir,{recursive:true});
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
  const rows=[];
  try{
    for(const width of widths){
      const page=await browser.newPage({viewport:{width,height:width===390?844:900},isMobile:width===390,hasTouch:width===390,reducedMotion:"reduce",serviceWorkers:"block"});
      const network={errors:[],uploads:0,posts:0};
      page.setDefaultTimeout(18000);
      page.on("pageerror",e=>network.errors.push(e.message));
      await page.route("**/*",async handler=>{
        const r=handler.request(),url=new URL(r.url());
        if(url.origin!==origin)return handler.abort();
        if(isSheet && url.pathname==="/api/auth/me")await new Promise(done=>setTimeout(done,320));
        if(r.method()==="GET"||r.method()==="HEAD")return handler.continue();
        if(r.method()==="POST"&&url.pathname==="/api/uploads"){
          if(++network.uploads===1)return handler.fulfill({status:503,json:{error:"Upload interrupted"}});
          return handler.continue();
        }
        if(url.searchParams.get("preview")==="1")return handler.fulfill({status:503,json:{error:"Preview disconnected"}});
        if(url.pathname.startsWith("/api/"))network.posts++;
        return handler.abort();
      });
      try{
        rows.push(await exercise(page,width,origin,network));
        console.log(width,route,"recovered reference and editable draft");
      }catch(e){
        await page.screenshot({path:dir+width+"-failure.png"});
        console.error(network);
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
  assert.equal(row.uploads,isSheet?2:3);
  assert.deepEqual(row.errors,[]);
  assert.equal(row.posts,0);
  assert.deepEqual(row.files,hashes(row.width));
  for(const name of files)assert.equal((await sharp(dir+row.width+"-"+name+".png").metadata()).width,row.width);
}
console.log(route,"both widths checked, no inference");
