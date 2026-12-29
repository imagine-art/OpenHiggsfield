// Replay against an isolated local studio. Adds one original drawing per viewport, without sending a generation.
import assert from "node:assert/strict";
import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "playwright-core";
import sharp from "sharp";

const [mode, port, ...extra] = process.argv.slice(2);
const origin = "http://127.0.0.1:" + port;
const file = (path) => join(process.env.MARKETING_EVIDENCE || "coverage/marketing-gallery", path);
const screens = ["gallery", "image", "favorites", "empty", "brief", "editor", "history", "campaign"];
const widths = [1440, 390];

async function exercise(browser, width) {
  const page = await browser.newPage({ viewport: { width, height: width === 390 ? 844 : 960 }, serviceWorkers: "block" });
  const errors = [];
  page.setDefaultTimeout(28000);
  page.on("pageerror", (e) => errors.push(e.message));
  // A shared dev reviewer can edit another screen mid-replay. Keep the initial handshake and ignore hot refreshes only.
  if (process.env.FUOBE_DEV_REVIEW === "1") await page.routeWebSocket("**/_next/hmr?*", (socket) => {
    const server = socket.connectToServer();
    server.onMessage((message) => {
      let kind;
      if (typeof message === "string") try { kind = JSON.parse(message).type; } catch {}
      if (!["building", "built", "turbopack-message", "reloadPage"].includes(kind)) socket.send(message);
    });
  });
  let uploads = 0;
  await page.context().route("**/*", (route) => {
    const req = route.request();
    const url = new URL(req.url());
    if (url.origin !== origin) return route.abort();
    if (!["GET", "HEAD"].includes(req.method()) && url.pathname.startsWith("/api/")) {
      // A synchronous local plan and price lookup. No run is created.
      if (url.pathname === "/api/marketing/estimate" && req.method() === "POST") return route.continue();
      if (!uploads && url.pathname === "/api/uploads" && req.method() === "POST" && req.headers()["content-type"] === "image/png") {
        uploads++;
        return route.continue();
      }
      if (/^\/api\/(marketing|ads|jobs|generations|providers|brands|products|community|shares)/.test(url.pathname)) errors.push("Unexpected write " + url.pathname);
      return route.abort();
    }
    return route.continue();
  });
  const shot = async (name) => {
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(550);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "Overflow on " + name);
    await page.screenshot({ path: file(width + "-" + name + ".png") });
  };
  const start = async () => {
    const response = await page.goto(origin + "/marketing-studio", { waitUntil: "domcontentloaded", timeout: 60000 });
    assert.equal(response.status(), 200);
    await page.locator("[data-marketing-brief]").waitFor();
  };
  const button = (name) => page.getByRole("button", { name, exact: true });
  const link = (name) => page.getByRole("link", { name, exact: true });
  const pos = (selector) => page.locator(selector).first().evaluate((el) => {
    const { x, y, width, height } = el.getBoundingClientRect();
    return [x, y, width, height].map(Math.round);
  });
  try {
    await start();
    await shot("gallery");
    const title = await pos("[data-showcase] h1");
    const tabs = await pos("[aria-label='Template view']");
    const browse = await pos("#marketing-layouts");
    await button("Image").click();
    const tile = page.locator("[data-offer='ps-sunlit-plinth']");
    await tile.waitFor();
    await shot("image");
    await tile.locator("[data-fav]").click();
    await start();
    await button("Favourites").click();
    await tile.waitFor();
    assert.equal(await page.locator("[data-offer]").count(), 1);
    await shot("favorites");
    await page.getByRole("searchbox", { name: "Search templates" }).fill("nomatch9017348");
    await button("Show all templates").waitFor();
    await shot("empty");
    await button("Show all templates").click();
    await page.getByLabel("Template format").selectOption("image");
    await tile.waitFor();
    await tile.locator("[data-fav][aria-pressed=true]").click();
    const illustration = '<svg xmlns="http://www.w3.org/2000/svg" width="360" height="420"><path fill="#ff7a58" d="M0 0h360v420H0z"/><rect x="90" y="94" rx="25" width="180" height="260" fill="#144a50"/><rect x="130" y="50" width="100" height="55" rx="8" fill="#fffac7"/><circle cx="180" cy="205" r="50" fill="#fbbd5c"/></svg>';
    const buffer = await sharp(Buffer.from(illustration)).png().toBuffer();
    await page.locator("[data-slot-key='marketing-intro'] input[type=file]").setInputFiles({ name: "studio-bottle.png", mimeType: "image/png", buffer });
    const prompt = "A light pool on a red table";
    await page.getByLabel("Creative brief").fill(prompt);
    await page.locator("[data-slot-key='marketing-intro'] img[src^='/api/files/uploads/']").waitFor();
    await shot("brief");
    await button("Open editor").click();
    await page.waitForURL((url) => url.pathname === "/marketing" && url.searchParams.get("template") === "ps-sunlit-plinth" && url.searchParams.has("brief"));
    assert.ok(!decodeURIComponent(page.url()).includes("/api/"));
    assert.ok(!page.url().includes("light"));
    await page.waitForFunction((text) => Array.from(document.querySelectorAll("textarea")).some((el) => el.value === text) &&
      document.querySelector("[data-slot-key=product] img[src^='/api/files/uploads/']")?.naturalWidth > 0, prompt);
    await shot("editor");
    await link("Open template gallery").click();
    await link("My results").click();
    await page.getByRole("tab", { name: "My generations", selected: true }).waitFor();
    await shot("history");
    await link("Build a campaign").click();
    await page.locator("[data-campaign]").waitFor();
    await shot("campaign");
    assert.equal(uploads, 1);
    assert.deepEqual(errors, []);
    return { title, tabs, browse, uploads, restored: true, handoff: true };
  } catch (error) {
    await page.screenshot({ path: file(width + "-failure.png") }).catch(() => {});
    console.error(errors, page.url().split("?")[0], (await page.locator("body").innerText().catch(() => "")).slice(0, 450));
    throw error;
  } finally {
    await page.close();
  }
}

if (mode) {
  assert.ok(mode === "--run" && /^\d+$/.test(port) && Number(port) > 0 && Number(port) < 65536 && !extra.length);
  const status = await (await fetch(origin + "/api/status", { redirect: "error" })).json();
  assert.ok(!status.pool && !status.remote && !status.ownerGpu && !status.viewer, "Use an isolated owner installation.");
  await mkdir(file(""), { recursive: true });
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ["--disable-background-networking"] });
  try {
    const checks = {};
    for (const width of widths) checks[width] = await exercise(browser, width);
    await writeFile(file("checks.json"), JSON.stringify(checks, null, 2) + "\n");
  } finally {
    await browser.close();
  }
}

const checks = JSON.parse(await readFile(file("checks.json"), "utf8"));
for (const width of widths) {
  const row = checks[width];
  assert.equal(row.uploads, 1);
  assert.equal(row.restored && row.handoff, true);
  assert.equal(row.title[1], 108);
  assert.equal(row.tabs[1], width === 390 ? 556 : 505);
  assert.deepEqual(row.browse.slice(0, 2), width === 390 ? [16, 608] : [50, 567]);
  for (const name of screens) assert.ok((await stat(file(width + "-" + name + ".png"))).size > 10000);
}
console.log(JSON.stringify(checks));
