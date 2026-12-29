import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";

const [flag,port]=process.argv.slice(2);
const dir="coverage/motion-intro/";
const hash=bytes=>createHash("sha256").update(bytes).digest("hex");
const views=[
  {width:390,height:844,heading:[72,168,246,36],copy:[16,224,358,48],cta:[83,292,224,40],preview:[16,404,358,177]},
  {width:1440,height:900,heading:[512,168,416,56],copy:[170,244,1100,26],cta:[601,290,238,52],preview:[96,414,1248,616]},
];
const measure=async locator=>{
  const {x,y,width,height}=await locator.boundingBox();
  return [x,y,width,height].map(Math.round);
};
function check(row,expected){
  for (const key of ["heading","copy","cta","preview"]) {
    assert.equal(row[key].length,4);
    row[key].forEach((v,i)=>assert(Math.abs(expected[key][i]-v)<=1,key+" "+JSON.stringify(row[key])+" expected "+JSON.stringify(expected[key])));
  }
  assert.equal(row.stat,"18");
  assert.equal(row.caption,"islands on our *route*");
  assert.equal(row.links.length,3);
  assert(row.draft && row.recovered);
  assert(row.canvas[1]>=row.preview[1]-1 && row.canvas[3]<=row.preview[3]+1);
  assert(row.plays && row.stops);
}
async function run(){
  assert.equal(flag,"--run");
  assert(/^\d+$/.test(port));
  const origin="http://127.0.0.1:"+port;
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
  const results=[];
  mkdirSync(dir,{recursive:true});
  try{
    for (const view of views){
      const {width,height}=view;
      const page=await browser.newPage({viewport:{width,height},isMobile:width===390,hasTouch:width===390,serviceWorkers:"block"});
      const errors=[];
      page.setDefaultTimeout(24000);
      page.on("pageerror",e=>errors.push(e.message));
      await page.route("**/*",route=>{
        const req=route.request(),url=new URL(req.url());
        if(url.origin!==origin)return route.abort();
        if(["HEAD","GET"].includes(req.method()))return route.continue();
        if(/generations|provider|uploads/.test(url.pathname))errors.push(url.pathname);
        return route.abort();
      });
      try{
        await page.goto(origin+"/ai-motion-design",{waitUntil:"domcontentloaded"});
        const wrapper=page.locator("[data-motion-intro]");
        const player=wrapper.locator("canvas");
        await player.waitFor();
        await page.evaluate(()=>document.fonts.ready);
        const link=page.getByRole("link",{name:"Edit this scene"});
        const row={width,heading:await measure(page.locator("h1")),copy:await measure(page.locator("h1+p")),cta:await measure(link),preview:await measure(wrapper)};
        row.canvas=await measure(player);
        assert.deepEqual(await measure(page.locator("header")),[0,0,width,52]);
        assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
        const frame=()=>player.evaluate(el=>el.toDataURL("image/png")).then(hash);
        const sample=async()=>{
          const samples=new Set();
          for(let i=0;i<5;i++){samples.add(await frame());await page.waitForTimeout(240);}
          return samples.size;
        };
        row.plays=(await sample())>=2;
        await page.getByRole("button",{name:"Stop preview"}).click();
        await page.waitForTimeout(400);
        row.stops=(await sample())===1;
        await page.evaluate(()=>window.scrollTo(0,0));
        row.first=hash(await page.screenshot({path:dir+width+"-hero.png"}));
        await page.getByRole("button",{name:"Play preview"}).click();
        row.links=await page.locator("main a:has(h3)").evaluateAll(links=>links.map(a=>a.getAttribute("href")));
        for(const target of row.links){
          assert(target.startsWith("/kinetic?scene="));
          assert.equal((await fetch(origin+target,{redirect:"error"})).status,200);
        }
        await link.click();
        await page.locator('canvas[data-kinetic-player="main"]').waitFor();
        row.stat=await page.getByRole("textbox",{name:"The number",exact:true}).inputValue();
        row.caption=await page.getByRole("textbox",{name:"Caption",exact:true}).inputValue();
        row.editor=hash(await page.screenshot({path:dir+width+"-studio.png"}));
        const caption=page.getByRole("textbox",{name:"Caption",exact:true});
        await caption.fill("A new draft for tomorrow");
        await caption.press("Tab");
        await page.waitForTimeout(650);
        await page.reload({waitUntil:"domcontentloaded"});
        await page.locator('canvas[data-kinetic-player="main"]').waitFor();
        row.draft=(await caption.inputValue())==="A new draft for tomorrow";
        await page.goto(origin+"/kinetic?from=missing-local-result",{waitUntil:"domcontentloaded"});
        await page.locator("[data-kinetic-picker]").waitFor();
        await page.waitForURL(origin+"/kinetic");
        assert(await page.locator("[data-kinetic-scenes] [data-kinetic-tile]").count()>10);
        await page.locator('[data-kinetic-scenes] [data-kinetic-tile="big-number"]').click();
        await page.locator('canvas[data-kinetic-player="main"]').waitFor();
        row.recovered=(await caption.inputValue())==="A new draft for tomorrow";
        assert.deepEqual(errors,[]);
        console.log(JSON.stringify(row));
        check(row,view);
        results.push(row);
      }catch(error){
        console.error(errors,page.url());
        await page.screenshot({path:dir+width+"-failure.png"}).catch(()=>{});
        throw error;
      }finally{await page.close();}
    }
    writeFileSync(dir+"review.json",JSON.stringify(results,null,2)+"\n");
  }finally{await browser.close();}
}
if(flag)await run();
const rows=JSON.parse(readFileSync(dir+"review.json"));
assert.equal(rows.length,2);
for(const view of views){
  const row=rows.find(r=>r.width===view.width);
  check(row,view);
  assert.equal(hash(readFileSync(dir+view.width+"-hero.png")),row.first);
  assert.equal(hash(readFileSync(dir+view.width+"-studio.png")),row.editor);
}
console.log("Motion preview playback, layout and editable draft verified at 390 and 1440.");
