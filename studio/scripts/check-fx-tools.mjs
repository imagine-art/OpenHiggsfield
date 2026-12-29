// No requests outside the local studio. No generation or upload writes.
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { chromium } from "playwright-core";
import { disposableStudio } from "./disposable-studio.mjs";
import { evidence, widths } from "./studio-route-evidence.mjs";

const out = "coverage/studio-fx";
const scenes = ["start", "clean-plates", "finish", "look", "camera", "results", "saved", "restored", "unknown", "app", "tool"];
const proof = await evidence(out, (f, width) => {
  assert.deepEqual(f.scenes, scenes);
  assert.deepEqual(f.errors, []);
  assert.deepEqual(f.tabs, ["replace", "clean-plates", "finish", "look", "camera"]);
  assert.ok(f.box.width > 280 && f.box.left >= 0 && f.box.right <= width);
  assert.ok(f.query === "motion control" && f.restored && f.focused && f.empty && f.cleared && f.unpinned);
  assert.equal(f.saved, "/motion-control");
  assert.match(f.app, /^\/apps\//);
  assert.equal(f.opened, f.saved);
  return f.scenes.map(name => width + "-" + name);
});
const { origin } = await disposableStudio();
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ["--disable-background-networking"] });
try {
  for (const [width, height] of widths) {
    const page = await browser.newPage({ viewport: { width, height }, hasTouch: width === 390, reducedMotion: "reduce", serviceWorkers: "block" });
    page.setDefaultTimeout(8000);
    const f = { scenes: [], errors: [] };
    page.on("pageerror", err => f.errors.push(err.name));
    await page.route("**/*", route => {
      const req = route.request(), u = new URL(req.url());
      if (u.origin !== origin) return route.abort();
      if (["HEAD", "GET"].includes(req.method())) return route.continue();
      if (/generations|uploads|assist|chat/.test(u.pathname)) f.errors.push("Unexpected write");
      return route.fulfill({ status: 403, json: { error: "No writes" } });
    });
    const capture = async scene => {
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(180);
      await page.screenshot({ path: out + "/" + width + "-" + scene + ".png", animations: "disabled" });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width, scene);
      f.scenes.push(scene);
      console.log(width, scene);
    };
    const search = page.getByRole("searchbox", { name: "Search FX tools" });
    const saved = page.getByRole("list", { name: "Saved tools" });
    const matches = page.getByRole("list", { name: "Matching tools" });
    const clear = page.getByRole("button", { name: "Clear FX search" });
    try {
      await page.goto(origin + "/fx", { waitUntil: "domcontentloaded" });
      await search.waitFor();
      await capture("start");
      f.box = await search.evaluate(el => {
        const { left, right, width, top } = el.getBoundingClientRect();
        return { left, right, width, top };
      });
      f.tabs = await page.locator("a[data-section]").evaluateAll(links => links.map(el => el.dataset.section));
      for (const tab of f.tabs.slice(1)) {
        await page.locator('a[data-section="' + tab + '"]').click();
        await page.locator('a[data-section="' + tab + '"][aria-current=true]').waitFor();
        await capture(tab);
      }
      await page.locator('a[data-section="replace"]').click();
      await page.locator('a[data-section="replace"][aria-current=true]').waitFor();
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
      await search.fill("motion control");
      await matches.getByRole("button", { name: "Save Motion control", exact: true }).click();
      await capture("results");
      f.query = new URL(page.url()).searchParams.get("q");
      await search.press("Escape");
      const link = saved.getByRole("link").first();
      await link.waitFor();
      f.saved = await link.getAttribute("href");
      await capture("saved");
      await page.reload({ waitUntil: "domcontentloaded" });
      await link.waitFor();
      f.restored = (await link.getAttribute("href")) === f.saved;
      await capture("restored");
      await saved.getByRole("button", { name: "Unsave Motion control", exact: true }).click();
      f.unpinned = !await link.count();
      await search.fill("missing_tool_".repeat(12));
      await page.getByText(/No matching tools/).waitFor();
      f.empty = !await matches.getByRole("link").count();
      await capture("unknown");
      await clear.click();
      f.cleared = !await search.inputValue() && !new URL(page.url()).searchParams.has("q");
      await search.fill("face swap");
      await page.waitForURL(u => u.searchParams.get("q") === "face swap");
      await page.reload({ waitUntil: "domcontentloaded" });
      const app = matches.locator('a[href^="/apps/"]').first();
      await app.waitFor();
      f.app = await app.getAttribute("href");
      await capture("app");
      await search.fill("motion control");
      await search.press("Enter");
      f.focused = await page.evaluate(() => document.activeElement?.getAttribute("href") === "/motion-control");
      await page.keyboard.press("Enter");
      await page.waitForURL(u => u.pathname === "/motion-control");
      await page.locator('[data-slot-key="video"]').first().waitFor();
      f.opened = new URL(page.url()).pathname;
      await capture("tool");
      await proof.record(width, f);
    } catch (error) {
      await page.screenshot({ path: out + "/failure.png", animations: "disabled" }).catch(() => {});
      console.warn("Failed at", width, f);
      throw error;
    } finally { await page.close(); }
  }
  await proof.save();
} finally { await browser.close(); }
