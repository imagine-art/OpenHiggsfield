// node scripts/check-studio-launch.mjs --run PORT with a private, empty studio and a local Chrome.
// Saves one original PNG per Edit check. No generation or third-party requests are permitted.
import { chromium } from "playwright-core";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";
import sharp from "sharp";

const [flag, port] = process.argv.slice(2);
const output = name => "coverage/studio-launch/" + name;
const hash = bytes => createHash("sha256").update(bytes).digest("hex");
const entries = [
  { path: "/ai-image", mode: "image", title: "Z-Image Turbo", aspect: "4:3", model: "oss-z-image-turbo", desktop: [272,270,896,216], mobile: [24,136,342,108] },
  { path: "/ai-video", mode: "video", title: "Wan 2.2 5B", aspect: "9:16", model: "oss-wan22-5b", desktop: [321,310,799,144], mobile: [24,188,342,108] },
  { path: "/image-editing", mode: "edit", title: "Qwen-Image-Edit 2511", model: "oss-qwen-edit", desktop: [96,258,672,120], mobile: [16,432,358,108] },
];
const prompt = "Cobalt paper sails in a warm winter sky";
const box = async (locator) => {
  const rect = await locator.boundingBox();
  assert(rect, await locator.count() + " matching nodes without a visible box");
  return [rect.x,rect.y,rect.width,rect.height].map(Math.round);
};
function checkSize(actual, expected) {
  assert.equal(actual.length, expected.length);
  for (let i=0;i<actual.length;i++) assert(Math.abs(actual[i]-expected[i]) <= 1, JSON.stringify({ actual, expected }));
}

async function run() {
  assert.equal(flag, "--run");
  assert(/^\d{1,5}$/.test(port));
  const origin = "http://127.0.0.1:" + port;
  const status = await (await fetch(origin + "/api/status", { redirect: "error" })).json();
  assert.equal(status.demoMode, "off");
  assert(!status.remote && !status.pool && !status.viewer);
  mkdirSync(output(""), { recursive: true });
  const png = await sharp({ create: { width: 480, height: 360, channels: 3, background: "#247693" } }).png().toBuffer();
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  const rows = [];
  try {
    for (const entry of entries) for (const width of [390,1440]) {
      const mobile = width === 390;
      const {mode,path} = entry;
      const key = width+"-"+mode;
      const page = await browser.newPage({viewport:{width,height:mobile ? 844 : 900},isMobile:mobile,hasTouch:mobile,reducedMotion:"reduce",serviceWorkers:"block"});
      const errors = [];
      page.setDefaultTimeout(60000);
      page.on("pageerror", error => errors.push(error.message.slice(0,150)));
      let uploads = 0;
      await page.route("**/*", route => {
        const req = route.request(), url = new URL(req.url());
        if (url.origin !== origin) return route.abort();
        if (["GET","HEAD"].includes(req.method())) return route.continue();
        if (req.method() === "POST" && url.pathname === "/api/uploads" && mode === "edit" && ++uploads === 1) return route.continue();
        if (/generation|provider|estimate|uploads/.test(url.pathname)) errors.push(url.pathname);
        return route.abort();
      });
      try {
        await page.goto(origin+path,{waitUntil:"domcontentloaded"});
        await page.locator("[data-launch] h1").waitFor();
        await page.evaluate(()=>document.fonts.ready);
        await page.waitForTimeout(550);
        const noOverflow = () => page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth);
        assert(await noOverflow(),key+" overflow");
        const header = await box(page.locator("header"));
        const heading = await box(page.locator("h1"));
        const navigation = mobile ? null : await box(page.getByRole("navigation"));
        if (navigation) checkSize(navigation,[44,6,917,40]);
        const capture = async suffix => hash(await page.screenshot({path:output(key+suffix+".png"), animations:"disabled"}));
        const first = await capture("");
        checkSize(header,[0,0,width,52]);
        checkSize(heading,mobile ? entry.mobile : entry.desktop);
        if (mobile) {
          const menu = page.getByLabel("Show tools");
          await menu.click();
          await page.getByRole("navigation").getByRole("link",{name:"Library"}).waitFor();
          await menu.click();
          if (mode === "video") await page.getByRole("button",{name:"Plan a shot"}).click();
        }
        const picker = page.getByLabel("Starting picture");
        const choose = bytes => picker.setInputFiles({name:"tide.png",mimeType:"image/png",buffer:bytes});
        await choose(Buffer.alloc(0));
        await page.getByRole("alert").filter({hasText:"Choose a JPG"}).waitFor();
        await choose(png);
        const select = page.getByLabel("Model",{exact:true});
        if (mode !== "video") assert.equal(await select.inputValue(), "oss-qwen-edit");
        if (mode !== "edit") {
          await page.getByRole("button",{name:"Remove picture"}).click();
          assert.equal(await select.inputValue(),entry.model);
          const ratio = page.getByLabel("Aspect ratio");
          if (mode==="video") {
            const duration = page.getByLabel("Duration");
            await select.selectOption("oss-wan22-14b");
            await duration.selectOption("7");
            await select.selectOption(entry.model);
            assert.equal(await duration.inputValue(),"5");
            await duration.selectOption("3");
          } else {
            await select.selectOption("oss-qwen-image");
            await select.selectOption(entry.model);
          }
          await ratio.selectOption(entry.aspect);
        }
        await page.getByLabel("Prompt", { exact:true }).fill(prompt);
        const form = await box(page.getByRole("form",{name:"Start a project"}));
        if (!mobile && mode!=="edit") checkSize(form,[381,632,678,116]);
        if (mobile && mode==="image") checkSize(form,[24,332,342,168]);
        assert(await noOverflow());
        const ready = await capture("-ready");
        await page.locator("button[type=submit]").click();
        await page.waitForURL(u => u.pathname==="/"+mode, {waitUntil:"domcontentloaded"});
        const link = new URL(page.url());
        assert.equal(link.searchParams.get("prompt"),prompt);
        assert.equal(link.searchParams.get("model"),entry.model);
        assert.equal(link.searchParams.has("go"),false);
        if (entry.aspect) assert.equal(link.searchParams.get("aspect"),entry.aspect);
        if (mode==="video") assert.equal(link.searchParams.get("seconds"),"3");
        if (mode==="edit") {
          const url = link.searchParams.get("image");
          assert.match(url,/^\/api\/files\/uploads\//);
          const saved = await page.request.get(origin+url,{maxRedirects:0});
          assert(saved.ok() && (await saved.body()).equals(png));
        }
        const composer = page.locator("[data-composer]:visible").first();
        await composer.getByText(mobile && mode==="edit" ? "Qwen Edit 2511" : entry.title,{exact:true}).filter({visible:true}).first().waitFor();
        await page.waitForFunction(value => [...document.querySelectorAll("[data-composer] textarea")].some(el=>el.value===value),prompt);
        await page.waitForTimeout(300);
        assert(await noOverflow());
        assert.deepEqual(errors,[]);
        assert.equal(uploads,mode==="edit" ? 1 : 0);
        const draft = await capture("-draft");
        rows.push({key,mode,width,header,navigation,heading,form,first,ready,draft,uploads,model:entry.model,prompt});
        console.log(key, "passed");
      } catch(error) {
        console.error(key,page.url(),errors,(await page.locator("body").innerText()).slice(-320));
        await page.screenshot({path:output(key+"-failure.png")}).catch(()=>{});
        throw error;
      } finally { await page.close(); }
    }
    writeFileSync(output("evidence.json"),JSON.stringify(rows,null,2)+"\n");
  } finally { await browser.close(); }
}
if(flag) await run();
const proof = JSON.parse(readFileSync(output("evidence.json")));
assert.equal(proof.length,6);
for (const entry of entries) for (const width of [390,1440]) {
  const key = width+"-"+entry.mode;
  const row = proof.find(r=>r.key===key);
  assert.equal(row.model,entry.model);
  assert.equal(row.prompt,prompt);
  assert.equal(row.uploads,entry.mode==="edit"?1:0);
  checkSize(row.header,[0,0,width,52]);
  if (width === 1440) checkSize(row.navigation,[44,6,917,40]);
  checkSize(row.heading,width===390?entry.mobile:entry.desktop);
  if (width===1440 && entry.mode!=="edit") checkSize(row.form,[381,632,678,116]);
  if (width===390 && entry.mode==="image") checkSize(row.form,[24,332,342,168]);
  for (const [name,suffix] of [["first",""],["ready","-ready"],["draft","-draft"]]) {
    assert.equal(row[name],hash(readFileSync(output(key+suffix+".png"))));
  }
}
console.log("Verified three launch pages, six drafts, image upload and the first view at both sizes.");
