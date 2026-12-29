// Disposable local owner studio. Writes original rendered clips to its Library. Never calls a provider.
import { chromium } from "playwright-core";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";

const [flag,port] = process.argv.slice(2);
const dir = "coverage/kinetic-motion/";
const widths = [390,1440];
const hash = data => createHash("sha256").update(data).digest("hex");
const count = data => {
  const at = data.indexOf("stsz");
  assert(at>0 && data.toString("ascii",4,8)==="ftyp");
  return data.readUInt32BE(at+12);
};
async function run(){
  assert.equal(flag,"--run");
  assert(/^\d+$/.test(port));
  const origin="http://127.0.0.1:"+port;
  const get=path=>fetch(origin+path,{redirect:"error"});
  const status=await (await get("/api/status")).json();
  assert(!status.viewer && !status.remote && !status.pool && status.demoMode==="off");
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:["--disable-background-networking"]});
  mkdirSync(dir,{recursive:true});
  const rows=[];
  try{
    for(const width of widths){
      const mobile=width===390;
      const page=await browser.newPage({viewport:{width,height:mobile?844:900},isMobile:mobile,hasTouch:mobile,reducedMotion:"reduce",serviceWorkers:"block"});
      page.setDefaultTimeout(22000);
      const errors=[];
      page.on("response",res=>{ if(res.request().method()==="POST")console.log("local response",new URL(res.url()).pathname,res.status()); });
      page.on("console",m=>{ if(m.type()==="error")console.log("browser",m.text().slice(0,130)); });
      await page.addInitScript(()=>{
        const notice = new MutationObserver(()=>{
          const errors=[...document.querySelectorAll('[data-sonner-toast][data-type="error"]')];
          for(const item of errors) if(!item.dataset.observed){
            console.error(item.innerText);
            item.dataset.observed="1";
          }
        });
        notice.observe(document,{childList:true,subtree:true});
      });
      let writes=0;
      let jobs=0;
      page.on("pageerror",e=>errors.push(e.message.slice(0,160)));
      await page.route("**/*",route=>{
        const req=route.request(),u=new URL(req.url());
        if(u.origin!==origin) return route.abort();
        if(["GET","HEAD"].includes(req.method()))return route.continue();
        if(req.method()==="POST"&&u.pathname==="/api/uploads"&&++writes<=4)return route.continue();
        if(req.method()==="POST"&&u.pathname==="/api/generations/local"&&++jobs===1)return route.continue();
        if(/^\/api\/(?:generations|providers|uploads)/.test(u.pathname))errors.push(u.pathname);
        return route.abort();
      });
      const snap=async label=>{
        await page.waitForTimeout(350);
        assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
        return hash(await page.screenshot({path:dir+width+"-"+label+".png",animations:"disabled"}));
      };
      const input=name=>page.getByRole("textbox",{name,exact:true}).first();
      const canvas=page.locator('canvas[data-kinetic-player="main"]');
      const key=()=>page.locator("[data-recipe-key]").first().getAttribute("data-recipe-key");
      const field=async (name,value)=>{await input(name).fill(value);await input(name).press("Tab");};
      const open=async suffix=>{
        await page.goto(origin+"/kinetic"+suffix,{waitUntil:"domcontentloaded"});
        await canvas.waitFor({timeout:60000});
        await page.evaluate(()=>document.fonts.ready);
        await page.waitForTimeout(500);
      };
      try{
        await open("?scene=big-number");
        const initial=await key();
        await field("The number",mobile?"18":"32");
        await field("Caption","islands on our route");
        await field("Web address","north.example");
        await field("Corner note","Day 03");
        const brand=page.getByRole("button",{name:/^Brand/}).first();
        if(await brand.getAttribute("aria-expanded")!=="true") await brand.click();
        await field("Brand name","Northline");
        await field("Main colour (hex)","#146dab");
        await field("Second colour (hex)","#f8c45e");
        assert.notEqual(await key(),initial);
        const edit=await snap("identity");
        await page.getByRole("button",{name:"Export options",exact:true}).click();
        const sheet=page.locator("[data-kinetic-sheet=export]");
        await sheet.waitFor();
        await sheet.getByRole("radio",{name:/Square 1:1/}).click();
        const length=sheet.getByRole("textbox",{name:"Length value"});
        const was=await length.inputValue();
        const seconds=Number(was)===5?6:5;
        await length.fill(String(seconds));
        await length.press("Enter");
        const advanced=sheet.getByRole("button",{name:/^Advanced/});
        if(await advanced.getAttribute("aria-expanded")!=="true")await advanced.click();
        await sheet.getByRole("radio",{name:"24 fps",exact:true}).click();
        const save=sheet.locator("[data-kinetic-save=clip]");
        await save.scrollIntoViewIfNeeded();
        const options=await snap("options");
        const settings=await key();
        const recorded=page.waitForResponse(r=>r.url()===origin+"/api/generations/local" && r.request().method()==="POST",{timeout:180000});
        console.log(width,"saving",seconds,"s");
        await save.click();
        const timer=setInterval(async()=>{
          const note=await sheet.innerText().catch(()=>"");
          console.log("render",width,writes,jobs,errors.length,note.slice(-135).replaceAll("\n"," "));
        },10000);
        const response=await recorded.finally(()=>clearInterval(timer));
        assert.equal(response.status(),201);
        const record=await response.json();
        const recipe=record.request.params.extra.motion;
        assert.equal(recipe.duration,seconds);
        assert.equal(recipe.fps,24);
        assert.equal(recipe.brand.name,"Northline");
        assert.equal(recipe.fields.caption,"islands on our route");
        assert.equal(recipe.fields.stat,mobile?"18":"32");
        assert(JSON.stringify(recipe.brand).includes("146dab"));
        const file=record.outputs[0].url;
        assert(/^\/api\/files\//.test(file));
        const data=Buffer.from(await (await get(file)).arrayBuffer());
        writeFileSync(dir+width+"-motion.mp4",data);
        const frames=count(data);
        assert.equal(frames,24*seconds);
        const decoded=await page.evaluate(async file=>{
          const el=document.createElement("video");
          el.muted=true;el.playsInline=true;
          await new Promise((ok,bad)=>{el.onloadeddata=ok;el.onerror=()=>bad(new Error("Video unavailable"));el.src=file;});
          const c=document.createElement("canvas");c.width=96;c.height=96;
          const g=c.getContext("2d",{willReadFrequently:true});
          const samples=[];
          for(const t of [.03,.35,.8]){
            await new Promise((ok,bad)=>{el.onseeked=ok;el.onerror=bad;el.currentTime=el.duration*t;});
            g.drawImage(el,0,0,c.width,c.height);
            const pixels=g.getImageData(0,0,c.width,c.height);
            const digest=await crypto.subtle.digest("SHA-256",pixels.data);
            samples.push(Array.from(new Uint8Array(digest)).map(n=>n.toString(16).padStart(2,"0")).join(""));
          }
          return {width:el.videoWidth,height:el.videoHeight,duration:el.duration,samples};
        },file);
        assert.equal(decoded.width,1080);
        assert.equal(decoded.height,1080);
        assert(Math.abs(decoded.duration-seconds)<.05);
        assert(new Set(decoded.samples).size>=2);
        const catalog=await (await get("/api/generations?features=kinetic&limit=10")).json();
        assert(catalog.items.some(g=>g.id===record.id && g.outputs[0].url===file));
        await open("?from="+encodeURIComponent(record.id));
        assert.equal(await key(),settings);
        const reopened=await snap("reopened");
        assert.deepEqual(errors,[]);
        assert.equal(jobs,1);
        rows.push({width,seconds,frames,decoded,writes,jobs,settings,edit,options,reopened,sha256:hash(data),brand:recipe.brand.name,stat:recipe.fields.stat});
        console.log(width,"decoded",frames,"frames and reopened the same settings");
      }catch(error){
        console.error(page.url(),errors,(await page.locator("body").innerText()).slice(-740));
        await page.screenshot({path:dir+width+"-failure.png"}).catch(()=>{});
        throw error;
      }finally{await page.close();}
    }
    writeFileSync(dir+"evidence.json",JSON.stringify(rows,null,2)+"\n");
  }finally{await browser.close();}
}
if(flag)await run();
const proof=JSON.parse(readFileSync(dir+"evidence.json"));
assert.deepEqual(proof.map(r=>r.width),widths);
for(const r of proof){
  const data=readFileSync(dir+r.width+"-motion.mp4");
  assert.equal(r.sha256,hash(data));
  assert.equal(r.frames,24*r.seconds);
  assert.equal(count(data),r.frames);
  assert.equal(r.brand,"Northline");
  assert.equal(r.stat,r.width===390?"18":"32");
  assert.equal(r.decoded.width,1080);
  assert.equal(r.decoded.height,1080);
  assert(new Set(r.decoded.samples).size>=2);
  assert.equal(r.jobs,1);
  for(const [key,label] of [["edit","identity"],["options","options"],["reopened","reopened"]]){
    assert.equal(r[key],hash(readFileSync(dir+r.width+"-"+label+".png")));
  }
}
console.log("Kinetic MP4 timing, custom branding, frame changes and Library remix passed.");
