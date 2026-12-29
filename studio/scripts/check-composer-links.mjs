// Verify prompt, model and aspect navigation without a single paid or local submission.
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { chromium } from "playwright-core";
import { disposableStudio } from "./disposable-studio.mjs";
import { evidence, widths } from "./studio-route-evidence.mjs";

const out = "coverage/composer-links";
const scenes = ["local", "link", "restored", "other", "local-again"];
const proof = await evidence(out, (f, width) => {
  assert.deepEqual(f.errors, []);
  assert.deepEqual(f.scenes, scenes);
  assert.ok(f.keptLocal && f.linked && f.reload && f.changed && f.back);
  assert.ok(f.model.includes("Z-Image Turbo") && f.aspect.includes("16:9"));
  return scenes.map(name => width + "-" + name);
});
const { origin } = await disposableStudio();
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ["--disable-background-networking"] });
try {
  for (const [width, height] of widths) {
    const page = await browser.newPage({ viewport: { width, height }, hasTouch: width === 390, reducedMotion: "reduce", serviceWorkers: "block" });
    page.setDefaultTimeout(8500);
    const f = { errors: [], scenes: [] };
    page.on("pageerror", err => f.errors.push(err.name));
    await page.route("**/*", route => {
      const req = route.request(), url = new URL(req.url());
      if (url.origin !== origin) return route.abort();
      if (["GET", "HEAD"].includes(req.method())) return route.continue();
      if (/generations|assist|uploads/.test(url.pathname) && url.search !== "?preview=1") f.errors.push("Unexpected write");
      return route.fulfill({ status: 403, json: { error: "No writes" } });
    });
    const prompt = page.locator('textarea[aria-label="Prompt"]:visible');
    const model = page.locator('button[aria-label^="Model: Z-Image Turbo"]:visible').first();
    const settings = page.locator('button[aria-label^="Settings:"]:visible').first();
    const bare = "An unsent scene in a mountain lodge";
    const first = "A red canoe by the shore & 9 rowing boats";
    const second = "A glass cup in late afternoon light";
    const edited = first + ", mist at dusk";
    const url = text => origin + "/image?" + new URLSearchParams({ prompt: text, model: "oss-z-image-turbo", aspect: "16:9" });
    const capture = async (scene, text) => {
      await page.waitForFunction(expected => Array.from(document.querySelectorAll('textarea[aria-label="Prompt"]')).find(el => el.offsetWidth)?.value === expected, text);
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(300);
      await page.screenshot({ path: out + "/" + width + "-" + scene + ".png", animations: "disabled" });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
      f.scenes.push(scene);
      return await prompt.inputValue() === text;
    };
    try {
      await page.goto(origin + "/image");
      await prompt.fill(bare);
      await page.waitForFunction(text => sessionStorage.getItem("fuobe:draft:/image") === text, bare);
      f.keptLocal = await capture("local", bare);
      await page.goto(url(first));
      await model.waitFor();
      await page.waitForFunction(() => Array.from(document.querySelectorAll('button[aria-label^="Settings:"]')).find(el => el.offsetWidth)?.getAttribute("aria-label")?.includes("16:9"));
      f.linked = await capture("link", first);
      f.model = await model.getAttribute("aria-label");
      f.aspect = await settings.getAttribute("aria-label");
      await prompt.fill(edited);
      await page.waitForFunction(text => sessionStorage.getItem("fuobe:draft:linked:/image")?.includes(text), edited);
      await page.reload();
      f.reload = await capture("restored", edited);
      await page.goto(url(second));
      f.changed = await capture("other", second);
      await page.goto(origin + "/image");
      f.back = await capture("local-again", bare);
      await proof.record(width, f);
    } catch (error) {
      await page.screenshot({ path: out + "/failure.png", animations: "disabled" }).catch(() => {});
      console.warn("Failed at", width, f);
      throw error;
    } finally { await page.close(); }
  }
  await proof.save();
} finally { await browser.close(); }
