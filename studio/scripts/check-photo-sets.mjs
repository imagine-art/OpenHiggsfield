// Uses a disposable local owner studio. Only image uploads to its private Library can write.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { chromium } from "playwright-core";
import sharp from "sharp";

const [route,mode,port]=process.argv.slice(2);
const files={
  "fashion-factory":["start","character","reference","restored"],
  "photodump":["start","subject","reference","restored","empty"],
}[route];
assert(files);
const fashion=route==="fashion-factory";
const widths=[390,1440];
const dir="coverage/review-"+route+"/";
const image="coverage/region-edit/390-edit-source.png";
const hash=buffer=>createHash("sha256").update(buffer).digest("hex");
const hashes=width=>files.map(file=>hash(readFileSync(dir+width+"-"+file+".png")));

async function exercise(page,width,origin,network){
  const role=(type,name)=>page.getByRole(type,{name,exact:true});
  const button=name=>role("button",name);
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
    const reference=page.locator((fashion?'[role="dialog"]':'section[aria-label="Add your photo"]')+' img[src^="/api/files/"]').last();
    const url=await reference.getAttribute("src");
    assert(url.startsWith("/api/files/"));
    const data=await fetch(origin+url,{redirect:"error"});
    assert.equal(hash(Buffer.from(await data.arrayBuffer())),hash(readFileSync(image)));
  };
  await page.goto(origin+"/"+route,{waitUntil:"domcontentloaded"});
  await page.waitForLoadState("load");
  await page.waitForTimeout(590);
  await capture("start");
  if(fashion){
    const template=page.getByRole("radio").first();
    const title=await template.innerText();
    const next=button("Continue").last();
    assert(await next.isDisabled());
    await template.click();
    assert.equal(await template.getAttribute("aria-checked"),"true");
    await next.click();
    const character=role("heading","Pick your character");
    await character.waitFor();
    await button("Next").click();
    await page.getByText("Pick or create a character first",{exact:true}).waitFor();
    await capture("character");
    await button("New character").click();
    const popup=page.getByRole("dialog");
    const input=popup.locator('input[type="file"]');
    await role("textbox","Character name").fill("Private test card");
    const remove=button("Remove photo 1");
    assert(await button("Save character").isDisabled());
    assert.equal((await attach(input)).status(),503);
    await remove.waitFor({state:"detached"});
    await add(input);
    await remove.waitFor();
    assert(await button("Save character").isEnabled());
    await capture("reference");
    await remove.click();
    assert(await button("Save character").isDisabled());
    await page.keyboard.press("Escape");
    await popup.waitFor({state:"hidden"});
    await page.reload();
    await character.waitFor();
    await button("Start over").click();
    await template.waitFor();
    assert.equal(await template.getAttribute("aria-checked"),"false");
    await button("Undo").click();
    await character.waitFor();
    await capture("restored");
    await button("Back").click();
    assert.equal(await template.innerText(),title);
    assert.equal(await template.getAttribute("aria-checked"),"true");
  }else{
    await role("tab","Photo sets").click();
    const search=page.getByLabel("Search packs");
    await search.fill("unmatched-test-999");
    await page.getByText(/No packs match/).waitFor();
    await search.fill("");
    await role("tab","All").click();
    await page.getByRole("button",{name:/Tea Break/}).first().click();
    await button("Use this pack").last().click();
    const subject=role("region","Add your photo");
    const generate=button("Generate 10");
    assert(await generate.isDisabled());
    await role("radio","My character").click();
    await button("New character").waitFor();
    await capture("subject");
    await role("radio","One selfie").click();
    const input=subject.locator('input[type="file"]');
    const remove=subject.getByRole("button",{name:/^Remove/});
    assert.equal((await attach(input)).status(),503);
    await remove.waitFor({state:"detached"});
    await role("radio","1:1").click();
    await add(input);
    await remove.waitFor();
    await page.waitForFunction(()=>JSON.parse(sessionStorage.getItem("fuobe:kept:photo-set"))?.selfie?.startsWith("/api/files/"));
    await capture("reference");
    await page.reload();
    await remove.waitFor();
    assert.equal(await role("radio","1:1").getAttribute("aria-checked"),"true");
    await generate.waitFor();
    await capture("restored");
    await remove.click();
    assert(await generate.isDisabled());
    await page.reload();
    await generate.waitFor();
    assert(await generate.isDisabled());
    assert.equal(await remove.count(),0);
    await capture("empty");
    await subject.getByRole("button",{name:"Back"}).click();
    await search.waitFor();
  }
  assert.deepEqual(network.errors,[]);
  assert.equal(network.posts,0);
  assert.equal(network.uploads,2);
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
        if(!fashion && url.pathname==="/api/auth/me")await new Promise(done=>setTimeout(done,320));
        if(r.method()==="GET"||r.method()==="HEAD")return handler.continue();
        if(r.method()==="POST"&&url.pathname==="/api/uploads"){
          if(++network.uploads===1)return handler.fulfill({status:503,json:{error:"Upload interrupted"}});
          return handler.continue();
        }
        if(url.pathname==="/api/photodump" && url.searchParams.get("preview")==="1")return handler.continue();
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
  assert.equal(row.uploads,2);
  assert.deepEqual(row.errors,[]);
  assert.equal(row.posts,0);
  assert.deepEqual(row.files,hashes(row.width));
  for(const name of files)assert.equal((await sharp(dir+row.width+"-"+name+".png").metadata()).width,row.width);
}
console.log(route,"both widths checked, no inference");
