// No provider traffic. Run with --disposable PORT to record the browser checks.
// Without arguments, replay all recorded assertions and verify each PNG digest.
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { chromium } from "playwright-core";
import { disposableStudio } from "./disposable-studio.mjs";
import { evidence, widths } from "./studio-route-evidence.mjs";

const out = "coverage/studio-effects";
const scenes = ["gallery", "category", "empty", "favourites", "picker", "unavailable", "editor", "mix"];
const proof = await evidence(out, (f, width) => {
  assert.deepEqual(f.errors, []);
  assert.deepEqual(f.scenes, scenes);
  assert.ok(f.count >= 30 && f.filtered < f.count && f.filtered > 0);
  assert.ok(f.category && f.restore === f.category);
  assert.equal(f.restoreHeart, f.chosen);
  assert.equal(f.removed, "All");
  assert.ok(f.empty && f.filterReset && f.keyboard && f.noPreset && f.recovery);
  assert.match(f.chosen, /^effect-[a-z0-9-]+$/);
  assert.equal(f.editor, f.chosen);
  assert.ok(f.secondary && f.strengthBefore > 0 && f.strengthAfter < f.strengthBefore);
  const { tiles, heading, first, columns, gap } = f.layout;
  assert.equal(columns, width === 390 ? 2 : 5);
  assert.ok(tiles.every(tile => tile.left >= 0 && tile.right <= width && tile.height > 100));
  assert.equal(gap, 8);
  if (width === 1440) {
    assert.ok(Math.abs(heading.top - 166) <= 3 && heading.font === 96);
    assert.ok(Math.abs(first.top - 550) <= 3 && first.left === 19 && first.width === 274);
    assert.ok([487, 206, 366].every((height, i) => Math.abs(height - tiles[i].height) <= 5));
  } else assert.ok(first.top < 520 && first.width > 155);
  return f.scenes.map(name => width + "-" + name);
});

const { origin } = await disposableStudio();
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ["--disable-background-networking"] });
try {
  for (const [width, height] of widths) {
    const page = await browser.newPage({ viewport: { width, height }, hasTouch: width === 390, reducedMotion: "reduce", serviceWorkers: "block" });
    page.setDefaultTimeout(7500);
    const f = { scenes: [], errors: [] };
    const visit = path => page.goto(origin + path, { waitUntil: "domcontentloaded" });
    const cards = page.locator("[data-grid-card]");
    const first = cards.first();
    const tab = name => page.locator('[data-cat="' + name + '"]');
    const active = () => page.locator('[data-cat][aria-pressed=true]').getAttribute("data-cat");
    const heart = page.locator("[data-fav]").first();
    const chosen = async () => new URL(await first.getAttribute("href"), origin).searchParams.get("preset");
    const search = page.getByRole("searchbox", { name: "Search effects" });
    const capture = async name => {
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(180);
      await page.screenshot({ path: out + "/" + width + "-" + name + ".png", animations: "disabled" });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width, name);
      f.scenes.push(name);
      console.log(width, name);
    };
    page.on("pageerror", err => f.errors.push(err.name));
    await page.route("**/*", route => {
      const req = route.request(), url = new URL(req.url());
      if (url.origin !== origin) return route.abort();
      if (["HEAD", "GET"].includes(req.method())) return route.continue();
      if (/generations|uploads|assist|chat/.test(url.pathname)) f.errors.push("Unexpected write");
      return route.fulfill({ status: 403, json: { error: "No writes" } });
    });
    try {
      await visit("/effects");
      await first.waitFor();
      await capture("gallery");
      f.count = await cards.count();
      f.layout = await page.evaluate(() => {
        const box = el => {
          const { left, right, top, width, height } = el.getBoundingClientRect();
          return { left: Math.round(left), right: Math.round(right), top: Math.round(top), width: Math.round(width), height: Math.round(height), font: parseInt(getComputedStyle(el).fontSize) };
        };
        const tiles = [...document.querySelectorAll("[data-grid-card]")].map(box);
        const first = tiles[0];
        return { tiles, heading: box(document.querySelector("h1")), first, columns: tiles.filter(t => t.top === first.top).length, gap: tiles[1].left - first.right };
      });
      console.log(width, f.layout.heading, f.layout.tiles.slice(0, 3));
      const category = page.locator('[data-cat]:not([data-cat="All"]):not([data-cat="Favourites"])').first();
      f.category = await category.getAttribute("data-cat");
      await category.click();
      await page.waitForURL(url => url.searchParams.get("category") === f.category);
      await page.reload({ waitUntil: "domcontentloaded" });
      await page.locator('[data-cat="' + f.category + '"][aria-pressed="true"]').waitFor();
      f.restore = await active();
      f.filtered = await cards.count();
      await capture("category");
      await search.fill("unavailable".repeat(15));
      await page.getByRole("status").filter({ hasText: /No matches for/ }).waitFor();
      f.empty = await cards.count() === 0;
      await capture("empty");
      await page.getByRole("button", { name: "Clear filters" }).click();
      await first.waitFor();
      await page.waitForURL(url => !url.search);
      f.filterReset = await active() === "All" && !(await search.inputValue());
      await search.press("Enter");
      await page.waitForFunction(() => document.activeElement === document.querySelector("[data-grid-card]"));
      f.keyboard = true;
      f.chosen = await chosen();
      await heart.click();
      await tab("Favourites").click();
      await page.waitForURL(url => url.searchParams.get("category") === "Favourites");
      await page.reload({ waitUntil: "domcontentloaded" });
      await page.locator('[data-cat="Favourites"][aria-pressed="true"]').waitFor();
      await page.locator('[data-fav][aria-pressed=true]').waitFor();
      assert.equal(await cards.count(), 1);
      f.restoreHeart = await chosen();
      await capture("favourites");
      await heart.click();
      await page.waitForURL(url => !url.search);
      f.removed = await active();
      await visit("/effects/use");
      await first.waitFor();
      f.noPreset = await chosen() === f.chosen;
      await capture("picker");
      await visit("/effects/use?preset=effect-no-such-entry");
      await page.getByRole("status").filter({ hasText: /effect is unavailable/ }).waitFor();
      f.recovery = await chosen() === f.chosen;
      await capture("unavailable");
      await first.click();
      await page.waitForURL(url => url.pathname === "/video");
      f.editor = new URL(page.url()).searchParams.get("preset");
      const mix = page.getByRole("button", { name: "Mix", exact: true });
      const settings = page.getByRole("button", { name: /^Settings:/ }).first();
      await settings.waitFor();
      await capture("editor");
      if (width === 390) await settings.click();
      await mix.waitFor();
      await mix.click();
      const menu = page.getByRole("dialog", { name: "Mix" });
      const second = menu.locator('button[aria-pressed="false"]:not([aria-disabled=true])').first();
      f.secondary = (await second.innerText()).trim();
      await second.click();
      const slider = menu.getByRole("slider").last();
      await menu.getByText("Swap the second preset:").waitFor();
      f.strengthBefore = Number(await slider.getAttribute("aria-valuenow"));
      await slider.press("ArrowLeft");
      f.strengthAfter = Number(await slider.getAttribute("aria-valuenow"));
      await capture("mix");
      await proof.record(width, f);
    } catch (error) {
      await page.screenshot({ path: out + "/failure.png", animations: "disabled" }).catch(() => {});
      console.warn("Failed at", width, new URL(page.url()).pathname, f.scenes, f.errors);
      throw error;
    } finally { await page.close(); }
  }
  await proof.save();
} finally { await browser.close(); }
