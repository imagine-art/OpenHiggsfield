// Use a disposable local owner studio. This script makes real Library writes and no model calls.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { chromium } from "playwright-core";
import sharp from "sharp";

const [mode, port] = process.argv.slice(2);
const dir = "coverage/studio-grades/";
const widths = [390, 1440];
const hash = value => createHash("sha256").update(value).digest("hex");
const source = "coverage/region-edit/390-edit-source.png";
const movie = "coverage/kinetic-motion/1440-motion.mp4";
const evidence = ["restored.png", "graded.png", "graded.webm", "clip.png"];
async function inspect(width) {
  const prefix = dir + width + "-";
  const original = await sharp(source).removeAlpha().raw().toBuffer();
  const changed = await sharp(prefix+"graded.png").removeAlpha().raw().toBuffer();
  assert.equal(original.length,changed.length);
  let difference = 0;
  for(let i=0;i<changed.length;i++) difference+=Math.abs(original[i]-changed[i]);
  assert(difference / changed.length > 2);
  const clip = readFileSync(prefix+"graded.webm");
  assert(clip.length>2048 && clip.readUInt32BE(0)===0x1a45dfa3);
  for (const name of ["clip","restored"]) assert.equal((await sharp(prefix+name+".png").metadata()).width,width);
  return {width, meanChange:difference/changed.length, files:Object.fromEntries(evidence.map(file=>[file,hash(readFileSync(prefix+file))]))};
}

async function run() {
  assert(mode==="--run" && /^\d+$/.test(port));
  const origin="http://127.0.0.1:"+port;
  async function get(path){
    assert(path.startsWith("/api/") && new URL(path,origin).origin===origin);
    const result = await fetch(origin+path,{redirect:"error"});
    assert(result.ok);
    return result;
  }
  const status=await (await get("/api/status")).json();
  assert(!status.viewer && !status.pool && !status.remote && status.demoMode==="off");
  mkdirSync(dir,{recursive:true});
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:["--enable-unsafe-swiftshader","--use-angle=swiftshader"]});
  const report=[];
  try {
    for(const width of widths){
      const prefix=dir+width+"-";
      const page=await browser.newPage({viewport:{width,height:width===390?844:900},isMobile:width===390,hasTouch:width===390,reducedMotion:"reduce",serviceWorkers:"block"});
      page.setDefaultTimeout(19000);
      const errors=[];
      let refuse = true, saves=0;
      const button = name => page.getByRole("button",{name,exact:true});
      const slider = page.getByRole("slider",{name:"Exposure",exact:true});
      const choose = kind => page.locator('input[type=file][accept^="'+kind+'"]').first();
      async function capture(name) {
        assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
        await page.screenshot({path:prefix+name+".png"});
      }
      page.on("pageerror",e=>errors.push(e.message));
      await page.route("**/*", handler=>{
        const req=handler.request(),url=new URL(req.url());
        if(url.origin!==origin)return handler.abort();
        if(["GET","HEAD"].includes(req.method()))return handler.continue();
        if(req.method()==="POST"&&url.pathname==="/api/uploads"){
          if(refuse){
            refuse=false;
            return handler.fulfill({status:503,json:{error:"Upload interrupted. Try again."}});
          }
          return handler.continue();
        }
        if(req.method()==="POST"&&url.pathname==="/api/generations/local"&&req.postDataJSON().modelId==="local-color-grade"){
          saves++;
          return handler.continue();
        }
        return handler.abort();
      });
      await page.goto(origin+"/color-grade?from=qa-grade-missing");
      await page.getByRole("link",{name:"Choose a new file"}).click();
      await choose("image").setInputFiles(source);
      const compare=button("Hold to compare");
      await compare.waitFor();
      await button("Natural").click();
      await slider.press("PageUp");
      const value=Number(await slider.getAttribute("aria-valuenow"));
      assert(value>0);
      await compare.focus();
      await page.keyboard.down("Space");
      await page.getByText("Original",{exact:true}).waitFor();
      await page.keyboard.up("Space");
      await page.getByText("Hold to compare",{exact:true}).waitFor();
      const save=button("Save to library");
      const refused=page.waitForResponse(r=>r.status()===503 && r.url().endsWith("/api/uploads"));
      await save.click();
      await refused;
      assert.equal(saves,0);
      const saved=page.waitForResponse(r=>r.url().endsWith("/api/generations/local"));
      await save.click();
      const record=await (await saved).json();
      assert.equal(record.status,"succeeded");
      assert.equal(record.request.params.extra.grade.exposure,value);
      const original=record.request.inputs.images[0];
      assert.equal(hash(Buffer.from(await (await get(original)).arrayBuffer())),hash(readFileSync(source)));
      const fetched=page.waitForResponse(r=>r.url()===origin+original);
      await page.getByRole("link",{name:"Reopen grade"}).click();
      await fetched;
      await compare.waitFor();
      assert.equal(Number(await slider.getAttribute("aria-valuenow")),value);
      await page.evaluate(()=>window.scrollTo(0,0));
      await capture("restored");
      const png=page.waitForEvent("download");
      await button("Download").click();
      await (await png).saveAs(prefix+"graded.png");
      assert.equal(hash(readFileSync(prefix+"graded.png")),hash(Buffer.from(await (await get(record.outputs[0].url)).arrayBuffer())));
      await button("Reset").click();
      assert.equal(Number(await slider.getAttribute("aria-valuenow")),0);
      await page.goto(origin+"/color-grade");
      await choose("video").setInputFiles(movie);
      await compare.waitFor();
      await button("Natural").click();
      await button("Download").click();
      await button("Stop render").click();
      await button("Download").waitFor();
      const clip=page.waitForEvent("download",{timeout:45000});
      await button("Download").click();
      await button("Stop render").waitFor();
      await capture("clip");
      await (await clip).saveAs(prefix+"graded.webm");
      const decoded=await page.evaluate(async data=>{
        const v=document.createElement("video");
        v.src="data:video/webm;base64,"+data;
        v.muted=true;
        await v.play();
        v.pause();
        return [v.videoWidth,v.videoHeight];
      },readFileSync(prefix+"graded.webm").toString("base64"));
      assert(decoded.every(n=>n>0));
      assert.deepEqual(errors,[]);
      assert.equal(saves,1);
      await page.close();
      report.push({...await inspect(width),decoded,value,saves});
      console.log(width,"saved, reopened, matched download, cancelled and rendered",decoded);
    }
    writeFileSync(dir+"review.json",JSON.stringify(report,null,2)+"\n");
  } finally { await browser.close(); }
}
if(mode)await run();
const rows=JSON.parse(readFileSync(dir+"review.json","utf8"));
assert.deepEqual(rows.map(r=>r.width),widths);
for(const {width,value,decoded,saves,...rest} of rows){
  assert(value>0 && saves===1 && decoded.length===2 && decoded.every(n=>n>0));
  assert.deepEqual({width,...rest},await inspect(width));
}
console.log("Graded PNG pixels and recorded clips verified at both widths.");
