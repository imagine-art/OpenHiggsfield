// Only run in a disposable owner instance. Block every write and record failed requests in memory.
import { chromium } from "playwright-core";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";

const dir = "coverage/studio-drafts/";
const [flag,port] = process.argv.slice(2);
const cases = [
  ["image","oss-z-image-turbo","t2i","4:3"],
  ["video","oss-wan22-5b","t2v","9:16"],
  ["image/small-gpu","oss-qwen-image-21","t2i","3:4"],
];
const brief = "Daylight on an alpine lake with two green canoes";
const digest = data => createHash("sha256").update(data).digest("hex");
const proof = [];
const key = (width,path) => dir+width+"-"+path.replace("/","-")+"-";
const pages = cases.flatMap(c => [390,1440].map(width => [width,...c]));

async function exercise(browser,origin,width,path,id,op,ratio){
  const page = await browser.newPage({viewport:{width,height:width===390?844:900},isMobile:width===390,hasTouch:width===390,serviceWorkers:"block",reducedMotion:"reduce"});
  const prefix = key(width,path);
  const errors = [], sends = [], plans = new Set();
  let missing = true;
  const ref = id+"#"+op;
  page.setDefaultTimeout(14500);
  page.on("pageerror",e=>errors.push(e.message.slice(0,100)));
  const blocked = "This computer needs permission. Reconnect your GPU.";
  const lost = "Your GPU connection was interrupted. Check the connection and retry.";
  const service = "Cannot check this model. Reconnect your GPU and try again.";
  await page.route("**/*",route=>{
    const req=route.request(), url=new URL(req.url());
    if(url.origin!==origin)return route.abort();
    if(req.method()==="POST" && url.pathname==="/api/generations"){
      const job=req.postDataJSON();
      sends.push({model:job.modelId,prompt:job.prompt,aspect:job.params?.aspectRatio,op:job.op});
      console.log(path,width,sends.at(-1));
      return route.fulfill({status:sends.length===1?403:503,json:{error:sends.length===1?blocked:lost}});
    }
    if(!["GET","HEAD"].includes(req.method())){
      if(/^\/api\/(uploads|generations|provider|gpu|install|download)/.test(url.pathname))errors.push(req.method()+" "+url.pathname);
      return route.abort();
    }
    if(url.pathname==="/api/gpu/badges")return route.fulfill({json:{connected:true,models:{[ref]:missing?["a",1,120,0]:["r",0,0,0]},presets:{},checkedAt:Date.now()}});
    if(url.pathname==="/api/gpu/plan"){
      plans.add(url.searchParams.get("ref"));
      return route.fulfill({status:503,json:{error:service}});
    }
    return route.continue();
  });
  const txt=page.getByRole("textbox",{name:"Prompt",exact:true}).first();
  const generate=page.getByRole("button",{name:"Generate",exact:true}).first();
  const settings=page.getByRole("button",{name:/^Settings:/}).first();
  const shot=async name=>{
    await page.waitForTimeout(250);
    await page.evaluate(()=>document.fonts.ready);
    assert(await page.evaluate(()=> document.documentElement.scrollWidth<=innerWidth));
    return digest(await page.screenshot({path:prefix+name+".png",animations:"disabled"}));
  };
  const readPrompt=()=>txt.evaluate(t=>(t.value??t.textContent).replaceAll("\u200b","").trim());
  const close=async()=>{await page.keyboard.press("Escape");await page.waitForTimeout(300);};
  try {
    await page.goto(origin+"/"+path,{waitUntil:"domcontentloaded"});
    await txt.waitFor();
    await page.waitForTimeout(650);
    if(path.includes("/"))assert.equal(new URL(page.url()).searchParams.get("model"),id);
    const start=await shot("start");
    const picker=page.getByRole("button",{name:/Change model/}).first();
    await picker.click();
    const models=await shot("picker");
    await close();
    await txt.fill(brief);
    await settings.click();
    const aspect=page.getByRole("radiogroup",{name:"Aspect ratio",exact:true});
    const choice=aspect.getByRole("radio",{name:ratio,exact:true});
    await choice.click();
    assert.equal(await choice.getAttribute("aria-checked"),"true");
    const controls=await shot("controls");
    await close();
    assert.equal(await readPrompt(),brief);
    await generate.click();
    await page.getByRole("dialog").getByText(service,{exact:true}).waitFor();
    const unavailable=await shot("missing");
    assert.equal(sends.length,0);
    assert(plans.has("model:"+ref),Array.from(plans).join(","));
    await close();
    missing=false;
    await page.reload({waitUntil:"domcontentloaded"});
    await txt.waitFor();
    await page.waitForTimeout(950);
    assert.equal(await readPrompt(),brief);
    console.log(path,width,await settings.getAttribute("aria-label"));
    assert((await settings.getAttribute("aria-label")).includes(ratio));
    await generate.click();
    await page.getByText(blocked,{exact:true}).first().waitFor();
    const permission=await shot("permission");
    assert.equal(await readPrompt(),brief);
    await txt.fill(brief+" and reeds");
    await generate.click();
    await page.getByText(lost,{exact:true}).first().waitFor();
    const retry=await shot("retry");
    assert.equal(await readPrompt(),brief+" and reeds");
    assert.deepEqual(errors,[]);
    const row={path,width,start,models,controls,unavailable,permission,retry,sends,ref};
    verify(row,width,path,id,op,ratio);
    proof.push(row);
  }catch(e){
    console.error(path,width,errors,(await page.locator("body").innerText()).slice(-390));
    await page.screenshot({path:prefix+"failure.png"}).catch(()=>{});
    throw e;
  }finally{await page.close();}
}

function verify(row,width,path,id,op,ratio){
  assert.equal(row.ref,id+"#"+op);
  assert.equal(row.sends.length,2);
  for(const [index,job] of row.sends.entries()){
    assert.equal(job.prompt,index?brief+" and reeds":brief);
    assert.equal(job.model,id);
    assert.equal(job.aspect,ratio);
    assert.equal(job.op,op);
  }
  for(const [k,name] of Object.entries({start:"start",models:"picker",controls:"controls",unavailable:"missing",permission:"permission",retry:"retry"}))
    assert.equal(row[k],digest(readFileSync(key(width,path)+name+".png")));
}

if(flag){
  assert.equal(flag,"--run");
  assert(/^\d+$/.test(port));
  const origin = "http://127.0.0.1:"+port;
  const status = await (await fetch(origin+"/api/status",{redirect:"error"})).json();
  assert(!status.viewer&&!status.remote&&!status.pool&&status.demoMode==="off"&&status.engineMode==="open");
  mkdirSync(dir,{recursive:true});
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
  try {
    for(const args of pages) await exercise(browser,origin,...args);
    writeFileSync(dir+"evidence.json",JSON.stringify(proof,null,2)+"\n");
  } finally {await browser.close();}
}
const saved=JSON.parse(readFileSync(dir+"evidence.json"));
assert.equal(saved.length,pages.length);
for(const args of pages) verify(saved.find(r=>r.width===args[0]&&r.path===args[1]),...args);
console.log("Studio drafts passed all 6 viewport, permission, retry and model selection cases.");
