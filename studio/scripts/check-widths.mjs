// node scripts/check-widths.mjs [--run PORT]
// For --run, set CHROMIUM_PATH when using a system browser and start an isolated production owner copy.
// One page at a time. Reads only. No keys, jobs or remote requests.
import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { chromium } from "playwright-core";

const routes = [
  "/shorts", "/canvas", "/canvas-intro", "/community", "/community/projects",
  "/apps", "/apps/app-angles", "/library", "/upscale", "/upscale/video",
  "/reframe", "/moodboards", "/moodboard", "/content-factory", "/ads",
  "/marketing", "/marketing-studio", "/marketing/campaign", "/marketing/click-to-ad",
  "/commercial", "/ads-studio-intro", "/drama-ads-intro", "/marketing-studio-intro",
  "/url-to-video", "/arena", "/arena/image", "/arena/video", "/contests/arena-zero",
  "/soul-cinema", "/create", "/studios",
];
const sizes = [[375, 812], [320, 568], [390, 844], [667, 375], [768, 1024], [1024, 768], [1440, 900]];
const proof = "coverage/studio-widths/review.json";

// Runs in Chrome. Keep only dimensions and issue types, never user text or files.
function measure() {
  const issues = [];
  const headings = [];
  const content = document.querySelector("main, [role=main]");
  const root = document.documentElement;
  const selectors = "h1,h2,h3,button,a,[role=tab]";
  const controls = content?.querySelectorAll(selectors) ?? [];
  const titleCount = content?.querySelectorAll("h1").length ?? 0;
  let visible = 0;
  if (!content?.innerText.trim()) issues.push("Empty content");
  for (const el of controls) {
    const r = el.getBoundingClientRect();
    const style = getComputedStyle(el);
    if (!r.width || !r.height || style.visibility !== "visible" || style.opacity === "0" ||
        style.clipPath === "inset(50%)" || !el.innerText?.trim() && !el.getAttribute("aria-label")) continue;
    const rect = [r.x, r.y, r.width, r.height].map(Math.round);
    if (el.tagName === "H1") headings.push({ rect, client: el.clientWidth, scroll: el.scrollWidth });
    if (el.clientWidth < 8) continue;
    if (el.matches('button,a[href],[role=tab]')) visible++;
    const isTitle = el.tagName === "H1";
    const hidden = ["hidden", "clip"].includes(style.overflowX);
    if (hidden && (isTitle || style.textOverflow !== "ellipsis") && el.scrollWidth > el.clientWidth + (isTitle ? 1 : 6)) {
      issues.push(["clipped", el.tagName, rect, el.clientWidth, el.scrollWidth]);
    }
    if (r.top >= innerHeight || r.bottom <= 0 || r.left >= innerWidth || r.right <= 0) continue;
    if (r.right <= innerWidth + 2 && r.left >= -2) continue;
    // Partially visible neighboring slides and horizontal tabs are navigable by design.
    if (el.closest('[aria-roledescription="carousel"]')) continue;
    let scrollable = false;
    for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
      if (["scroll", "auto"].includes(getComputedStyle(p).overflowX) && p.scrollWidth > p.clientWidth + 1) {
        scrollable = true;
        break;
      }
    }
    if (!scrollable) issues.push(["edge", el.tagName, rect]);
  }
  return { width: innerWidth, height: innerHeight, scroll: root.scrollWidth, titleCount, visible, headings, issues };
}

async function record(port) {
  const origin = "http://127.0.0.1:" + port;
  const response = await fetch(origin + "/api/status", { redirect: "error" });
  assert.equal(response.status, 200);
  const status = await response.json();
  assert.ok(status.demoMode === "off" && !status.pool && !status.remote && !status.ownerGpu && !status.viewer,
    "Use a private local production owner copy with demo mode off.");
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH,
    args: ["--disable-background-networking", "--autoplay-policy=user-gesture-required"],
  });
  const rows = [];
  try {
    const page = await browser.newPage({ serviceWorkers: "block", hasTouch: true, reducedMotion: "reduce" });
    page.setDefaultTimeout(15000);
    let errors = 0;
    page.on("pageerror", () => { errors++; });
    await page.route("**/*", route => {
      const req = route.request();
      if (new URL(req.url()).origin !== origin || !["GET", "HEAD"].includes(req.method()) ||
          req.resourceType() === "media") return route.abort();
      return route.continue();
    });
    for (const path of routes) {
      errors = 0;
      await page.setViewportSize({ width: sizes[0][0], height: sizes[0][1] });
      const res = await page.goto(origin + path, { waitUntil: "load", timeout: 30000 });
      await page.locator("main h1, [role=main] h1").first().waitFor({ state: "attached" });
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(320);
      const views = [];
      for (const [width, height] of sizes) {
        await page.setViewportSize({ width, height });
        await page.waitForTimeout(150);
        const view = await page.evaluate(measure);
        views.push(view);
        if (view.issues.length) console.error(path, width, view.issues);
      }
      rows.push({ path, status: res.status(), finalPath: new URL(page.url()).pathname, errors, views });
    }
  } finally {
    await browser.close();
  }
  return rows;
}

function verify(rows) {
  assert.deepEqual(rows.map(row => row.path), routes, "Missing or duplicate routes");
  for (const { path, status, finalPath, errors, views } of rows) {
    assert.equal(finalPath, path, path + " redirected");
    assert.equal(status, 200, path);
    assert.equal(errors, 0, path + " reported a page error");
    assert.deepEqual(views.map(({ width, height }) => [width, height]), sizes, path);
    for (const { width, scroll, titleCount, visible, headings, issues } of views) {
      const label = path + " " + width + "px";
      assert.deepEqual(issues, [], label);
      assert.ok(scroll >= width && scroll <= width + 1, label + " horizontal overflow");
      assert.ok(titleCount > 0 && visible > 0, label + " missing title or controls");
      // Community has an accessible, visually hidden heading above its illustrated cards.
      if (!path.startsWith("/community")) assert.ok(headings.length > 0, label + " heading hidden");
      for (const { rect: [x, , w, h], client, scroll: text } of headings) {
        assert.ok(x >= -1 && x + w <= width + 1 && w > 8 && h > 8, label + " heading outside viewport");
        assert.ok(client > 0 && text <= client + 1, label + " heading truncated");
      }
    }
  }
}

const args = process.argv.slice(2);
if (args.length) {
  const [flag, port] = args;
  assert.ok(args.length === 2 && flag === "--run" && /^\d+$/.test(port) && +port > 0 && +port <= 65535,
    "Usage: node scripts/check-widths.mjs [--run PORT]");
  const rows = await record(port);
  verify(rows);
  await mkdir(dirname(proof), { recursive: true });
  await writeFile(proof, JSON.stringify(rows, null, 2) + "\n");
}
verify(JSON.parse(await readFile(proof, "utf8")));
console.log("Checked " + routes.length + " pages at " + sizes.length + " viewport sizes (" + routes.length * sizes.length + " layouts).");
