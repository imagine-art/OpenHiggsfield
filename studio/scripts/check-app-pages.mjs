// Use only against an isolated owner copy in illustrated mode. Adds one locally drawn PNG per viewport to Library.
// No generation requests or network services. node scripts/check-app-pages.mjs --run PORT
import assert from "node:assert/strict";
import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "playwright-core";
import sharp from "sharp";
import { APP_DESTINATIONS } from "../src/lib/app-destinations.ts";

const [mode, port, ...extra] = process.argv.slice(2);
const output = (name) => join(process.env.APPS_EVIDENCE || "coverage/apps-pages", name);
const origin = "http://127.0.0.1:" + port;
const widths = [1440, 390];
const galleryViews = ["apps", "search", "no-match", "favorites", "category", "picker", "handoff", "missing"];

async function verify() {
  const result = JSON.parse(await readFile(output("views.json"), "utf8"));
  for (const width of widths) {
    const row = result[width];
    assert.equal(row.errors, 0);
    assert.equal(row.uploads, 1);
    assert.equal(row.jobs, 0);
    assert.equal(row.favoriteRestored, true);
    assert.equal(row.filterRestored, true);
    assert.equal(row.handoff, true);
    assert.equal(row.destinations.length, 15);
    assert.deepEqual(row.destinations, APP_DESTINATIONS.map((item) => item.id));
    assert.equal(row.search.width, width === 1440 ? 240 : 358);
    assert.equal(row.search.height, 44);
    assert.equal(row.heading.size, width === 1440 ? 48 : 40);
    assert.ok(Math.abs(row.heading.y - (width === 1440 ? 160 : 76)) < 6);
    assert.ok(Math.abs(row.search.y - (width === 1440 ? 276 : 240)) < 6);
    assert.ok(Math.abs(row.first.y - (width === 1440 ? 396 : 420)) < 8);
    for (const name of [...galleryViews, ...APP_DESTINATIONS.flatMap((item) => [item.slug, item.id])]) {
      assert.ok((await stat(output(width + "-" + name + ".png"))).size > 1000);
    }
  }
  console.log(JSON.stringify(result));
}

async function exercise(browser, width) {
  const phone = width === 390;
  const page = await browser.newPage({ viewport: { width, height: phone ? 844 : 960 }, serviceWorkers: "block" });
  const errors = [];
  let uploads = 0;
  let jobs = 0;
  page.setDefaultTimeout(18000);
  page.on("pageerror", error => errors.push(error.message));
  await page.context().route("**/*", route => {
    const req = route.request();
    const url = new URL(req.url());
    if (url.origin !== origin) return route.abort();
    if (req.method() !== "GET" && req.method() !== "HEAD" && url.pathname.startsWith("/api/")) {
      if (url.pathname === "/api/uploads" && req.method() === "POST" && !uploads) {
        uploads++;
        return route.continue();
      }
      if (/^\/api\/(generations|providers|jobs|canvases|shares|community)/.test(url.pathname)) {
        jobs++;
        errors.push("Unexpected request at " + url.pathname);
      }
      return route.abort();
    }
    return route.continue();
  });
  const button = name => page.getByRole("button", { name, exact: true });
  const editor = page.getByRole("link", { name: "Open editor", exact: true });
  const searchField = page.getByRole("searchbox", { name: "Search apps" });
  const visit = async segment => {
    const response = await page.goto(origin + "/apps" + segment, { waitUntil: "domcontentloaded", timeout: 60000 });
    assert.equal(response.status(), 200);
  };
  const measure = locator => locator.evaluate(el => {
    const { x, y, width, height } = el.getBoundingClientRect();
    return { x: Math.round(x), y: Math.round(y), width: Math.round(width), height: Math.round(height), size: Math.round(parseFloat(getComputedStyle(el).fontSize)) };
  });
  const shot = async name => {
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(480);
    if (APP_DESTINATIONS.some((item) => item.slug === name)) {
      const title = page.locator("[data-app-intro='" + name + "']:visible h1");
      await title.waitFor();
      const position = await measure(title);
      assert.ok(position.y > 0 && position.y < (phone ? 760 : 860), "Missing app title on screen " + name + " at " + position.y);
      assert.ok(await title.evaluate(el => el.checkVisibility({ checkOpacity: true })), "App is transparent " + name);
    }
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "Overflow at " + name);
    const pic = await page.screenshot({ path: output(width + "-" + name + ".png") });
    if (APP_DESTINATIONS.some((item) => item.slug === name)) {
      const { channels } = await sharp(pic).extract({ left: 20, top: 180, width: width - 40, height: 500 }).stats();
      assert.ok(channels.some((channel) => channel.stdev > 22), "No artwork on " + name);
    }
  };
  try {
    await visit("");
    await searchField.waitFor();
    await page.getByText(/Browse illustrated tools/).waitFor();
    await page.waitForTimeout(400);
    await shot("apps");
    const heading = await measure(page.getByRole("heading", { level: 1 }).first());
    const search = await measure(searchField);
    const first = await measure(page.getByRole("heading", { name: "Start with a picture" }));
    if (phone) {
      await button("Next in Start with a picture").click();
      await page.waitForFunction(() => document.querySelector("section[aria-label='Start with a picture'] a")?.parentElement.scrollLeft > 20);
      await button("Previous in Start with a picture").click();
    }
    await searchField.fill("absentapp838139");
    await page.getByText(/No matches for/).waitFor();
    await shot("no-match");
    await searchField.fill("Meme Generator");
    await button("Add Meme Generator to favourites").click();
    await shot("search");
    await button("Clear search").click();
    await button("Favourites").click();
    await page.waitForURL(url => url.searchParams.get("category") === "Favourites" && !url.searchParams.get("q"));
    await page.reload();
    await button("Remove Meme Generator from favourites").waitFor({ state: "attached" });
    const favoriteRestored = await button("Favourites").getAttribute("aria-pressed") === "true";
    await shot("favorites");
    await button("Remove Meme Generator from favourites").click();
    const category = page.getByRole("group", { name: "Categories" }).getByRole("button", { name: "Camera", exact: true });
    await category.click();
    await page.waitForURL(url => url.searchParams.get("category") === "Camera");
    await page.reload();
    await page.locator("[data-cat='Camera'][aria-pressed='true']").waitFor();
    const filterRestored = await category.getAttribute("aria-pressed") === "true";
    await shot("category");
    await visit("");
    const destinations = [];
    let handoff = false;
    for (const item of APP_DESTINATIONS) {
      const short = page.locator("main:visible a[href='/apps/" + item.slug + "']").first();
      await short.click();
      await page.locator("[data-app-intro='" + item.slug + "']:visible").waitFor();
      await editor.waitFor();
      assert.equal(await editor.getAttribute("href"), "/apps/" + item.id);
      await shot(item.slug);
      if (item.slug === "meme-generator") {
        const art = await page.locator("[data-app-intro] svg[viewBox='0 0 400 480']").first().evaluate(el => el.outerHTML.replace("<svg ", '<svg xmlns="http://www.w3.org/2000/svg" '));
        const buffer = await sharp(Buffer.from(art)).resize(400, 480).png().toBuffer();
        await page.locator("[data-app-intro]:visible input[type='file']").first().setInputFiles({ name: "sky.png", mimeType: "image/png", buffer });
        await page.getByText("File ready").waitFor();
        await page.getByLabel("Caption", { exact: true }).fill("A slower kind of morning");
        const href = new URL(await editor.getAttribute("href"), origin);
        assert.ok(href.searchParams.get("image")?.startsWith("/api/files/uploads/"));
        assert.equal(href.searchParams.get("prompt"), "A slower kind of morning");
        await shot("picker");
      }
      await editor.click();
      await page.waitForURL(url => url.pathname === "/apps/" + item.id);
      await page.locator("[data-app-intro]:visible").waitFor({ state: "hidden" });
      await page.waitForFunction(() => !!document.querySelector("main h1, main [data-slot-key], main textarea"));
      await page.waitForTimeout(300);
      if (item.slug === "meme-generator") {
        await page.waitForFunction(() => document.querySelector("img[src*='/api/files/uploads/']")?.naturalWidth > 0 &&
          Array.from(document.querySelectorAll("textarea,[contenteditable=true]")).some(el => (el.value ?? el.innerText).includes("A slower kind of morning")));
        handoff = true;
        await shot("handoff");
      }
      assert.ok(!(await page.getByText(/This page isn’t here|Something went wrong/).count()), "Unavailable editor " + item.id);
      await shot(item.id);
      destinations.push(item.id);
      await visit("");
      await searchField.waitFor();
    }
    const unavailable = await page.goto(origin + "/apps/unavailable-local-app");
    assert.equal(unavailable.status(), 404);
    await page.getByText(/This (?:app|page) isn’t here/).waitFor();
    await shot("missing");
    assert.deepEqual(errors, []);
    return { heading, search, first, destinations, errors: errors.length, handoff, uploads, jobs, favoriteRestored, filterRestored };
  } catch (error) {
    await page.screenshot({ path: output(width + "-failure.png") }).catch(() => {});
    console.error(errors, page.url().split("?")[0], (await page.locator("body").innerText().catch(() => "")).slice(0, 500));
    throw error;
  } finally {
    await page.close();
  }
}

if (mode) {
  assert.ok(mode === "--run" && /^\d+$/.test(port) && Number(port) > 0 && Number(port) < 65536 && !extra.length);
  const status = await (await fetch(origin + "/api/status", { redirect: "error" })).json();
  assert.ok(!status.pool && !status.remote && !status.ownerGpu && !status.viewer, "Use an isolated local owner installation.");
  await mkdir(output(""), { recursive: true });
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ["--disable-background-networking"] });
  try {
    const result = {};
    for (const width of widths) result[width] = await exercise(browser, width);
    await writeFile(output("views.json"), JSON.stringify(result, null, 2) + "\n");
  } finally {
    await browser.close();
  }
}
await verify();
