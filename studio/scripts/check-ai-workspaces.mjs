// Run on an isolated local studio. Verify the actual composer on the four alternate routes.
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
const routes = ["image", "video", "video/edit", "video/reframe"];
const widths = [390, 1440];
const output = "coverage/ai-workspaces/";
const name = (route, width) => output + width + "-" + route.replace("/", "-") + ".png";
const digest = path => createHash("sha256").update(readFileSync(path)).digest("hex");
const [run, port] = process.argv.slice(2);
if (run === "--run") {
  assert(/^\d+$/.test(port));
  const origin = "http://127.0.0.1:" + port;
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  const rows = [];
  mkdirSync(output, { recursive:true });
  try {
    for (const width of widths) {
      for (const route of routes) {
        const page = await browser.newPage({ serviceWorkers:"block", viewport:{width, height:width===390?844:900}, reducedMotion:"reduce" });
        const errors = [];
        page.setDefaultTimeout(14000);
        page.on("pageerror", e => errors.push(e.message));
        await page.route("**/*", r => {
          const req = r.request(), url = new URL(req.url());
          if (url.origin === origin && ["GET","HEAD"].includes(req.method())) return r.continue();
          if (url.pathname === "/api/generations" && url.searchParams.get("preview") !== "1") errors.push("Unexpected generation");
          return r.abort();
        });
        const path = name(route,width);
        try {
          const response = await page.goto(origin + "/ai/" + route, { waitUntil:"domcontentloaded" });
          assert.equal(response.status(), 200);
          const composer = page.locator("[data-composer]").first();
          await composer.waitFor();
          await page.evaluate(() => document.fonts.ready);
          await page.waitForTimeout(620);
          const controls = page.locator("[data-studio-controls]").first();
          const dims = await controls.evaluate(el => {
            const r=el.getBoundingClientRect();
            return [r.left,r.top,r.width,r.height,el.scrollWidth-el.clientWidth].map(Math.round);
          });
          const title = await page.locator("main h1").first().innerText();
          const buttons = await composer.getByRole("button").count();
          assert(buttons >= 2 && title.trim());
          await page.screenshot({path, animations:"disabled"});
          console.log(route,width,dims,title,buttons);
          assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
          assert(dims[4]<=1, "Controls overflow");
          if (width===1440 && route!=="image") assert.equal(dims[2],332);
          const prompt = composer.getByRole("textbox",{name:"Prompt"}).first();
          if (route === "video" || route === "image") {
            const value = "Quiet harbor at dawn";
            await prompt.fill(value);
            await page.waitForFunction(text=>Object.entries(sessionStorage).some(([k,v])=>k.startsWith("fuobe:draft:") && v===text),value);
            await page.reload({waitUntil:"domcontentloaded"});
            await prompt.waitFor();
            await page.waitForFunction(text=>Array.from(document.querySelectorAll("textarea, [contenteditable=true]")).some(n=>(n.value||n.textContent).includes(text)),value);
          }
          assert.deepEqual(errors,[]);
          rows.push({width,route,dims,title,buttons,sha256:digest(path)});
        } catch (err) {
          await page.screenshot({path:output+"failure.png"});
          console.error(errors);
          throw err;
        } finally { await page.close(); }
      }
    }
    writeFileSync(output+"evidence.json",JSON.stringify(rows,null,2)+"\n");
  } finally { await browser.close(); }
}
const rows = JSON.parse(readFileSync(output+"evidence.json"));
assert.equal(rows.length,8);
for (const width of widths) for (const route of routes) {
  const r=rows.find(o=>o.width===width && o.route===route);
  assert(r && r.title && r.buttons>=2 && r.dims[4]<=1);
  if (width===1440 && route!=="image") assert.equal(r.dims[2],332);
  assert.equal(r.sha256,digest(name(route,width)));
}
console.log("All four live studio routes passed at both widths.");
