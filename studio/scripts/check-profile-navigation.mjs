// CHROMIUM_PATH=/path/to/chrome node scripts/check-profile-navigation.mjs --disposable PORT
// Creates one empty Canvas board through the local API, removes only that board and never starts a job.
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { chromium } from "playwright-core";
import { evidence } from "./studio-route-evidence.mjs";

const out = "coverage/profile-navigation";
const proof = await evidence(out, (item, width, height) => {
  assert.deepEqual(item.paths, { studios: "/studios", profile: "/profile", library: "/library", find: "/library", creation: "/" });
  assert.equal(item.query, "Lake shadows");
  assert.equal(item.matches, 2);
  assert.ok(item.composer.top > 0 && item.composer.bottom < height - 64);
  assert.deepEqual(item.errors, []);
  return Object.keys(item.paths).map(name => width + "-" + name);
});
const [flag, port] = process.argv.slice(2);
assert.ok(flag === "--disposable" && /^\d+$/.test(port) && +port > 0 && +port < 65536);
const origin = "http://127.0.0.1:" + port;
const local = (url, init = {}) => fetch(origin + url, { ...init, redirect: "error" });
const me = await (await local("/api/auth/me")).json();
const status = await (await local("/api/status")).json();
assert.ok(me.owner && !me.passwordSet && !me.publicSignup && !status.pool && !status.ownerGpu && !status.remote, "Use a private local owner installation");
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ["--disable-background-networking"] });
let board;
try {
  const name = "Glass roof " + randomUUID().slice(0, 8);
  const created = await local("/api/canvases", {
    method: "POST", headers: { "content-type": "application/json", origin }, body: JSON.stringify({ name, engine: "open" }),
  });
  assert.equal(created.status, 201);
  const item = await created.json();
  assert.ok(/^[a-zA-Z0-9_-]+$/.test(item.id) && item.name === name);
  board = item.id;
  const href = "/canvas/" + board;
  for (const [width, height] of [[390, 844], [1440, 900]]) {
    const phone = width === 390;
    const page = await browser.newPage({ viewport: { width, height }, serviceWorkers: "block", hasTouch: phone, reducedMotion: "reduce" });
    const errors = [];
    const paths = {};
    let matches = 0;
    page.setDefaultTimeout(20000);
    page.on("pageerror", e => errors.push(e.message));
    await page.route("**/*", route => {
      const request = route.request();
      const url = new URL(request.url());
      if (url.origin !== origin) return route.abort();
      if (request.method() === "GET" || request.method() === "HEAD") return route.continue();
      if (url.pathname.includes("generations") || url.pathname.includes("/run")) errors.push("Unexpected job");
      return route.fulfill({ status: 403, json: { error: "Writes disabled" } });
    });
    const capture = async id => {
      paths[id] = new URL(page.url()).pathname;
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(250);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width, id);
      await page.screenshot({ path: out + "/" + width + "-" + id + ".png" });
    };
    await page.goto(origin + "/studios", { waitUntil: "domcontentloaded" });
    await page.getByRole("heading", { level: 1 }).first().waitFor();
    const menu = phone ? page.getByRole("button", { name: /^You\b/ }) : page.getByRole("button", { name: /^Account and settings/ });
    await menu.waitFor();
    await capture("studios");
    await menu.click();
    await page.locator('a[href="/profile"]:visible').first().click();
    await page.waitForURL(origin + "/profile");
    await page.locator('main a[href="' + href + '"]').waitFor();
    await capture("profile");
    const search = page.getByRole("searchbox", { name: "Search projects" });
    await search.fill("zzzz missing project");
    await page.getByText("No projects match this search.").waitFor();
    await search.fill(name);
    const project = page.locator('main a[href="' + href + '"]');
    await project.click();
    await page.waitForURL(origin + href);
    if (new URL(page.url()).pathname === href) matches++;
    await page.goBack();
    await page.waitForURL(origin + "/profile");
    await project.waitFor();
    await page.locator('main a[href="/library"]').first().click();
    await page.waitForURL(origin + "/library");
    const prompts = page.getByPlaceholder("Search prompts");
    await prompts.fill("Lake shadows");
    await page.waitForFunction(() => new URLSearchParams(location.search).get("q") === "Lake shadows");
    await page.reload({ waitUntil: "domcontentloaded" });
    await prompts.waitFor();
    assert.equal(await prompts.inputValue(), "Lake shadows");
    const query = await prompts.inputValue();
    await capture("library");
    if (phone) await page.locator("[data-phone-nav-button]:visible").first().click();
    else await page.locator("[data-bar-search-room] button:visible").first().click();
    const palette = page.locator("[cmdk-input]:visible");
    await palette.fill(name);
    const match = page.locator("[cmdk-item]").filter({ hasText: name }).first();
    await match.waitFor();
    await capture("find");
    await match.click();
    await page.waitForURL(origin + href);
    if (new URL(page.url()).pathname === href) matches++;
    await page.goto(origin + "/profile", { waitUntil: "domcontentloaded" });
    await page.locator('main a[href="/?new=1"]').click();
    await page.waitForFunction(() => !location.search && location.pathname === "/" && !!document.querySelector("#start-creating textarea"));
    await page.waitForFunction(() => {
      const box = document.querySelector("#start-creating textarea")?.getBoundingClientRect();
      return box && box.top > 0 && box.bottom < innerHeight - 64;
    });
    await capture("creation");
    const composer = await page.locator("#start-creating textarea").first().evaluate(el => {
      const { top, bottom } = el.getBoundingClientRect();
      return { top, bottom };
    });
    await proof.record(width, { paths, query, composer, matches, errors });
    assert.deepEqual(errors, []);
    await page.close();
    console.log(width, "project search, profile, back, library query, creation and screen bounds passed");
  }
} finally {
  await browser.close();
  if (board) assert.ok((await local("/api/canvases/" + board, { method: "DELETE", headers: { origin } })).ok);
}
await proof.save();
