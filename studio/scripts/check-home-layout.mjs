// Loopback production build with disposable data. No provider writes or external requests.
// CHROMIUM_PATH=/path/to/chrome node scripts/check-home-layout.mjs PORT
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { chromium } from "playwright-core";
import { evidence } from "./studio-route-evidence.mjs";

const out = "coverage/home-layout";
const proof = await evidence(out, (item, width) => {
  const phone = width === 390;
  const expected = {
    header: [0, 0, width, 52],
    feature: phone ? [16, 76, 312, 208] : [20, 76, 512, 320],
    "next feature": phone ? [348, 76, 312, 208] : [552, 76, 512, 320],
    setup: phone ? [16, 312, 358, 216] : [20, 424, 1400, 104],
    creation: phone ? [16, 576, 358, 212] : [20, 576, 640, 264],
    tool: phone ? [16, 804, 171, 124] : [676, 576, 237, 124],
  };
  for (const [name, box] of Object.entries(expected)) {
    assert.ok(box.every((v, i) => Math.abs(item.observed[name][i] - v) <= 1), name);
  }
  assert.deepEqual(item.targets, [
    ["/image", "/cinema", "/video", "/audio", "/effects", "/editor"],
    ["/image", "/video", "/cinema", "/layers", "/canvas", "/audio"],
  ]);
  assert.equal(item.back, "/");
  assert.deepEqual(item.errors, []);
  return [String(width)];
});
const port = process.argv[2];
assert.ok(/^\d+$/.test(port) && +port > 0 && +port < 65536);
const origin = "http://127.0.0.1:" + port;
const status = await (await fetch(origin + "/api/status", { redirect: "error" })).json();
assert.ok(!status.viewer && !status.remote && !status.pool && !status.ownerGpu, "Use a disposable owner installation");
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ["--disable-background-networking"] });
try {
  for (const [width, height] of [[1440, 900], [390, 844]]) {
    const phone = width === 390;
    const page = await browser.newPage({ viewport: { width, height }, hasTouch: phone, reducedMotion: "reduce", serviceWorkers: "block" });
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    await page.route("**/*", route => {
      const request = route.request();
      const url = new URL(request.url());
      if (url.origin !== origin) return route.abort();
      if (request.method() === "GET" || request.method() === "HEAD") return route.continue();
      if (url.pathname.includes("generations")) errors.push("Unexpected generation");
      return route.fulfill({ status: 403, json: { error: "Writes disabled" } });
    });
    page.setDefaultTimeout(15000);
    await page.goto(origin + "/", { waitUntil: "domcontentloaded" });
    const cards = page.locator("[data-feature-strip]:visible > a");
    const tools = page.locator('[aria-label="Quick tools"] > a');
    await cards.first().waitFor();
    await page.locator("#start-creating [data-composer] textarea").first().waitFor({ state: "attached" });
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(400);
    const observed = {};
    async function measure(name, target, expected) {
      const box = await target.boundingBox();
      assert.ok(box, name);
      const dimensions = [box.x, box.y, box.width, box.height].map(Math.round);
      observed[name] = dimensions;
      assert.ok(expected.every((v, i) => Math.abs(dimensions[i] - v) <= 1), name + " " + dimensions + " expected " + expected);
    }
    await page.screenshot({ path: out + "/" + width + ".png" });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
    if (phone) {
      await measure("header", page.locator("[data-studio-start] > div:first-child"), [0, 0, 390, 52]);
    } else {
      await measure("header", page.locator("[data-top-bar]"), [0, 0, 1440, 52]);
      assert.ok(await page.locator("[data-main-nav]").evaluate(el => el.scrollWidth <= el.clientWidth + 1), "Desktop nav clipped");
    }
    await measure("feature", cards.first(), phone ? [16, 76, 312, 208] : [20, 76, 512, 320]);
    await measure("next feature", cards.nth(1), phone ? [348, 76, 312, 208] : [552, 76, 512, 320]);
    await measure("setup", page.locator("[data-studio-setup]"), phone ? [16, 312, 358, 216] : [20, 424, 1400, 104]);
    await measure("creation", page.locator("[data-studio-tools] > section").first(), phone ? [16, 576, 358, 212] : [20, 576, 640, 264]);
    await measure("tool", tools.first(), phone ? [16, 804, 171, 124] : [676, 576, 237, 124]);
    await writeFile(out + "/" + width + ".json", JSON.stringify(observed, null, 2) + "\n");
    const links = [];
    for (const list of [cards, tools]) {
      assert.equal(await list.count(), 6);
      const targets = await list.evaluateAll(els => els.map(el => el.getAttribute("href")));
      links.push(targets);
      assert.equal(new Set(targets).size, 6);
      assert.ok(targets.every(href => /^\/[a-z-]+$/.test(href)));
    }
    await page.getByRole("button", { name: "Next featured studios" }).click();
    await page.waitForFunction(() => document.querySelector("[data-feature-strip]").scrollLeft > 300);
    await page.getByRole("button", { name: "Previous featured studios" }).click();
    await page.waitForFunction(() => document.querySelector("[data-feature-strip]").scrollLeft < 1);
    await page.locator('[data-studio-tools] a[href="#start-creating"]').click();
    await page.waitForFunction(() => {
      const box = document.querySelector("#start-creating textarea")?.getBoundingClientRect();
      return box && box.top > 0 && box.bottom < innerHeight - 64;
    });
    await page.locator("[data-studio-tools] a[href='/layers']").click();
    await page.waitForURL(origin + "/layers");
    await page.locator("main h1:visible").first().waitFor();
    await page.goBack();
    await page.waitForURL(url => url.pathname === "/");
    await cards.first().waitFor();
    assert.deepEqual(errors, []);
    await proof.record(width, { observed, targets: links, back: new URL(page.url()).pathname, errors });
    console.log(width, observed);
    await page.close();
  }
} finally {
  await browser.close();
}
await proof.save();
