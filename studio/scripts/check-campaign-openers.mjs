// Use a disposable, illustrated production copy. No product URLs, writes or generation are submitted.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "playwright-core";

const [command, port, ...extra] = process.argv.slice(2);
const origin = "http://127.0.0.1:" + port;
const output = key => join(process.env.CAMPAIGN_OPENERS || "coverage/campaign-openers", key);
const widths = [1440, 390];
const pages = ["ads-studio-intro", "commercial", "drama-ads-intro", "marketing-studio-intro", "url-to-video"];
const shots = [...pages, "layouts", "ads", "search", "no-match", "selected", "story", "script", "draft", "reel", "gallery", "faq", "product"];

const digest = bytes => createHash("sha256").update(bytes).digest("hex");

function checkStoryButtons(choices) {
  assert.equal(choices.length, 4);
  for (const [index, [x, y, right, bottom]] of choices.entries()) {
    assert.ok(x >= 0 && right <= 320 && y >= 0 && bottom <= 568 && bottom > y && right > x);
    for (const [x2, y2, right2, bottom2] of choices.slice(0, index)) {
      assert.ok(x >= right2 || y >= bottom2 || x2 >= right || y2 >= bottom, "Overlapping story buttons");
    }
  }
}

async function review(browser, width) {
  const mobile = width === 390;
  const page = await browser.newPage({ viewport: { width, height: mobile ? 844 : 960 }, isMobile: mobile, hasTouch: mobile, serviceWorkers: "block", reducedMotion: "reduce" });
  const errors = [], measurements = {}, captures = {};
  page.setDefaultTimeout(11000);
  page.on("pageerror", e => errors.push(e.message));
  await page.context().route("**/*", route => {
    const req = route.request(), url = new URL(req.url());
    if (url.origin !== origin) return route.abort();
    if (["GET", "HEAD"].includes(req.method())) return route.continue();
    if (/provider|uploads|generation|projects|products|jobs|brands|scrape|run/.test(url.pathname)) errors.push(url.pathname);
    return route.abort();
  });
  const main = page.getByRole("main").first();
  const button = name => page.getByRole("button", { name, exact: true });
  const link = name => page.getByRole("link", { name, exact: true });
  const shot = async name => {
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(230);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "Page overflow at " + name);
    captures[name] = digest(await page.screenshot({ path: output(width + "-" + name + ".png") }));
  };
  const open = async path => {
    const res = await page.goto(origin + "/" + path, { waitUntil: "domcontentloaded" });
    assert.equal(res.status(), 200);
    await main.locator("h1").first().waitFor();
    await shot(path);
    measurements[path] = await main.evaluate(el => {
      const rect = selector => {
        const e = el.querySelector(selector);
        if (!e) return null;
        const r = e.getBoundingClientRect();
        return [r.x,r.y,r.width,r.height,parseFloat(getComputedStyle(e).fontSize)].map(Math.round);
      };
      return { title: rect("h1"), section: rect("section"), action: rect('section a[href="/ads"], section a[href="/marketing-studio"], section a[href="/marketing/click-to-ad"], section a[href="#script"]'), preview: rect(".mkp") };
    });
    assert.deepEqual(await main.locator("#tools a").evaluateAll(links => links.map(el => el.getAttribute("href"))), ["/ads", "/marketing/campaign", "/marketing/click-to-ad", "/marketing-studio"]);
  };
  const rotate = async () => {
    const selected = main.locator('a[data-offset="0"]');
    const checkTabOrder = async () => {
      assert.deepEqual(await main.locator("a[data-offset]").evaluateAll(links => links.filter(a => a.tabIndex === 0).map(a => a.dataset.offset)), ["0"]);
      await selected.focus();
      await page.keyboard.press("Tab");
      assert.ok(await button("Previous layout").evaluate(el => el === document.activeElement));
    };
    await checkTabOrder();
    const href = await selected.getAttribute("href");
    await button("Next layout").click();
    const next = await selected.getAttribute("href");
    assert.notEqual(next, href);
    await button("Previous layout").click();
    assert.equal(await selected.getAttribute("href"),href);
    await button("Next layout").click();
    assert.equal(await selected.getAttribute("href"), next);
    await checkTabOrder();
  };
  try {
    await open(pages[0]);
    await rotate();
    await shot("layouts");
    await link("Open brand studio").click();
    await page.waitForURL(origin + "/ads");
    await page.getByRole("heading", { name: "Make product ads" }).waitFor();
    await shot("ads");

    await open(pages[1]);
    const filters = main.getByRole("group", { name: "Creative approach" });
    if (mobile) {
      const find = button("Search and filters");
      assert.ok(await filters.isHidden());
      await find.click();
      await filters.waitFor();
      await main.getByRole("searchbox", { name: "Find a style" }).press("Escape");
      assert.ok(await filters.isHidden() && await find.evaluate(el => document.activeElement === el));
      await find.click();
      await filters.waitFor();
      await shot("filters");
    } else {
      assert.ok(await filters.isVisible());
    }
    const cards = main.locator('a[aria-label^="Open "][href*="template="]');
    const total = await cards.count();
    assert.ok(total > 35);
    for (const choice of await filters.getByRole("button").all()) {
      await choice.click();
      assert.equal(await choice.getAttribute("aria-pressed"), "true");
      assert.ok(await cards.count() > 0);
    }
    await button("Product films").click();
    const input = main.getByRole("searchbox", { name: "Find a style" });
    await input.fill("not-here-x3");
    await shot("no-match");
    await button("Clear filters").click();
    assert.equal(await cards.count(), total);
    await input.fill("orbit hero");
    assert.equal(await cards.count(), 1);
    await shot("search");
    await cards.first().click();
    await page.waitForURL(origin + "/marketing?template=mh-orbit-hero");
    await button("Clear template").waitFor();
    await shot("selected");

    await open(pages[2]);
    if (mobile) {
      await page.setViewportSize({ width: 320, height: 568 });
      assert.equal(await main.locator("#script button[aria-pressed]").count(), 3);
      const choices = await main.locator("section:first-child button[aria-pressed]").evaluateAll(buttons => buttons.map(button => {
        const r = button.getBoundingClientRect();
        return [r.x, r.y, r.right, r.bottom];
      }));
      checkStoryButtons(choices);
      measurements[pages[2]].narrowChoices = choices;
      await page.setViewportSize({ width, height: 844 });
    }
    await button("Found in the rain").click();
    await button("Play storyboard").click();
    await page.waitForFunction(() => document.querySelector("[data-beat]")?.getAttribute("data-beat") === "1");
    await button("Pause storyboard").click();
    assert.equal(await button("Found in the rain").getAttribute("aria-pressed"),"true");
    await shot("story");
    await link("Edit this story").click();
    const draft = page.getByRole("textbox", { name: "Script for the editor" });
    assert.match(await draft.inputValue(), /wet pavement/);
    await draft.fill(" ");
    await button("Open script in Marketing").click();
    await main.getByRole("alert").waitFor();
    const prompt = "A case opens after the rain. A violet shimmer crosses the lid. A bottle emerges.";
    await draft.fill(prompt);
    await shot("script");
    await button("Open script in Marketing").click();
    await page.waitForURL(url => url.pathname === "/marketing" && url.searchParams.get("template") === "mh-liquid-wrap" && url.searchParams.has("brief"));
    assert.ok(!/bottle|violet|go=1/.test(page.url()));
    await page.waitForFunction(value => [...document.querySelectorAll("textarea")].some(el => el.value === value), prompt);
    await shot("draft");

    await open(pages[3]);
    await rotate();
    await shot("reel");
    await link("Choose a template").click();
    await page.waitForURL(origin + "/marketing-studio");
    await page.getByRole("searchbox", { name: "Search templates" }).waitFor();
    await shot("gallery");

    await open(pages[4]);
    for (const summary of await main.locator("summary").all()) await summary.click();
    assert.equal(await main.locator("details[open]").count(),2);
    await shot("faq");
    await link("Add a product link").click();
    await page.waitForURL(origin + "/marketing/click-to-ad");
    await page.getByLabel("Product link", { exact: true }).first().waitFor();
    await shot("product");
    assert.deepEqual(errors, []);
    return { measurements, captures, total, prompts: true, destinationCount: pages.length };
  } catch(e) {
    console.error(page.url(), errors, (await page.locator("body").innerText().catch(() => "")).slice(0,700));
    await page.screenshot({ path: output(width + "-diagnostic.png") }).catch(() => {});
    throw e;
  } finally {
    await page.close();
  }
}

if (command) {
  assert.ok(command === "--run" && /^\d+$/.test(port) && Number(port) > 0 && Number(port) < 65536 && !extra.length);
  const status = await (await fetch(origin + "/api/status", { redirect: "error" })).json();
  assert.ok(status.demoMode === "off" && !status.pool && !status.remote && !status.ownerGpu && !status.viewer);
  await mkdir(output(""), { recursive: true });
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ["--disable-background-networking"] });
  try {
    const checks = {};
    for (const width of widths) checks[width] = await review(browser, width);
    await writeFile(output("checks.json"), JSON.stringify(checks, null, 2) + "\n");
  } finally {
    await browser.close();
  }
}
const result = JSON.parse(await readFile(output("checks.json"), "utf8"));
for (const width of widths) {
  const row = result[width];
  assert.ok(row.prompts && row.total > 35 && row.destinationCount === 5);
  if (width === 390) assert.ok((await stat(output("390-filters.png"))).size > 6000);
  const desktop = width === 1440;
  const titleRows = desktop ? [128, 68, 651, 148, 332] : [112, 68, 334, 200, 256];
  const titleHeights = desktop ? [72, 80, 54, 72, 64] : [88, 36, 31, 88, 48];
  const headings = width === 1440 ? [64,72,54,72,56] : [40,30,31,44,40];
  for (const [i,path] of pages.entries()) {
    const { title, section } = row.measurements[path];
    assert.equal(title[4], headings[i]);
    assert.deepEqual([title[1], title[3]], [titleRows[i], titleHeights[i]], path + " title wrapping");
    const { action, preview } = row.measurements[path];
    if (path === "ads-studio-intro") assert.deepEqual(action.slice(0,4),desktop ? [612,740,216,56] : [97,690,197,56]);
    if (path === "marketing-studio-intro") assert.deepEqual(action.slice(0,4),desktop ? [622,300,196,60] : [113,384,164,40]);
    if (!desktop && path === "drama-ads-intro") checkStoryButtons(row.measurements[path].narrowChoices);
    if (!desktop && path === "commercial") assert.deepEqual(preview.slice(0,4), [16, 196, 175, 131]);
    if (path === "drama-ads-intro") assert.deepEqual(preview.slice(0,4), desktop ? [416, 261, 608, 342] : [87, 162, 241, 136]);
    if (path === "marketing-studio-intro") assert.deepEqual(preview.slice(0,4), desktop ? [541, 454, 358, 280] : [103, 510, 184, 144]);
    if (path === "url-to-video") assert.deepEqual(action.slice(0,4), desktop ? [625,508,190,60] : [107,452,176,68]);
    assert.equal(section[2], width);
    if (path === "commercial") assert.equal(title[2], width - 32);
  }
  for (const name of desktop ? shots : [...shots, "filters"]) {
    const file = output(width + "-" + name + ".png");
    assert.ok((await stat(file)).size > 6000);
    assert.equal(row.captures[name], digest(await readFile(file)), file);
  }
}
console.log(JSON.stringify(result));
