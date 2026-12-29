// Uses an isolated owner server on loopback. Every write is intercepted.
// CHROMIUM_PATH=/path/to/chrome node scripts/check-home-draft.mjs PORT
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { evidence } from "./studio-route-evidence.mjs";

import { mkdir } from "node:fs/promises";

const out = "coverage/home-draft";
const proof = await evidence(out, (item, width) => {
  assert.equal(item.prompt, "Rain on a glass roof");
  assert.equal(item.video, "true");
  assert.equal(item.fresh, "");
  assert.equal(item.image, "Separate image");
  assert.equal(item.recovered, true);
  assert.deepEqual(item.errors, []);
  return [width + "-draft", width + "-fresh"];
});
const port = process.argv[2];
assert.ok(/^\d+$/.test(port) && +port > 0 && +port < 65536);
const origin = "http://127.0.0.1:" + port;
const me = await (await fetch(origin + "/api/auth/me", { redirect: "error" })).json();
assert.ok(me.owner && !me.passwordSet, "Use a disposable private installation");
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ["--disable-background-networking"] });
try {
  for (const [width, height] of [[390, 844], [1440, 900]]) {
    const page = await browser.newPage({ viewport: { width, height }, serviceWorkers: "block", hasTouch: width === 390, reducedMotion: "reduce" });
    const errors = [];
    let broken = true;
    page.on("pageerror", e => errors.push(e.message));
    page.setDefaultTimeout(25000);
    await page.route("**/*", route => {
      const request = route.request();
      const url = new URL(request.url());
      if (url.origin !== origin) return route.abort();
      if (!["GET", "HEAD"].includes(request.method())) {
        if (url.pathname.includes("generations")) errors.push("Unexpected generation");
        return route.fulfill({ status: 403, json: { error: "Writes disabled" } });
      }
      if (broken && url.pathname === "/api/status") return route.fulfill({ status: 503, json: { error: "Disconnected" } });
      return route.continue();
    });
    await page.goto(origin + "/", { waitUntil: "domcontentloaded" });
    const button = page.getByRole("button", { name: "Check connection again" });
    await button.waitFor();
    broken = false;
    await button.click();
    await button.waitFor({ state: "hidden" });
    const recovered = !await button.isVisible();
    const mode = name => page.locator("#start-creating").getByRole("radio", { name, exact: true });
    const text = page.locator("#start-creating [data-composer] textarea").first();
    const prompt = "Rain on a glass roof";
    await text.waitFor();
    await mode("Video").click();
    await text.fill(prompt);
    await page.waitForFunction(p => JSON.parse(sessionStorage.getItem("fuobe:kept:home"))?.prompt === p, prompt);
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.locator('#start-creating [role="radio"][aria-checked="true"]').filter({ hasText: "Video" }).waitFor();
    await text.waitFor();
    assert.equal(await text.inputValue(), prompt);
    const facts = { prompt: await text.inputValue(), video: await mode("Video").getAttribute("aria-checked"), recovered };
    await text.scrollIntoViewIfNeeded();
    await page.screenshot({ path: out + "/" + width + "-draft.png" });
    await page.evaluate(() => {
      sessionStorage.setItem("fuobe:draft:/image", "Separate image");
      sessionStorage.setItem("fuobe:draft:/", "Obsolete draft");
    });
    const create = page.locator('a[href="/?new=1"]:visible').first();
    if (width === 390) await page.getByRole("button", { name: "Create", exact: true }).click();
    await create.click();
    await mode("Image").waitFor();
    await page.waitForFunction(() => !location.search && !sessionStorage.getItem("fuobe:kept:home")
      && document.querySelector("#start-creating [data-composer] textarea")?.value === "");
    assert.equal(await mode("Image").getAttribute("aria-checked"), "true");
    assert.equal(await page.evaluate(() => sessionStorage.getItem("fuobe:draft:/image")), "Separate image");
    await page.reload({ waitUntil: "domcontentloaded" });
    await text.waitFor();
    assert.equal(await text.inputValue(), "");
    assert.deepEqual(errors, []);
    await text.scrollIntoViewIfNeeded();
    await page.screenshot({ path: out + "/" + width + "-fresh.png" });
    await proof.record(width, { ...facts, fresh: await text.inputValue(), image: await page.evaluate(() => sessionStorage.getItem("fuobe:draft:/image")), errors });
    await page.close();
    console.log(width, "connection recovery, draft reload, fresh creation and separate studio draft passed");
  }
} finally {
  await browser.close();
}
await proof.save();
