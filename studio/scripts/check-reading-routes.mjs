// Only the studio and local numeric reference measurements are read. No inference or key is needed.
import assert from "node:assert/strict";
import { readFileSync, writeFileSync, statSync, mkdirSync } from "node:fs";
import { createHash } from "node:crypto";
import { chromium } from "playwright-core";
import sharp from "sharp";
import { modelPages, localChoice } from "../src/components/launch/model-pages.ts";
import { notes } from "../src/components/journal/notes.ts";

const [group, command, port, list] = process.argv.slice(2);
assert(["models","journal"].includes(group));
const models=group==="models";
const rows=models ? modelPages : [{slug:"journal"},...notes];
const dir="coverage/reading-"+group+"/";
const file=dir+"review.json";
const digest=data=>createHash("sha256").update(data).digest("hex");
const fields=models ? ["launch/model-intro.tsx","launch/model-start.tsx","launch/model-pages.ts","launch/model.module.css"] : ["journal/notes.ts","journal/reader.tsx","journal/index-view.tsx","journal/journal.module.css"];
const stamp=digest(fields.map(f=>readFileSync("src/components/"+f,"utf8")).join("\n"));
const name=(index,w)=>dir+w+"-"+index;
const widths=[390,1440];
const input=pathname=>JSON.parse(readFileSync("coverage/layout-source/"+pathname.slice(1).replaceAll("/","_")+".json"));
async function visit(page,origin,item,index,width,publicPaths) {
  const path=models?"/"+item.slug:index?"/blog/"+item.slug:"/blog";
  const res=await page.goto(origin+path,{waitUntil:"domcontentloaded"});
  assert.equal(res.status(),200,path);
  const root=page.locator(models?"[data-model-intro]":"[data-reading]");
  await root.waitFor();
  assert.equal(await root.getAttribute(models?"data-model-intro":"data-reading"),item.slug);
  await page.evaluate(()=>document.fonts.ready);
  if(models) await root.locator('form button[type="submit"]:enabled').waitFor();
  const actual=await root.evaluate((el,models)=>{
    const boxes=[el.querySelector("h1")];
    if (models)boxes.push(el.querySelector("section:first-child > a, section:first-child > form"));
    else if(el.getAttribute("data-reading")==="journal")boxes.push(el.querySelector("section > a"));
    return boxes.map(box=>{
      const r=box.getBoundingClientRect();
      return [r.left,r.top,r.width,r.height].map(Math.round);
    });
  },models);
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),"Page overflow "+path);
  const ref=input(models?path:publicPaths[index]);
  assert.equal(ref.code,200);
  const source=ref.sizes.find(s=>s.width===width);
  const original=source.extra.find(r=>r[0]==="H1");
  const artworkTitle=models && item.slug==="seedance/2-5" && !original;
  if(artworkTitle)assert.deepEqual(source.extra.find(r=>r[0]==="A").slice(1,5),(width===390?item.mobile:item.desktop).slice(5,9));
  const expected=[artworkTitle?(width===390?item.mobile:item.desktop).slice(0,4):original.slice(1,5)];
  if(models) {
    const m=width===390?item.mobile:item.desktop;
    assert.deepEqual(expected[0],m.slice(0,4));
    expected.push(m.slice(5,9));
  } else if (index===0) expected.push(source.extra.find(r=>r[0]==="A" && r[4]>200).slice(1,5));
  const diff=actual.flat().map((n,i)=>n-expected.flat()[i]);
  const shot=await page.screenshot({animations:"disabled",path:name(index,width)+".png"});
  const layout=expected.map(([x,y,w,h],i)=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" fill="#243c46" stroke="'+(i?"#73f1d3":"#ffcd77")+'" />').join("");
  const reference=Buffer.from('<svg width="'+width+'" height="'+source.height+'" xmlns="http://www.w3.org/2000/svg"><rect width="100%" height="100%" fill="#101719"/><rect width="100%" height="52" fill="#304452"/>'+layout+'</svg>');
  await sharp({create:{width:width*2,height:source.height,channels:3,background:"black"}}).composite([{input:reference,left:0,top:0},{input:shot,left:width,top:0}]).webp().toFile(name(index,width)+".pair.webp");
  const proof={index,path,width,expected,actual,diff,artworkTitle,sha:digest(shot)};
  if (diff.some(d=>Math.abs(d)>2)) console.log("box",path,width,diff.join(","));
  if(models) {
    const form=root.locator("form");
    await form.locator('button[type="submit"]:enabled').waitFor();
    const direct=root.locator("section:first-child > a");
    if (artworkTitle) {
      await root.getByRole("button",{name:"Next shot"}).click();
      await root.getByRole("link",{name:/slow crane/}).click();
      assert.match(await form.getByLabel("Prompt").inputValue(),/slow crane/);
      await root.getByRole("button",{name:"Previous shot"}).click();
    }
    if(await direct.count()) {
      await direct.click();
      await page.waitForURL(url=>url.hash==="#start");
    }
    await form.getByRole("button",{name:"Sample"}).click();
    const prompt=form.getByLabel("Prompt");
    assert.equal(await prompt.inputValue(),item.sample);
    const local=localChoice(item.mode);
    const select=form.getByLabel("Model");
    assert.equal(await select.inputValue(),local.id);
    if(item.model)assert(await select.locator('option[value="'+item.model+'"]').isDisabled());
    const words="A clear afternoon "+index;
    await prompt.fill(words);
    await form.getByRole("button",{name:"Review"}).click();
    await page.waitForURL(url=>url.pathname==="/"+item.mode,{waitUntil:"commit"});
    const query=new URL(page.url()).searchParams;
    assert.equal(query.get("model"),local.id);
    assert.equal(query.get("prompt"),words);
    proof.link="/"+item.mode;
  } else if(index) {
    const link=root.getByRole("link",{name:"Open the tool"});
    proof.link=await link.getAttribute("href");
    assert.equal(proof.link,item.href);
    assert((await page.request.get(origin+item.href,{maxRedirects:0})).ok(),item.href);
    const next=await root.getByRole("link",{name:/Next exercise/}).getAttribute("href");
    assert(notes.some(n=>"/blog/"+n.slug===next && n.slug!==item.slug));
  } else {
    const hero=root.locator("section").first().locator("a").first();
    proof.link=await hero.getAttribute("href");
    await root.getByRole("button",{name:"Next exercise"}).click();
    assert.notEqual(await hero.getAttribute("href"),proof.link);
    await root.getByRole("button",{name:"Previous exercise"}).click();
    assert.equal(await hero.getAttribute("href"),proof.link);
    await root.getByLabel("Topic").selectOption("Video");
    await root.getByLabel("Search exercises").fill("readable motion");
    await root.getByRole("link",{name:/Make motion readable/}).waitFor();
    await root.getByLabel("Search exercises").fill("zzxyz");
    await root.getByText(/No matches/).waitFor();
    await root.getByRole("button",{name:"Clear"}).click();
    assert.equal(await root.locator("#notes a").count(),notes.length);
  }
  return proof;
}
if(command==="--run"){
  assert(/^\d+$/.test(port));
  mkdirSync(dir,{recursive:true});
  const origin="http://127.0.0.1:"+port;
  const status=await (await fetch(origin+"/api/status",{redirect:"error"})).json();
  assert.equal(status.engineMode,"open");
  assert.equal(status.demoMode,"off");
  const publicPaths=models?[]:JSON.parse(readFileSync(list)).find(r=>r.id==="destination-articles").screens;
  if(!models)assert.equal(publicPaths.length,rows.length);
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
  const results=[];
  try {
    for(const width of widths){
      const page=await browser.newPage({viewport:{width,height:width===390?844:900},serviceWorkers:"block",reducedMotion:"reduce"});
      const errors=[];
      page.setDefaultTimeout(18000);
      page.on("pageerror",e=>errors.push(e.message.slice(0,160)));
      await page.route("**/*",r=>{
        const req=r.request(),url=new URL(req.url());
        if(url.origin===origin && ["GET","HEAD"].includes(req.method()))return r.continue();
        if(url.pathname==="/api/generations" && url.searchParams.get("preview")!=="1")errors.push("Unexpected job attempt");
        return r.abort();
      });
      for (const [index,item] of rows.entries()) {
        try {
          results.push(await visit(page,origin,item,index,width,publicPaths));
          assert.deepEqual(errors,[]);
        }catch(e){
          console.error(width,item.slug,page.url(),errors);
          await page.screenshot({path:dir+"failed.png"});
          throw e;
        }
      }
      console.log("Visited",rows.length,group,width);
      await page.close();
    }
  }finally{await browser.close();}
  writeFileSync(file,JSON.stringify({results,stamp},null,2)+"\n");
}
const report=JSON.parse(readFileSync(file));
assert.equal(report.stamp,stamp);
assert.equal(report.results.length,rows.length*2);
for (const [index,item] of rows.entries()) for(const w of widths) {
  const result=report.results.find(r=>r.index===index && r.width===w);
  assert(result.link);
  assert.equal(result.sha,digest(readFileSync(name(index,w)+".png")));
  assert(statSync(name(index,w)+".pair.webp").size>3000);
  assert.deepEqual(result.actual.flat().map((n,i)=>n-result.expected.flat()[i]),result.diff);
  assert(result.diff.every(n=>Math.abs(n)<=2),item.slug+" "+w+" geometry "+result.diff);
}
console.log(group, "read and verified",report.results.length,"screens");
