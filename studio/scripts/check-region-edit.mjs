// Browser run writes to a disposable loopback Library only. There are no model requests.
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import sharp from "sharp";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

const [flag,port] = process.argv.slice(2);
const dir = "coverage/region-edit/";
const hash = data => createHash("sha256").update(data).digest("hex");
const matrix = ["inpaint","edit"].flatMap(route => [390,1440].map(width => ({route,width})));

async function compare(prefix) {
  const [a,b,mask] = await Promise.all(["source","result","mask"].map(async label => {
    const file = readFileSync(prefix+label+".png");
    const {data,info} = await sharp(file).removeAlpha().raw().toBuffer({resolveWithObject:true});
    assert.deepEqual([info.width,info.height,info.channels],[960,720,3]);
    return data;
  }));
  let changed = 0, kept = 0, soft = 0;
  for(let i=0;i<a.length;i+=3) {
    if(mask[i]===0) {
      if(a[i]!==b[i]||a[i+1]!==b[i+1]||a[i+2]!==b[i+2]) throw new Error("Pixel outside selection changed");
      kept++;
    } else if(mask[i]===255) {
      assert(b[i]===b[i+1]&&b[i+1]===b[i+2]);
      if(a[i]!==b[i]||a[i+2]!==b[i+2])changed++;
    } else soft++;
  }
  assert(changed>300 && kept>400000 && soft>0);
  return {changed,kept,soft};
}
async function run(){
  assert(flag==="--run" && /^\d+$/.test(port));
  const origin="http://127.0.0.1:"+port;
  const get = url => {
    assert(url.startsWith("/api/") && new URL(url,origin).origin===origin);
    return fetch(origin+url,{redirect:"error"});
  };
  const status=await (await get("/api/status")).json();
  assert(!status.viewer&&!status.pool&&!status.remote&&status.demoMode==="off");
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
  const rows=[];
  mkdirSync(dir,{recursive:true});
  try{
    for(const {width,route} of matrix) {
      const prefix=dir+width+"-"+route+"-";
      const page=await browser.newPage({viewport:{width,height:width===390?844:900},isMobile:width===390,hasTouch:width===390,reducedMotion:"reduce",serviceWorkers:"block"});
      const errors=[],uploads=[];
      let saves=0;
      page.setDefaultTimeout(17000);
      page.on("pageerror",e=>errors.push(e.message));
      await page.route("**/*",handler=>{
        const req=handler.request(),url=new URL(req.url());
        if(url.origin!==origin)return handler.abort();
        if(["GET","HEAD"].includes(req.method()))return handler.continue();
        if(req.method()==="POST"&&url.pathname==="/api/uploads")return handler.continue();
        if(req.method()==="POST"&&url.pathname==="/api/generations/local") {
          assert.equal(req.postDataJSON().op,"grade");
          saves++;
          if(saves===1)return handler.abort("connectionfailed");
          if(saves===2)return handler.continue();
        }
        if(/^\/api\/(generations|uploads|providers|queue)/.test(url.pathname))errors.push(url.pathname);
        return handler.abort();
      });
      page.on("response",async r=>{
        if(r.url()===origin+"/api/uploads"&&r.request().method()==="POST"&&r.ok())uploads.push((await r.json()).url);
      });
      const button = name => page.getByRole("button",{name,exact:true});
      const snap = async label=>{
        await page.waitForTimeout(250);
        assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
        return hash(await page.screenshot({path:prefix+label+".png",animations:"disabled"}));
      };
      const input=page.locator('[data-slot-key="image"] input[type="file"]').first();
      try {
        await page.goto(origin+"/"+route,{waitUntil:"domcontentloaded",timeout:68000});
        const expand=async () => {
          await page.getByRole("textbox",{name:"Prompt",exact:true}).first().waitFor();
          await page.waitForTimeout(800);
          const button=page.getByRole("button",{name:/attached. Show attachments/}).first();
          if(await button.isVisible())await button.click();
          else await page.getByRole("textbox",{name:"Prompt",exact:true}).first().click();
        };
        await expand();
        await input.waitFor({state:"attached"});
        await page.waitForTimeout(750);
        console.log(route,width,"ready");
        const before=await snap("start");
        const source=await sharp(Buffer.from('<svg width="960" height="720" xmlns="http://www.w3.org/2000/svg"><rect width="960" height="720" fill="#163e59"/><circle cx="480" cy="352" r="240" fill="#ff8935"/><path d="M0 532L430 293L650 472L827 383L960 561V720H0Z" fill="#24ad9a"/><circle cx="429" cy="293" r="31" fill="#fce5a0"/></svg>')).png().toBuffer();
        writeFileSync(prefix+"source.png",source);
        const prompt=page.getByRole("textbox",{name:"Prompt",exact:true}).first();
        await prompt.fill("Keep the edges of the hill unchanged");
        await input.setInputFiles({name:"hills.png",mimeType:"image/png",buffer:source});
        if(route==="edit")await button("Paint area").click();
        const draw=page.getByRole("dialog").locator("canvas").first();
        await draw.waitFor();
        await page.waitForTimeout(400);
        const box=await draw.boundingBox();
        assert(box.width>100 && box.height>100);
        const use=button("Use this mask");
        assert(await use.isDisabled());
        await page.mouse.move(box.x+.38*box.width,box.y+.43*box.height);
        await page.mouse.down();
        await page.mouse.move(box.x+.68*box.width,box.y+.57*box.height,{steps:16});
        await page.mouse.up();
        await button("Undo").click();
        assert(await use.isDisabled());
        await button("Redo").click();
        assert(await use.isEnabled());
        const paint=await snap("paint");
        await use.click();
        const adjust=button("Adjust painted area");
        await adjust.waitFor();
        await page.waitForTimeout(720);
        assert.equal(uploads.length,3);
        console.log(route,width,"mask ready");
        await page.reload({waitUntil:"domcontentloaded"});
        await expand();
        await adjust.waitFor();
        assert.equal(await prompt.inputValue(),"Keep the edges of the hill unchanged");
        await button("Edit the painted area").click();
        await draw.waitFor();
        assert(await use.isEnabled());
        await button("Cancel").click();
        await adjust.click();
        const image=page.getByAltText("Adjusted picture");
        await image.waitFor();
        const look=await image.getAttribute("src");
        await button("Warmer").click();
        await page.waitForFunction(src=>document.querySelector('[alt="Adjusted picture"]')?.getAttribute("src")!==src,look);
        const outside=page.getByRole("checkbox",{name:"Adjust outside the selection"});
        await outside.check();
        await outside.uncheck();
        await button("Monochrome").click();
        const divider=page.getByLabel("Compare before and after");
        await divider.press("ArrowLeft");
        assert.equal(await divider.inputValue(),"49");
        await page.waitForTimeout(420);
        const review=await snap("compare");
        await button("Save to Library").click();
        await button("Retry save").waitFor();
        const interrupted=await snap("retry");
        const saved=page.waitForResponse(r=>r.url()===origin+"/api/generations/local"&&r.status()===201);
        await button("Retry save").click();
        const item=await (await saved).json();
        const url=item.outputs[0].url;
        assert.equal(item.modelId,"local-color-grade");
        assert.equal(item.provider,"local");
        assert.equal(saves,2);
        assert.equal(uploads.length,4);
        assert.equal(url,uploads[3]);
        assert.equal(item.request.inputs.images[0],uploads[0]);
        const data=async url=>Buffer.from(await (await get(url)).arrayBuffer());
        assert.equal(hash(await data(uploads[0])),hash(source));
        const output=await data(url);
        writeFileSync(prefix+"result.png",output);
        writeFileSync(prefix+"mask.png",await data(uploads[1]));
        const pixels=await compare(prefix);
        const download=page.waitForEvent("download");
        await button("Download PNG").click();
        const path=await (await download).path();
        assert.equal(hash(readFileSync(path)),hash(output));
        const record=await (await get("/api/generations/"+item.id)).json();
        assert.equal(record.outputs[0].url,url);
        const link=page.getByRole("link",{name:"Open in Video"});
        await link.click();
        await page.waitForURL(u=>u.pathname==="/video" && u.searchParams.get("image")===url,{timeout:64000});
        await page.locator('img[src="'+url+'"]').first().waitFor();
        const handoff=await snap("video");
        assert.deepEqual(errors,[]);
        rows.push({width,route,pixels,hash:hash(output),saves,before,paint,review,interrupted,handoff});
        console.log(route,width,pixels);
      } catch (e) {
        console.error(page.url(),errors,(await page.locator("body").innerText()).slice(-490));
        await page.screenshot({path:prefix+"failure.png"}).catch(()=>{});
        throw e;
      } finally {await page.close();}
    }
    writeFileSync(dir+"review.json",JSON.stringify(rows,null,2)+"\n");
  } finally {await browser.close();}
}
if(flag)await run();
const proof = JSON.parse(readFileSync(dir+"review.json"));
assert.equal(proof.length,matrix.length);
for(const {width,route} of matrix){
  const row=proof.find(r=>r.width===width&&r.route===route);
  const prefix=dir+width+"-"+route+"-";
  assert.equal(row.saves,2);
  assert.deepEqual(await compare(prefix),row.pixels);
  assert.equal(hash(readFileSync(prefix+"result.png")),row.hash);
  for(const [key,name] of Object.entries({before:"start",paint:"paint",review:"compare",interrupted:"retry",handoff:"video"})) {
    assert.equal(hash(readFileSync(prefix+name+".png")),row[key]);
  }
}
console.log("Both editors preserved unselected pixels, restored masks, retried, saved, downloaded and opened in Video at both widths.");
