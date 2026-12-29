// Read-only browser check for a fresh local open-engine installation.
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const expected = [
  ["image", "Z-Image Turbo"],
  ["edit", "Qwen-Image-Edit 2511"],
  ["inpaint", "MOSS AnyPaint"],
  ["video", "Wan 2.2 5B"],
  ["audio/speech", "Chatterbox Multilingual"],
  ["image?model=oss-flux1-schnell", "FLUX.1 [schnell]"],
];
const out = (path) => join("coverage/open-defaults", path);
const widths = [390, 1440];
const name = (path) => path.replaceAll(/[^a-z0-9]/g, "-");
async function run(port) {
  assert(/^\d+$/.test(port));
  mkdirSync(out(""), { recursive: true });
  const origin = "http://127.0.0.1:" + port;
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  try {
    const results = [];
    for (const [path, model] of expected) {
      const page = await browser.newPage({ reducedMotion: "reduce", serviceWorkers: "block" });
      const errors = [];
      await page.route("**/*", (route) => {
        const request = route.request();
        if (request.method() !== "GET" || new URL(request.url()).origin !== origin) return route.abort();
        return route.continue();
      });
      page.on("pageerror", (e) => errors.push(e.message.slice(0, 120)));
      const composer = page.locator("[data-composer]:visible").first();
      try {
        const status = await (await page.request.get(origin + "/api/status")).json();
        assert.equal(status.demoMode, "off");
        assert.equal(status.engineMode, "open");
        for (const width of widths) {
          await page.setViewportSize({ width, height: width === 390 ? 844 : 960 });
          await page.goto(origin + "/" + path, { waitUntil: "domcontentloaded" });
          const label = width === 390 && path === "edit" ? "Qwen Edit 2511" : model;
          await composer.getByText(label, { exact: true }).filter({ visible: true }).first().waitFor({ timeout: 12000 });
          await page.evaluate(() => document.fonts.ready);
          await page.waitForTimeout(450);
          assert((await composer.innerText()).includes(label));
          assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), path + " overflow");
          await page.screenshot({ path: out(width + "-" + name(path) + ".png"), animations: "disabled" });
          results.push({ width, path, model });
        }
        assert.deepEqual(errors, []);
        console.log(path, model);
      } catch (e) {
        await page.screenshot({ path: out("failure.png") });
        console.error(path, (await composer.allInnerTexts()).join(" ").slice(-350));
        throw e;
      } finally {
        await page.close();
      }
    }
    writeFileSync(out("checked.json"), JSON.stringify(results, null, 2) + "\n");
  } finally {
    await browser.close();
  }
}

if (process.argv[2]) await run(process.argv[2]);
const observed = JSON.parse(readFileSync(out("checked.json")));
assert.deepEqual(observed, expected.flatMap(([path, model]) => widths.map((width) => ({ width, path, model }))));
for (const { width, path } of observed) assert(statSync(out(width + "-" + name(path) + ".png")).size > 1000);
console.log("Verified", observed.length, "studio and model selections.");
