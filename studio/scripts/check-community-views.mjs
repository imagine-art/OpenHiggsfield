// Exercise a local, disposable owner copy. No posting, file uploads, provider requests or network services.
// node scripts/check-community-views.mjs --run PORT (omit arguments to verify existing captures)
import assert from "node:assert/strict";
import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "playwright-core";

const [mode, port, ...extra] = process.argv.slice(2);
const output = (name) => join(process.env.COMMUNITY_EVIDENCE || "coverage/community-views", name);
const origin = "http://127.0.0.1:" + port;
const widths = [1440, 390];
const views = ["home", "search", "projects", "member-empty", "creators", "creator", "generations", "contests", "challenge", "blogs", "guide", "originals", "view-only", "project", "unavailable", "retry", "remix"];

async function verify() {
  const result = JSON.parse(await readFile(output("views.json"), "utf8"));
  for (const width of widths) {
    const row = result[width];
    const phone = width === 390;
    assert.equal(row.errors, 0);
    assert.equal(row.projects, 6);
    assert.equal(row.motion, 3);
    assert.equal(row.remix, 5);
    assert.equal(row.viewOnly, true);
    assert.equal(row.recovered, true);
    assert.equal(row.followRestored, true);
    assert.equal(row.savedRestored, true);
    assert.equal(row.practiceRestored, true);
    assert.equal(row.submissions, 0);
    assert.equal(row.target, "/image");
    assert.equal(row.tabs, 7);
    assert.equal(row.spotlight.y, phone ? 100 : 68);
    assert.equal(row.spotlight.width, phone ? 390 : 1376);
    assert.equal(row.tile.width, phone ? 171 : 332);
    assert.equal(row.tile.y, phone ? 172 : 124);
    assert.equal(row.player.width, phone ? 358 : 1012);
    assert.equal(row.player.y, phone ? 148 : 100);
    for (const name of views) assert.ok((await stat(output(width + "-" + name + ".png"))).size > 1000);
  }
  console.log(JSON.stringify(result));
}

async function exercise(browser, width) {
  const phone = width === 390;
  const page = await browser.newPage({ viewport: { width, height: phone ? 844 : 960 }, serviceWorkers: "block" });
  const errors = [];
  let submissions = 0;
  let offline = false;
  page.setDefaultTimeout(18000);
  page.on("pageerror", error => errors.push(error.message));
  page.on("console", message => {
    if (message.type() === "error" && /hydration|did not match|failed to hydrate/i.test(message.text())) errors.push(message.text().slice(0, 350));
  });
  await page.context().route("**/*", route => {
    const req = route.request();
    const url = new URL(req.url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname === "/api/community" && offline) return route.abort();
    if (req.method() !== "GET" && req.method() !== "HEAD" && url.pathname.startsWith("/api/")) {
      if (/^\/api\/(community|generations|uploads|providers|shares|jobs|canvases)/.test(url.pathname)) {
        submissions += 1;
        errors.push("Blocked unexpected submission to " + url.pathname);
      }
      return route.abort();
    }
    return route.continue();
  });
  const button = name => page.getByRole("button", { name, exact: true });
  const link = name => page.getByRole("link", { name, exact: true });
  const tab = async name => {
    await page.getByRole("navigation", { name: "Community sections" }).getByRole("link", { name, exact: true }).click();
    await page.waitForURL(url => url.pathname === "/community/" + ({ Gallery: "generations", Challenges: "contests", Guides: "blogs" }[name] ?? name.toLowerCase()));
    await page.locator("nav:visible [aria-current='page']").filter({ hasText: name }).waitFor();
  };
  const path = async segment => {
    const response = await page.goto(origin + "/community" + segment, { waitUntil: "domcontentloaded" });
    assert.equal(response.status(), 200);
    await button("Add work").waitFor();
  };
  const measure = locator => locator.evaluate(el => {
    const { x, y, width, height } = el.getBoundingClientRect();
    return { x: Math.round(x), y: Math.round(y), width: Math.round(width), height: Math.round(height) };
  });
  const shot = async name => {
    await page.evaluate(() => document.fonts.ready);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "Horizontal page overflow on " + name);
    await page.screenshot({ path: output(width + "-" + name + ".png"), animations: "disabled" });
  };
  try {
    await path("");
    await shot("home");
    const tabs = await page.locator("nav a").count();
    const spotlight = await measure(page.getByRole("region", { name: "Project spotlight" }));
    await button("Play study").click();
    await button("Pause study").click();
    await button("Spotlight Silver Orbit").click();
    await page.getByRole("heading", { name: "Silver Orbit" }).first().waitFor();
    await button("Spotlight Crosswind").click();
    await button("Add work").click();
    await page.getByRole("heading", { name: "Share one file" }).waitFor();
    await page.keyboard.press("Escape");
    await button("Search community").click();
    const search = page.getByRole("searchbox");
    await search.fill("xyz-studio-nothing");
    await page.getByText(/No matches/).waitFor();
    await search.fill("Deep Signal");
    await shot("search");
    await page.getByRole("dialog").getByRole("link", { name: /Deep Signal/ }).click();
    await page.getByText(/View only. This creator/).waitFor();
    const viewOnly = !(await link("Remix prompt").count());
    await shot("view-only");
    await button("Save project").click();
    await page.reload();
    await button("Unsave project").waitFor();
    const savedRestored = await button("Unsave project").getAttribute("aria-pressed") === "true";
    await tab("Projects");
    const articles = page.locator("[role=main]:visible article");
    await articles.first().waitFor();
    const tile = await measure(articles.first());
    const projects = await articles.count();
    await shot("projects");
    await button("Saved").click();
    assert.equal(await articles.count(), 1);
    assert.equal(await articles.locator("h3").innerText(), "Deep Signal");
    await button("Motion").click();
    const motion = await articles.count();
    await button("Can remix").click();
    const remix = await articles.count();
    await button("Shared here").click();
    await page.getByText(/No work has been shared/).waitFor();
    await shot("member-empty");
    await button("Show all projects").click();
    await page.getByLabel("Sort projects").selectOption("name");
    assert.equal(await articles.first().locator("h3").innerText(), "Crosswind");
    await tab("Creators");
    await page.getByRole("region", { name: "Creator collections" }).waitFor();
    await shot("creators");
    await page.getByRole("link", { name: /Coast studies Original collection/ }).click();
    await page.getByRole("heading", { name: "Coast studies" }).waitFor();
    await page.locator("[role=main]:visible h1").filter({ hasText: "Coast studies" }).locator("..").getByRole("button", { name: "Follow Coast studies" }).click();
    await page.reload();
    await button("Unfollow Coast studies").waitFor();
    const followRestored = await button("Unfollow Coast studies").getAttribute("aria-pressed") === "true";
    await shot("creator");
    await tab("Creators");
    await button("Following").click();
    await button("Unfollow Coast studies").waitFor();
    assert.equal(await page.getByRole("region", { name: "Creator collections" }).locator("article").count(), 1);
    await button("Unfollow Coast studies").click();
    await page.getByText(/Follow a creator to find/).waitFor();
    await tab("Gallery");
    await page.locator("[role=main]:visible a[href*='night-watch']").waitFor();
    await shot("generations");
    await tab("Challenges");
    await page.getByText(/Practice at your own pace/).waitFor();
    await shot("contests");
    await page.getByRole("link", { name: /One moving light/ }).click();
    await link("Start in Canvas").waitFor();
    await shot("challenge");
    await button("Mark as finished").click();
    await page.reload();
    await button("Mark unfinished").waitFor();
    await tab("Challenges");
    await button("Finished").click();
    assert.equal(await articles.count(), 1);
    const practiceRestored = await articles.locator("h3").innerText() === "One moving light";
    await tab("Guides");
    await page.getByRole("heading", { name: "Plan a limited palette" }).waitFor();
    await shot("blogs");
    await button("Following").click();
    await page.getByText(/Follow a guide/).waitFor();
    await button("All guides").click();
    await button("Sort by title").click();
    assert.equal(await articles.first().locator("h3").innerText(), "Credit and share your own work");
    await page.getByRole("link", { name: /Plan a limited palette/ }).click();
    await link("Open Image").waitFor();
    await shot("guide");
    await tab("Originals");
    await button("Night Watch").click();
    await button("Play animation").click();
    await button("Pause animation").click();
    await shot("originals");
    await link("Explore project").click();
    await page.getByRole("heading", { name: "Night Watch" }).waitFor();
    const player = await measure(page.getByRole("region", { name: "Project viewer" }));
    await button("Play animation").click();
    await button("Pause animation").click();
    assert.ok((await link("Remix prompt").getAttribute("href")).startsWith("/video?prompt="));
    await shot("project");
    await path("/projects/unavailable-local-id");
    await page.getByRole("heading", { name: "Unavailable in this studio" }).waitFor();
    await shot("unavailable");
    await link("Browse local projects").click();
    await button("Can remix").waitFor();
    offline = true;
    await path("/projects");
    await button("Try again").waitFor();
    await shot("retry");
    offline = false;
    await button("Try again").click();
    await button("Try again").waitFor({ state: "hidden" });
    const recovered = !!(await button("Can remix").count());
    await page.getByRole("link", { name: /Image Crosswind/ }).click();
    const expected = new URL(await link("Remix prompt").getAttribute("href"), origin);
    assert.ok(expected.searchParams.get("prompt")?.startsWith("Three sweeping dark swifts"));
    await link("Remix prompt").click();
    await page.waitForURL(url => url.pathname === "/image" && url.searchParams.get("prompt") === expected.searchParams.get("prompt"));
    const target = new URL(page.url()).pathname;
    await page.waitForFunction(text => Array.from(document.querySelectorAll("textarea, [contenteditable=true]")).some(field => (field.value ?? field.innerText).includes(text)), "Three sweeping dark swifts");
    await shot("remix");
    assert.deepEqual(errors, []);
    return { tabs, projects, motion, remix, viewOnly, spotlight, tile, player, target, submissions, recovered, followRestored, savedRestored, practiceRestored, errors: errors.length };
  } catch (error) {
    await page.screenshot({ path: output(width + "-failure.png") }).catch(() => {});
    console.error(errors, page.url().split("?")[0], (await page.locator("body").innerText().catch(() => "")).slice(0, 550));
    throw error;
  } finally {
    await page.close();
  }
}

if (mode) {
  assert.ok(mode === "--run" && /^\d+$/.test(port) && Number(port) > 0 && Number(port) < 65536 && !extra.length);
  const status = await (await fetch(origin + "/api/status", { redirect: "error" })).json();
  assert.ok(!status.pool && !status.remote && !status.ownerGpu && !status.viewer, "Use an isolated local owner installation.");
  const feed = await (await fetch(origin + "/api/community", { redirect: "error" })).json();
  assert.deepEqual(feed, { projects: [] }, "Use an isolated studio with no listings.");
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
