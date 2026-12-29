// Offline UI check. Session metadata is simulated and every render request is refused.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { chromium } from "playwright-core";
import sharp from "sharp";

const [mode,port]=process.argv.slice(2);
const dir="coverage/studio-live/";
const widths=[390,1440];
const draft="A rain-speckled window, a brass latch";
const files=["offline","settings","restored","setup"];
const hash=bytes=>createHash("sha256").update(bytes).digest("hex");
const signatures=width=>files.map(f=>hash(readFileSync(dir+width+"-"+f+".png")));

async function run(){
  assert(mode==="--run" && /^\d+$/.test(port));
  const origin="http://127.0.0.1:"+port;
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
  const rows=[];
  mkdirSync(dir,{recursive:true});
  try{
    for(const width of widths){
      const errors=[];
      let sessions=0,renders=0,offline=true;
      const page=await browser.newPage({viewport:{width,height:width===390?844:900},isMobile:width===390,hasTouch:width===390,reducedMotion:"reduce",serviceWorkers:"block"});
      page.setDefaultTimeout(12000);
      page.on("pageerror",e=>errors.push(e.message));
      await page.route("**/*",handler=>{
        const req=handler.request(),url=new URL(req.url());
        if(url.origin!==origin)return handler.abort();
        if(url.pathname==="/api/live/session"){
          if(req.postDataJSON().end)return handler.fulfill({json:{}});
          sessions++;
          if(offline)return handler.abort("failed");
          if(sessions===4)return handler.fulfill({json:{sessionId:"incomplete",seed:12345,nodes:{version:0},highvram:true,missing:["vae/unknown-qa.safetensors"]}});
          return handler.fulfill({json:{sessionId:"offline-review",seed:12345,nodes:{version:3},highvram:true,missing:[]}});
        }
        if(url.pathname==="/api/live/events")return handler.fulfill({contentType:"text/event-stream",body:"event: status\ndata: {\"online\":false,\"queue\":0}\n\n"});
        if(url.pathname==="/api/live/render"){
          renders++;
          return handler.fulfill({status:409,json:{error:"Render isolated"}});
        }
        if(req.method()!=="GET" || url.pathname.startsWith("/api/live/"))return handler.abort();
        return handler.continue();
      });
      const button=name=>page.getByRole("button",{name,exact:true});
      const input=page.getByRole("textbox",{name:"Type a change"});
      const capture=async name=>{
        assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
        await page.screenshot({path:dir+width+"-"+name+".png"});
      };
      await page.goto(origin+"/live-edit");
      await page.getByText(/Check the connection and try again/).waitFor();
      await capture("offline");
      await page.evaluate(()=>localStorage.setItem("fuobe-live:new",JSON.stringify({seed:-55,keepChoice:4444,liveChoice:"broken",aspect:"5:0",stack:"broken"})));
      offline=false;
      await button("Try again").click();
      await page.waitForFunction(()=>JSON.parse(localStorage.getItem("fuobe-live:new"))?.seed===12345);
      const restored = await page.evaluate(()=>JSON.parse(localStorage.getItem("fuobe-live:new")));
      assert.equal(restored.keepChoice,"auto");
      assert.equal(restored.liveChoice,"auto");
      await input.fill(draft);
      await button("Undo the last change").click();
      assert.equal((await input.inputValue()).replace(/[, ]+$/,""),"A rain-speckled window");
      await button("Redo").click();
      assert.equal(await input.inputValue(),draft);
      await button("Live settings").click();
      await button("512").click();
      await button("1536").click();
      await page.getByText("12345",{exact:true}).waitFor();
      await capture("settings");
      await page.keyboard.press("Escape");
      await page.waitForFunction(()=>JSON.parse(localStorage.getItem("fuobe-live:new")).keepChoice===1536);
      await page.reload();
      await page.waitForFunction(text=>document.querySelector('textarea[aria-label="Type a change"]')?.value===text,draft);
      await capture("restored");
      const {seed,text,liveChoice,keepChoice}=await page.evaluate(()=>JSON.parse(localStorage.getItem("fuobe-live:new")));
      assert.deepEqual([seed,text,liveChoice,keepChoice],[12345,draft,512,1536]);
      assert.equal(sessions,3,"One session per navigation");
      await page.reload();
      await button("Check again").waitFor();
      assert.equal(await page.getByText("unknown-qa.safetensors").isVisible(),false);
      await capture("setup");
      await page.getByText("Advanced installation").click();
      await page.getByText("unknown-qa.safetensors").waitFor();
      await button("Check again").click();
      await page.waitForFunction(text=>document.querySelector('textarea[aria-label="Type a change"]')?.value===text,draft);
      assert.deepEqual(errors,[]);
      assert(sessions===5 && renders>0);
      rows.push({width,seed,text,liveChoice,keepChoice,sessions,renders,files:signatures(width)});
      console.log(width,"interrupted connection recovered and editable draft restored");
      await page.close();
    }
    writeFileSync(dir+"review.json",JSON.stringify(rows,null,2)+"\n");
  }finally{await browser.close();}
}
if(mode)await run();
const rows=JSON.parse(readFileSync(dir+"review.json","utf8"));
assert.deepEqual(rows.map(r=>r.width),widths);
for(const {width,seed,text,liveChoice,keepChoice,sessions,renders,files:actual} of rows){
  assert.deepEqual([seed,text,liveChoice,keepChoice],[12345,draft,512,1536]);
  assert(sessions===5 && renders>0);
  assert.deepEqual(actual,signatures(width));
  for(const f of files) assert.equal((await sharp(dir+width+"-"+f+".png").metadata()).width,width);
}
console.log("Live Edit offline recovery check passed. No inference.");
