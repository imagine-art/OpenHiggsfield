// CHROMIUM_PATH=/path/to/chrome node scripts/check-settings-screens.mjs PORT
// Disposable local owner installation. No auth, provider, pairing or configuration writes.
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { chromium } from "playwright-core";
import { evidence, widths } from "./studio-route-evidence.mjs";

const out = "coverage/studio-settings";
const expected = {
  "settings-retry": "/settings", cloud: "/settings", colab: "/settings",
  models: "/settings/models", licences: "/settings/licences", workers: "/settings/workers",
  runs: "/settings/runs", missing: "/settings/runs/no-such-run", "connect-retry": "/connect",
  connect: "/connect", pair: "/connect",
};
const proof = await evidence(out, (item, width) => {
  assert.deepEqual(item.pages, expected);
  assert.deepEqual(item.errors, []);
  assert.ok(item.empty && item.hits > 0);
  assert.deepEqual(item.anchors, ["#cloud", "#colab"]);
  assert.equal(item.filter, "failed");
  assert.equal(item.returnLink, "/image");
  assert.equal(item.blank, true);
  assert.ok(item.missingReads >= 2);
  assert.ok(item.board.studios > 0 && item.board.ready >= 0 && item.board.ready <= item.board.studios);
  assert.equal(item.board.shown, item.board.ready);
  return Object.keys(expected).map(id => width + "-" + id);
});

const port = process.argv[2];
assert.ok(/^\d+$/.test(port) && +port > 0 && +port < 65536);
const origin = "http://127.0.0.1:" + port;
const read = async path => (await fetch(origin + path, { redirect: "error" })).json();
const me = await read("/api/auth/me");
const status = await read("/api/status");
assert.ok(me.owner && !me.passwordSet && !me.publicSignup && !status.remote && !status.pool && !status.ownerGpu);
const settings = await read("/api/settings");
assert.ok(!settings.settings.some(s => s.secret && s.isSet), "Use a disposable unconfigured installation");
const setting = name => settings.settings.find(s => s.name === name)?.value;
assert.equal(setting("comfyWhere"), "server");
assert.match(setting("comfyUrl"), /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/?$/, "Check only ComfyUI on this machine");
assert.ok(!setting("comfyIsolatedUrl") || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/?$/.test(setting("comfyIsolatedUrl")));
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ["--disable-background-networking"] });
try {
  for (const [width, height] of widths) {
    const page = await browser.newPage({ viewport: { width, height }, hasTouch: width === 390, reducedMotion: "reduce", serviceWorkers: "block" });
    page.setDefaultTimeout(15000);
    const errors = [];
    const pages = {};
    const anchors = [];
    let fail = "/api/settings";
    let missingReads = 0;
    page.on("pageerror", e => errors.push(e.message));
    await page.route("**/*", route => {
      const req = route.request();
      const url = new URL(req.url());
      if (url.origin !== origin) return route.abort();
      // The preflight endpoint probes the local ComfyUI inventory. It never starts work or installs files.
      if (req.method() === "POST" && url.pathname === "/api/gpu/check") return route.continue();
      if (!["GET", "HEAD"].includes(req.method())) {
        if (/generations|settings|workers|auth|pair|providers/.test(url.pathname)) errors.push("Unexpected write " + url.pathname);
        return route.fulfill({ status: 403, json: { error: "Writes disabled" } });
      }
      if (url.pathname === fail) return route.fulfill({ status: 503, json: { error: "Unavailable" } });
      if (url.pathname === "/api/admin/generations/no-such-run") missingReads++;
      return route.continue();
    });
    const visit = path => page.goto(origin + path, { waitUntil: "domcontentloaded" });
    const reload = () => page.reload({ waitUntil: "domcontentloaded" });
    const capture = async id => {
      pages[id] = new URL(page.url()).pathname;
      assert.equal(pages[id], expected[id]);
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(150);
      await page.screenshot({ path: out + "/" + width + "-" + id + ".png", animations: "disabled" });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width, id);
      console.log(width, id);
    };
    const main = page.locator("main");
    const retry = main.getByRole("button", { name: "Try again", exact: true }).first();
    await visit("/settings#cloud");
    await retry.waitFor();
    assert.equal(await main.locator("#cloud").count(), 0);
    await capture("settings-retry");
    fail = null;
    await retry.click();
    for (const slug of ["cloud", "colab"]) {
      if (slug === "colab") await visit("/settings#colab");
      const trigger = main.locator("#" + slug + ' h2 button[aria-expanded="true"]');
      await trigger.waitFor();
      await trigger.click();
      await main.locator("#" + slug + ' h2 button[aria-expanded="false"]').waitFor();
      await reload();
      await trigger.waitFor();
      anchors.push(new URL(page.url()).hash);
      await trigger.scrollIntoViewIfNeeded();
      await capture(slug);
    }
    await visit("/settings/models");
    const search = page.getByRole("searchbox", { name: "Search names or licences" });
    await search.fill("missing name 82cbad");
    const none = page.getByText("Nothing matches. Try another word or filter.");
    await none.waitFor();
    const empty = await none.isVisible();
    await search.fill("Z-Image");
    await none.waitFor({ state: "hidden" });
    const results = main.locator('section[aria-labelledby="everything"] li').filter({ hasText: /Z-Image/i });
    await results.first().waitFor();
    const hits = await results.count();
    await search.scrollIntoViewIfNeeded();
    await capture("models");
    await visit("/settings/licences");
    await main.getByRole("heading", { name: "Thanks & licences", exact: true }).waitFor();
    await capture("licences");
    await main.locator('a[href="/settings#about"]').first().click();
    await page.waitForURL(origin + "/settings#about");
    await main.locator('#about h2 button[aria-expanded="true"]').waitFor();
    await visit("/settings/workers");
    const worker = page.getByLabel("Worker name", { exact: true });
    const add = main.getByRole("button", { name: "Add a worker" });
    await worker.waitFor();
    assert.ok(await add.isDisabled());
    await worker.fill("Daylight");
    assert.ok(await add.isEnabled());
    await worker.clear();
    assert.ok(await add.isDisabled());
    await capture("workers");
    await visit("/settings/runs");
    const select = page.getByRole("combobox", { name: "Status" });
    await select.click();
    await page.getByRole("option", { name: "Failed", exact: true }).click();
    await page.waitForURL(/status=failed/);
    await reload();
    await main.getByText("No runs match these filters.").waitFor();
    const filter = new URL(page.url()).searchParams.get("status");
    assert.equal(await select.innerText(), "Failed");
    await capture("runs");
    await visit("/settings/runs/no-such-run");
    await retry.waitFor();
    const readAgain = page.waitForResponse(res => new URL(res.url()).pathname === "/api/admin/generations/no-such-run");
    await retry.click();
    assert.equal((await readAgain).status(), 404);
    await retry.waitFor();
    await capture("missing");
    await main.locator('a[href="/settings/runs"]').first().click();
    await page.waitForURL(origin + "/settings/runs");
    fail = "/api/gpu/readiness";
    await visit("/connect?next=%2Fimage");
    await retry.waitFor();
    await capture("connect-retry");
    fail = null;
    await retry.click();
    await retry.waitFor({ state: "hidden" });
    await main.locator('a[href="/settings#comfyui"]').first().waitFor();
    const report = main.locator('section[aria-labelledby="board-title"]');
    const all = report.getByRole("button", { name: /^All \d+$/ });
    const ready = report.getByRole("button", { name: /^Ready \d+$/ });
    await all.waitFor();
    await report.locator("button:enabled").filter({ hasText: "Check again" }).first().waitFor();
    const board = { studios: Number((await all.innerText()).split(" ").at(-1)), ready: Number((await ready.innerText()).split(" ").at(-1)) };
    await ready.click();
    assert.equal(await ready.getAttribute("aria-pressed"), "true");
    board.shown = await report.locator("ul.divide-y > li").count();
    await all.click();
    await page.evaluate(() => scrollTo(0, 0));
    await capture("connect");
    await visit("/connect?pair=1&next=%2Fimage");
    const code = main.getByLabel("The code ComfyUI shows");
    await code.waitFor();
    await reload();
    await code.waitFor();
    const blank = await code.inputValue() === "";
    const exit = main.getByRole("link", { name: "Not now" });
    const returnLink = await exit.getAttribute("href");
    await capture("pair");
    await exit.click();
    await page.waitForURL(origin + "/image");
    await proof.record(width, { pages, anchors, errors, empty, hits, filter, missingReads, blank, returnLink, board });
    await page.close();
  }
} finally {
  await browser.close();
}
await proof.save();
