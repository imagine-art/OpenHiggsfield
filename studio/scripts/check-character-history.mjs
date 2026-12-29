// Isolated browser test. Only writes a disposable character and two original graphic references.
import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { chromium } from "playwright-core";
import sharp from "sharp";

const [flag, port] = process.argv.slice(2);
const out = "coverage/character-history/";
const hash = bytes => createHash("sha256").update(bytes).digest("hex");
const widths = [390,1440];
const make = color => sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="384" height="384"><rect width="384" height="384" fill="#15253c"/><path d="M49 193 158 66 317 96 277 302 169 327Z" fill="${color}"/><circle cx="167" cy="159" r="24" fill="#15253c"/><circle cx="244" cy="159" r="24" fill="#15253c"/><path d="M145 233 Q192 294 256 224" fill="none" stroke="#15253c" stroke-width="15"/></svg>`)).png().toBuffer();

async function run() {
  assert.equal(flag,"--run");
  assert(/^\d{1,5}$/.test(port));
  const origin = "http://127.0.0.1:"+port;
  const status = await (await fetch(origin+"/api/status",{redirect:"error"})).json();
  assert.equal(status.demoMode,"off");
  assert(!status.remote && !status.pool && !status.viewer);
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
  mkdirSync(out,{recursive:true});
  const rows = [];
  try {
    for (const width of widths) {
      const mobile = width===390;
      const page = await browser.newPage({viewport:{width,height:mobile?844:900},isMobile:mobile,hasTouch:mobile,reducedMotion:"reduce",serviceWorkers:"block"});
      page.setDefaultTimeout(18000);
      const first = "Moon"+randomBytes(4).toString("hex");
      const next = "Sky"+first.slice(4);
      const errors=[];
      const captures={};
      let id="";
      let uploads=0;
      let denyNext=false;
      let denied=0;
      const button = (name,scope=page) => scope.getByRole("button",{name,exact:true});
      const dialog = page.getByRole("dialog");
      const permission = dialog.getByRole("checkbox",{name:/I have permission/});
      const snap = async name => {
        await page.waitForTimeout(160);
        assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
        captures[name]=hash(await page.screenshot({path:out+width+"-"+name+".png",animations:"disabled"}));
      };
      const attach = async color => {
        const buffer = await make(color);
        await dialog.locator("input[type=file]").first().setInputFiles({name:"companion.png",mimeType:"image/png",buffer});
        await permission.waitFor();
        await page.waitForFunction(()=>document.querySelector('[role=dialog] input[type=checkbox]:enabled'));
        assert(!await permission.isChecked());
        await permission.check();
        return hash(buffer);
      };
      const save = async (method,title) => {
        const saved = page.waitForResponse(r=>r.request().method()===method && r.url()===origin+"/api/elements"+(id?"/"+id:""));
        await button(title,dialog).click();
        const response = await saved;
        assert.equal(response.status(),method==="POST"?201:200);
        const record = await response.json();
        await dialog.waitFor({state:"hidden"});
        return record;
      };
      const open = async name => {
        await page.goto(origin+"/elements",{waitUntil:"domcontentloaded"});
        const tile=page.getByRole("link",{name:"Open "+name,exact:true});
        await tile.waitFor();
        assert.equal(await tile.getAttribute("href"),"/elements/"+id);
        await tile.click();
        await button("Edit "+name).waitFor();
      };
      await page.route("**/*",route=>{
        const req=route.request();
        const url=new URL(req.url());
        if(url.origin!==origin) return route.abort();
        if(["GET","HEAD"].includes(req.method()))return route.continue();
        if(req.method()==="POST" && url.pathname==="/api/uploads" && ++uploads<=2) return route.continue();
        if(req.method()==="POST" && url.pathname==="/api/elements" && !id) return route.continue();
        if(id && req.method()==="PATCH" && url.pathname==="/api/elements/"+id) {
          if (denyNext) {
            denyNext=false;
            denied++;
            return route.fulfill({status:503,json:{error:"Please retry this save"}});
          }
          return route.continue();
        }
        if (req.method()==="POST" && url.pathname==="/api/generations" && url.search==="?preview=1") {
          // A local price check shares the job endpoint. Never send it to a provider.
          const probe=req.postDataJSON();
          if (probe.modelId!=="oss-idol" || probe.feature!=="image-to-3d-views-step") errors.push("unexpected preview");
          return route.abort();
        }
        if (/generation|training|provider|estimate|upload/.test(url.pathname)) {
          const body = req.postDataJSON() ?? {};
          errors.push([req.method(),url.pathname,Object.keys(body),body.feature,body.modelId]);
        }
        return route.abort();
      });
      page.on("pageerror",e=>errors.push(e.message.slice(0,140)));
      try {
        await page.goto(origin+"/elements",{waitUntil:"domcontentloaded"});
        await button("New element").first().click();
        await dialog.getByLabel("Name",{exact:true}).fill(first);
        assert(!await button("Create character",dialog).isEnabled());
        const original = await attach("#f5c276");
        await permission.uncheck();
        assert(!await button("Create character",dialog).isEnabled());
        assert.equal(await button("Add side and back views",dialog).count(),0);
        await snap("permission");
        await permission.check();
        const created = await save("POST","Create character");
        id=created.id;
        assert.match(id,/^[\w-]{10}$/);
        assert(created.history.permissionAt && created.history.version===1);
        assert.equal(created.description,null);
        await open(first);
        await button("Edit "+first).click();
        await dialog.getByLabel("Name",{exact:true}).fill(next);
        await button("Remove photo",dialog).click();
        const replacement=await attach("#9a6cfa");
        denyNext=true;
        await button("Save",dialog).click();
        await page.getByText("Please retry this save",{exact:false}).first().waitFor();
        assert.equal(await dialog.getByLabel("Name",{exact:true}).inputValue(),next);
        assert(await permission.isChecked());
        const edited=await save("PATCH","Save");
        assert.equal(edited.history.version,2);
        assert.deepEqual(edited.history.aliases,[first]);
        assert.notEqual(edited.references[0],created.references[0]);
        await open(next);
        await button("Edit "+next).click();
        await dialog.getByText(/Reference history/).click();
        await button("Load version 1").waitFor();
        await snap("history");
        await button("Load version 1").click();
        assert.equal(await dialog.getByLabel("Name",{exact:true}).inputValue(),first);
        assert(!await permission.isChecked());
        await permission.check();
        const restored=await save("PATCH","Save");
        assert.deepEqual(restored.references,created.references);
        assert.deepEqual(restored.history.previous[0].references,edited.references);
        assert.deepEqual(restored.history.aliases,[next]);
        assert.equal(restored.history.version,3);
        for(const [record,expected] of [[edited,replacement],[restored,original]]) {
          const file = record.references[0];
          assert(file.startsWith("/api/files/uploads/"));
          const data=await fetch(origin+file,{redirect:"error"});
          assert.equal(hash(Buffer.from(await data.arrayBuffer())),expected);
        }
        await open(first);
        await page.waitForFunction(name=>[...document.querySelectorAll("[data-composer] textarea")].some(t=>t.value.includes("@"+name)),first);
        const title = page.locator("header h1").first();
        assert(await title.evaluate(el => {
          const box = el.getBoundingClientRect(), tools = el.nextElementSibling.getBoundingClientRect();
          return box.right <= tools.left && (el.scrollWidth <= el.clientWidth || getComputedStyle(el).overflowX==="hidden");
        }));
        await page.locator("[data-composer]").getByText(/Qwen.*Edit.*2511/).filter({visible:true}).first().waitFor();
        await snap("production");
        assert.deepEqual(errors,[]);
        assert.equal(denied,1);
        assert.equal(uploads,2);
        rows.push({width,original,replacement,uploads,denied,versions:[created,edited,restored].map(el=>el.history.version),captures});
        console.log(width,"permission, retry, rename, restore and reuse passed");
      } catch (error) {
        await page.screenshot({path:out+width+"-failure.png"}).catch(()=>{});
        console.error(page.url(),errors,(await page.locator("body").innerText()).slice(-460));
        throw error;
      } finally {
        await page.close();
        if (/^[\w-]{10}$/.test(id)) {
          const url=origin+"/api/elements/"+id;
          const saved=await (await fetch(url,{redirect:"error"})).json();
          if(saved.id===id && [first,next].includes(saved.name)) assert.equal((await fetch(url,{method:"DELETE",redirect:"error"})).status,204);
        }
      }
    }
    writeFileSync(out+"evidence.json",JSON.stringify(rows,null,2)+"\n");
  } finally {await browser.close();}
}
if(flag)await run();
const proof=JSON.parse(readFileSync(out+"evidence.json"));
assert.deepEqual(proof.map(r=>r.width),widths);
for(const row of proof) {
  assert.equal(row.denied,1);
  assert.equal(row.uploads,2);
  assert.deepEqual(row.versions,[1,2,3]);
  assert.notEqual(row.original,row.replacement);
  for(const label of ["permission","history","production"])assert.equal(row.captures[label],hash(readFileSync(out+row.width+"-"+label+".png")));
}
console.log("Character reference checks passed at both widths.");
