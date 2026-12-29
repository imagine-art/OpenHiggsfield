// CHROMIUM_PATH=/path/to/chrome node scripts/check-reading-pages.mjs PORT
// No credentials, setup changes, assets from outside this installation or provider traffic.
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { chromium } from "playwright-core";
import { evidence } from "./studio-route-evidence.mjs";

const out = "coverage/studio-reading";
const proof = await evidence(out, (item, width) => {
  assert.deepEqual(item.errors, []);
  for (const slug of ["privacy", "terms"]) {
    const { metrics, links, fragment } = item[slug];
    assert.deepEqual(metrics, width === 390 ? [32, 112, 326, 36, 30] : [424, 112, 880, 56, 48]);
    assert.ok(links.length >= 5 && new Set(links).size === links.length);
    assert.equal(fragment, "#" + links.at(-1));
  }
  return ["privacy-" + width, "terms-" + width];
});
const port = process.argv[2];
assert.ok(/^\d+$/.test(port) && +port > 0 && +port < 65536);
const origin = "http://127.0.0.1:" + port;
const me = await (await fetch(origin + "/api/auth/me", { redirect: "error" })).json();
assert.ok(me.owner && !me.passwordSet && !me.publicSignup);
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ["--disable-background-networking"] });
try {
  for (const [width, height] of [[1440, 900], [390, 844]]) {
    const phone = width === 390;
    const page = await browser.newPage({ viewport: { width, height }, hasTouch: phone, reducedMotion: "reduce", serviceWorkers: "block" });
    page.setDefaultTimeout(15000);
    const errors = [];
    const review = { errors };
    page.on("pageerror", e => errors.push(e.message));
    await page.route("**/*", route => {
      const req = route.request();
      if (new URL(req.url()).origin !== origin) return route.abort();
      if (["GET", "HEAD"].includes(req.method())) return route.continue();
      return route.fulfill({ status: 403, json: { error: "Writes disabled" } });
    });
    for (const slug of ["privacy", "terms"]) {
      const address = origin + "/" + slug;
      await page.goto(address, { waitUntil: "domcontentloaded" });
      const doc = page.locator("[data-legal-page]:visible");
      const heading = doc.locator("article h1");
      await heading.waitFor();
      if (!phone) await page.locator("[data-main-nav] [data-bar-item]:visible").first().waitFor();
      else await page.locator("[data-phone-nav-button]:visible").first().waitFor();
      await page.evaluate(() => document.fonts.ready);
      const metrics = await heading.evaluate(el => {
        const box = el.getBoundingClientRect();
        return [box.x, box.y, box.width, box.height, parseFloat(getComputedStyle(el).fontSize)].map(Math.round);
      });
      console.log(slug, width, metrics);
      await page.screenshot({ path: out + "/" + slug + "-" + width + ".png" });
      assert.deepEqual(metrics, phone ? [32, 112, 326, 36, 30] : [424, 112, 880, 56, 48]);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
      if (phone) await doc.locator("summary").click();
      const items = doc.locator("nav:visible a");
      const links = await items.evaluateAll(links => links.map(a => a.hash.slice(1)));
      assert.ok(links.length >= 3 && new Set(links).size === links.length);
      assert.deepEqual(links, await doc.locator("article section").evaluateAll(sections => sections.map(s => s.id)));
      const hash = "#" + links.at(-1);
      await items.last().click();
      await page.waitForURL(address + hash);
      for (const reload of [false, true]) {
        if (reload) await page.reload({ waitUntil: "domcontentloaded" });
        await page.waitForFunction(hash => {
          const box = document.querySelector(hash + " h2")?.getBoundingClientRect();
          return box && box.y >= 52 && box.bottom < innerHeight - 64;
        }, hash);
      }
      const other = slug === "privacy" ? "/terms" : "/privacy";
      await doc.locator('footer a[href="' + other + '"]').click();
      await page.waitForURL(origin + other);
      await page.goBack();
      await page.waitForURL(address + hash);
      await doc.locator(hash + " h2").waitFor();
      review[slug] = { metrics, links, fragment: new URL(page.url()).hash };
    }
    assert.deepEqual(errors, []);
    await proof.record(width, review);
    await page.close();
  }
} finally {
  await browser.close();
}
await proof.save();
