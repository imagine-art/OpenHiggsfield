// Production refuses this development-only route. Exercise the actual component in a local browser document,
// served to Playwright by interception only. Reuse the production styles, fonts and client-side frame renderer.
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { chromium } from "playwright-core";
import { coverComponent } from "./kinetic-cover-component.mjs";
import { disposableStudio } from "./disposable-studio.mjs";
import { evidence, widths } from "./studio-route-evidence.mjs";

const out = "coverage/studio-development";
const proof = await evidence(out, (facts, width) => {
  assert.equal(facts.production, 404);
  assert.ok(facts.hooksAbsent && facts.restored && facts.retry && facts.changed);
  assert.ok(facts.count > 5 && facts.template);
  assert.deepEqual(facts.size, [1080, 1440]);
  assert.deepEqual(facts.errors, []);
  return ["catalog", "empty", "recovery", "frame"].map(name => width + "-" + name);
});
const { origin } = await disposableStudio();
const code = await coverComponent();
const shell = await (await fetch(origin + "/privacy", { redirect: "error" })).text();
const styles = [...shell.matchAll(/<link rel="stylesheet" href="(\/_next\/static\/chunks\/[\w-]+\.css)"/g)].map(m => m[1]);
const fonts = shell.match(/<html lang="en" class="([\w -]+)"/)?.[1];
assert.ok(styles.length && fonts);
const html = '<!doctype html><html class="' + fonts + ' dark" lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
  styles.map(href => '<link rel="stylesheet" href="' + href + '">').join("") +
  '</head><body class="min-h-full"><div id="app"></div><script src="/__cover-client.js"></script></body></html>';
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ["--disable-background-networking"] });
try {
  for (const [width, height] of widths) {
    const page = await browser.newPage({ viewport: { width, height }, hasTouch: width === 390, reducedMotion: "reduce", serviceWorkers: "block" });
    page.setDefaultTimeout(9000);
    const facts = { errors: [] };
    const capture = async name => {
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(140);
      await page.screenshot({ path: out + "/" + width + "-" + name + ".png", animations: "disabled" });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width, name);
      console.log(width, name);
    };
    try {
      await page.route("**/*", route => {
        const req = route.request(), url = new URL(req.url());
        if (url.origin !== origin || !["HEAD", "GET"].includes(req.method())) return route.abort();
        if (url.pathname === "/__cover-preview") return route.fulfill({ contentType: "text/html", body: html });
        if (url.pathname === "/__cover-client.js") return route.fulfill({ contentType: "text/javascript; charset=utf-8", body: code });
        return route.continue();
      });
      const res = await page.goto(origin + "/dev/kinetic-covers");
      facts.production = res.status();
      facts.hooksAbsent = await page.evaluate(() => !window.__kinetic && !document.querySelector("[data-kinetic-ready]"));
      page.on("pageerror", err => facts.errors.push(err.message.slice(0, 120)));
      await page.goto(origin + "/__cover-preview");
      await page.locator("[data-kinetic-ready]").waitFor();
      const search = page.getByRole("searchbox");
      const options = page.getByRole("list", { name: "Templates" }).getByRole("button");
      facts.count = await options.count();
      await capture("catalog");
      await search.fill("no-kinetic-templates-match");
      await page.getByText("No matching templates.").waitFor();
      await capture("empty");
      await page.getByRole("button", { name: "Clear search" }).click();
      facts.template = await page.evaluate(() => window.__kinetic.showcases().find(item => !item.recipe.brand.logo && !item.recipe.media?.product)?.id);
      assert.ok(facts.template);
      await search.fill(facts.template);
      await options.first().click();
      await page.waitForFunction(id => new URLSearchParams(location.hash.slice(1)).get("cover") === id, facts.template);
      await page.reload();
      await page.locator("[data-kinetic-ready]").waitFor();
      facts.restored = await search.inputValue() === facts.template && await options.count() === 1;
      // Exercise one recoverable local failure before calling the original renderer.
      await page.evaluate(() => {
        const fn = window.__kinetic.frames;
        window.__kinetic.frames = async () => { window.__kinetic.frames = fn; throw new Error("Offline test"); };
      });
      const render = page.getByRole("button", { name: "Preview frame" });
      await render.click();
      const alert = page.getByRole("alert");
      await alert.waitFor();
      await capture("recovery");
      await page.getByRole("button", { name: "Try again" }).click();
      const frame = page.getByRole("img");
      await frame.waitFor();
      facts.size = await frame.evaluate(async el => { await el.decode(); return [el.naturalWidth, el.naturalHeight]; });
      facts.retry = !await alert.isVisible();
      await capture("frame");
      const slider = page.getByRole("slider", { name: "Time" });
      const before = await slider.inputValue();
      await slider.press("ArrowRight");
      facts.changed = await slider.inputValue() !== before && !await frame.isVisible();
      await proof.record(width, facts);
    } catch (error) {
      console.error(facts);
      await page.screenshot({ path: ".git/dev-cover-debug.png" }).catch(() => {});
      throw error;
    } finally { await page.close(); }
  }
} finally { await browser.close(); }
await proof.save();
