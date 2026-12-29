// Locally measured layouts and original app screenshots only. Requires a disposable owner studio for --run.
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { mkdirSync, readFileSync, writeFileSync, statSync } from "node:fs";
import { createHash } from "node:crypto";
import sharp from "sharp";

const [group, command, port] = process.argv.slice(2);
const count = {image:19, video:25, edit:11, story:4}[group];
assert(count);
const slugs = [...readFileSync("src/components/launch/tools/" + group + ".ts","utf8").matchAll(/slug: "([\w-]+)"/g)].map(m=>m[1]);
assert.equal(new Set(slugs).size,count);
const out = "coverage/launch-" + group + "/";
const widths = [390,1440];
const hash = data => createHash("sha256").update(data).digest("hex");
const stamp = () => hash(["tools/" + group + ".ts","tool.tsx","tool.module.css","brief.tsx","launch.module.css",...(group==="story"?["deck.tsx","outline.ts","deck.module.css"]:[])].map(f=>readFileSync("src/components/launch/"+f,"utf8")).join("\n"));
const png = (slug,w) => out + w + "-" + slug + ".png";
const mode = process.argv[5];
const evidence = out + "evidence.json";

async function compare(page,slug,w) {
  const publicPage = JSON.parse(readFileSync("coverage/layout-source/" + slug + ".json"));
  const src = publicPage.sizes.find(s=>s.width===w);
  const first=tag=>src.extra.find(m=>m[0]===tag);
  const original = [first("H1"), first("P"), first("FORM")||first("A")].filter(Boolean);
  const current = await page.locator("[data-tool] > section:first-child").evaluate(section => {
    const rect = node => {
      const r=node.getBoundingClientRect(),css=getComputedStyle(node);
      return [node.tagName,...[r.left,r.top,r.width,r.height,parseFloat(css.fontSize),parseFloat(css.borderRadius)].map(Math.round)];
    };
    return [section.querySelector("h1"),section.querySelector("p"),section.querySelector("form, a")].map(rect);
  });
  const target=original.at(-1), actual=current.at(-1);
  const diff=actual.slice(1,5).map((n,i)=>n-target[i+1]);
  const capture=await page.screenshot({path:png(slug,w),animations:"disabled"});
  const palette=["#fbcb78","#82b9fc","#52e4b2"];
  const boxes=original.map((b,i)=>'<rect x="'+b[1]+'" y="'+b[2]+'" width="'+b[3]+'" height="'+b[4]+'" fill="'+palette[i]+'" fill-opacity="0.14" stroke="'+palette[i]+'" rx="'+b[6]+'"/>').join("");
  const svg=Buffer.from('<svg width="'+w+'" height="'+src.height+'" xmlns="http://www.w3.org/2000/svg"><rect width="100%" height="100%" fill="#131b23"/><rect width="100%" height="52" fill="#2b3d50"/>'+boxes+'</svg>');
  await sharp({create:{width:w*2,height:src.height,channels:3,background:"black"}})
    .composite([{input:svg,left:0,top:0},{input:capture,left:w,top:0}]).webp({quality:84}).toFile(png(slug,w)+".pair.webp");
  return {slug,w,original,current,diff,sha:hash(capture)};
}

async function visit(page,origin,slug,width){
  const response=await page.goto(origin+"/"+slug,{waitUntil:"domcontentloaded"});
  assert.equal(response.status(),200);
  const root=page.locator('[data-tool="'+slug+'"]');
  await root.waitFor();
  await page.evaluate(()=>document.fonts.ready);
  await page.waitForFunction(()=> {
    const control=document.querySelector('[data-tool] form, [data-tool] a');
    return control && Object.keys(control).some(k=>k.startsWith("__reactProps"));
  });
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),"Page overflow");
  const row=await compare(page,slug,width);
  const form=root.locator("form").first();
  if ((await form.count())===0) {
    const link=root.locator("section").first().locator("a").first();
    const url=await link.getAttribute("href");
    assert(/^\/[\w/-]+$/.test(url));
    const res=await page.request.get(origin+url,{maxRedirects:0});
    assert.equal(res.status(),200,url);
    row.destination=url;
  } else if (slug==="ai-presentation-maker") {
    const outline=page.getByLabel("Slide outline");
    await outline.fill("First\n- One\n\nSecond\n- Two");
    await page.getByLabel("Palette").selectOption("Ink");
    await page.getByRole("button",{name:"Present",exact:true}).click();
    const dialog=page.getByRole("dialog",{name:"Presentation"});
    await dialog.getByRole("button",{name:"Next"}).click();
    await dialog.getByRole("heading",{name:"Second"}).waitFor();
    const download=page.waitForEvent("download");
    await dialog.getByText("Save outline",{exact:true}).click();
    assert.equal(readFileSync(await (await download).path(),"utf8"),"# First\n- One\n\n# Second\n- Two\n");
    const pdf=await page.pdf({preferCSSPageSize:true,printBackground:true,path:out+width+"-deck.pdf"});
    row.pages=(pdf.toString("latin1").match(/\/Type\s*\/Page\b/g)||[]).length;
    assert.equal(row.pages,2,"Check the printed PDF");
    await dialog.getByRole("button",{name:"Edit slides"}).click();
    await page.reload({waitUntil:"domcontentloaded"});
    await page.waitForFunction(()=>document.querySelector("textarea")?.value.startsWith("First"));
    assert.equal(await page.getByLabel("Palette").inputValue(),"Ink");
    row.destination="slides";
  } else {
    const textbox=page.getByRole("textbox",{name:"Prompt"}).first();
    const words="Evening light " + slug;
    const submit=form.locator('button[type="submit"]');
    assert.match(await submit.innerText(),/^(Open studio|Add picture|Open edit|Add clip)/);
    const clip=(await page.getByLabel("Source clip").count())>0;
    const picture=(await page.getByLabel("Starting picture").count())>0;
    const isEdit=await form.getByText("Original size",{exact:true}).count();
    const duration=await form.getByLabel("Duration").count();
    const picker=page.locator('input[type="file"]').first();
    const attach=clip || isEdit || ["image-to-video-ai","sketch-to-video-ai"].includes(slug);
    assert(clip||picture);
    if (clip || isEdit) {
      await picker.setInputFiles({name:"bad.txt",mimeType:"text/plain",buffer:Buffer.from("wrong")});
      await root.getByRole("alert").waitFor();
    } else {
      await submit.click();
      await root.getByRole("alert").waitFor();
    }
    if (attach) {
      await picker.setInputFiles(clip?"coverage/canvas-pixel/film.mp4":"coverage/region-edit/390-edit-source.png");
      await form.getByRole("button",{name:clip?"Remove clip":"Remove picture"}).waitFor();
    }
    await textbox.fill(words);
    const model=clip?null:await form.getByLabel("Model").inputValue();
    const aspect=isEdit||clip?null:await form.getByLabel("Aspect ratio").inputValue();
    if(duration) await form.getByLabel("Duration").selectOption("5");
    const destination=clip?(slug.startsWith("remove-")?"/video-tools/remove-object":"/video-edit"):isEdit?"/edit":duration?"/video":"/image";
    if (mode) console.log("expected",destination,model,duration,clip,isEdit);
    await submit.click();
    await page.waitForURL(u=>u.pathname===destination,{waitUntil:"commit"});
    const query=new URL(page.url()).searchParams;
    assert.equal(query.get("prompt"),words);
    if(model)assert.equal(query.get("model"),model);
    if(aspect)assert.equal(query.get("aspect"),aspect);
    if(duration)assert.equal(query.get("seconds"),"5");
    if(attach)assert.match(query.get(clip?"video":"image")||"",/^\/api\/files\//);
    row.destination=destination;
    row.uploaded=!!attach;
  }
  console.log(slug,width,row.diff.join(","),row.destination);
  return row;
}

if(command==="--run"){
  assert(/^\d+$/.test(port));
  mkdirSync(out,{recursive:true});
  const origin="http://127.0.0.1:"+port;
  const status=await (await fetch(origin+"/api/status",{redirect:"error"})).json();
  assert(!status.viewer && !status.pool && status.demoMode==="off" && status.engineMode==="open");
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
  const result={stamp:stamp(),rows:[]};
  try{
    for(const width of widths){
      const context=await browser.newContext({viewport:{width,height:width===390?844:900},reducedMotion:"reduce",serviceWorkers:"block"});
      const errors=[];
      await context.route("**/*",route=>{
        const req=route.request(), url=new URL(req.url());
        if(url.origin!==origin)return route.abort();
        if(["GET","HEAD"].includes(req.method())||req.method()==="POST"&&url.pathname==="/api/uploads")return route.continue();
        if(url.pathname==="/api/generations" && url.searchParams.get("preview")!=="1")errors.push("Unexpected generation attempt");
        return route.abort();
      });
      const page=await context.newPage();
      page.setDefaultTimeout(15000);
      page.on("pageerror",e=>errors.push(e.message.slice(0,150)));
      for(const slug of slugs){
        if (mode && slug!==mode)continue;
        try{
          result.rows.push(await visit(page,origin,slug,width));
          assert.deepEqual(errors,[]);
        }catch(e){
          console.error(slug,width,errors,page.url(),await page.locator("[role=alert]").allInnerTexts());
          await page.screenshot({path:out+"failed.png"});
          throw e;
        }
      }
      await context.close();
    }
    if (!mode)writeFileSync(evidence,JSON.stringify(result,null,2)+"\n");
  }finally{await browser.close();}
}
if (!mode) {
  const proof=JSON.parse(readFileSync(evidence));
  assert.equal(proof.stamp,stamp());
  assert.equal(proof.rows.length,count*2);
  for(const w of widths)for(const slug of slugs){
    const row=proof.rows.find(r=>r.w===w&&r.slug===slug);
    assert(row?.destination);
    assert.equal(row.sha,hash(readFileSync(png(slug,w))));
    assert(statSync(png(slug,w)+".pair.webp").size>2500);
    if(row.destination==="slides")assert.equal(row.pages,2);
    assert(row.diff.every(n=>Math.abs(n)<=2),slug+" action mismatch "+row.diff);
  }
  console.log("Reviewed "+count+" studio handoffs at 390 and 1440.");
}
