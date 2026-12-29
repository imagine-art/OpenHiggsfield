// Exercise the original outlines and draft transfer. No API writes are sent.
import assert from "node:assert/strict";
import { mkdir, readFile } from "node:fs/promises";
import { chromium } from "playwright-core";
import { disposableStudio } from "./disposable-studio.mjs";
import { evidence, widths } from "./studio-route-evidence.mjs";

const out = "coverage/studio-series";
const hubs = ["isekai-intro", "mangaka-intro", "original-series", "short-drama-intro", "short-drama"];
const scenes = [...hubs, "missing", "read", "episode", "invalid", "reloaded", "confirm", "board", "next", "restored"];
const edited = "A closed observatory, a single candle in the top window.";
if (process.argv.length === 2) for (const [width] of widths) await script(width);
const proof = await evidence(out, (f, width) => {
  assert.deepEqual(f.errors, []);
  assert.deepEqual(f.scenes, scenes);
  assert.ok(f.invalid && f.cancelled && f.match && f.reload && f.recovered && f.moved && f.timer);
  assert.equal(f.outlines, 4);
  for (const id of hubs) {
    const [x, y, w] = f.boxes[id];
    assert.ok(x >= 0 && y > 24 && y < 770 && w > 180 && x + w <= width + 1);
  }
  return scenes.map(s => width + "-" + s);
});
async function script(width) {
  const text = await readFile(out + "/" + width + ".txt", "utf8");
  assert.ok(text.includes("Scene 1\n" + edited) && text.includes("Scene 3") && text.includes("Line nine"));
}
const { origin } = await disposableStudio();
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ["--disable-background-networking"] });
try {
  for (const [width, height] of widths) {
    const page = await browser.newPage({ viewport: { width, height }, hasTouch: width === 390, reducedMotion: "reduce", serviceWorkers: "block", acceptDownloads: true });
    page.setDefaultTimeout(9500);
    const f = { errors: [], scenes: [], boxes: {} };
    page.on("pageerror", err => f.errors.push(err.name));
    await page.route("**/*", route => {
      const req = route.request(), u = new URL(req.url());
      if (u.origin !== origin) return route.abort();
      if (["GET", "HEAD"].includes(req.method())) return route.continue();
      if (/generations|uploads/.test(u.pathname) && !u.search.includes("preview")) f.errors.push("Write");
      return route.fulfill({ status: 403, json: { error: "No writes" } });
    });
    const capture = async scene => {
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(170);
      if (hubs.includes(scene)) f.boxes[scene] = await page.locator("main h1").evaluate(el => {
        const { x, y, width, height } = el.getBoundingClientRect();
        return [x, y, width, height, parseFloat(getComputedStyle(el).fontSize)].map(Math.round);
      });
      await page.screenshot({ path: out + "/" + width + "-" + scene + ".png", animations: "disabled" });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width, scene);
      f.scenes.push(scene);
      console.log(width, scene);
    };
    const button = name => page.getByRole("button", { name, exact: true });
    const open = async path => {
      const response = await page.goto(origin + path, { waitUntil: "load" });
      assert.equal(response.status(), 200);
      await page.locator("main h1").first().waitFor();
    };
    const review = button("Review storyboard");
    const title = page.getByLabel("Episode title", { exact: true });
    const scene = page.locator("#shot-0");
    const board = page.locator('textarea[aria-label="Frame 1"]');
    const confirm = async () => {
      await button("Open storyboard").click();
      await page.waitForURL(u => u.pathname === "/storyboard");
      await board.waitFor();
    };
    try {
      for (const path of hubs) {
        await open("/" + path);
        await capture(path);
      }
      const search = page.getByRole("searchbox", { name: "Search stories" });
      await search.fill("nowhere ".repeat(40));
      await button("Clear search").waitFor();
      await capture("missing");
      await button("Clear search").click();
      f.outlines = await page.locator("#stories button[aria-pressed]").filter({ has: page.locator("strong") }).count();
      await search.fill("ink");
      await page.getByRole("button", { name: /Line nine/ }).click();
      await button("Play outline").click();
      await button("Pause").click();
      f.timer = await button("Play outline").isVisible();
      await button("Show scene 2").click();
      await capture("read");
      await page.getByRole("link", { name: "Edit this episode" }).click();
      await page.waitForURL(u => u.pathname === "/anime-studio");
      await title.waitFor();
      assert.equal(await title.inputValue(), "Line nine");
      await capture("episode");
      await button("Add scene").click();
      f.invalid = await review.isDisabled();
      await capture("invalid");
      await button("Remove scene 4").click();
      const first = await scene.inputValue();
      await button("Move scene 1 down").click();
      f.moved = first === await page.locator("#shot-1").inputValue();
      await scene.fill(edited);
      await page.waitForFunction(text => sessionStorage.getItem("fuobe:kept:series-editor")?.includes(text), edited);
      await page.reload();
      await scene.waitFor();
      f.reload = await scene.inputValue() === edited;
      if (await button("Use example").isVisible()) {
        await button("Cancel").click();
        assert.equal(await scene.inputValue(), edited);
      }
      await capture("reloaded");
      const [file] = await Promise.all([page.waitForEvent("download"), button("Save script").click()]);
      await file.saveAs(out + "/" + width + ".txt");
      await script(width);
      await review.click();
      await button("Open storyboard").waitFor();
      await capture("confirm");
      await button("Cancel").click();
      f.cancelled = await page.evaluate(() => !sessionStorage.getItem("fuobe:kept:storyboard"));
      await review.click();
      await confirm();
      f.match = await board.inputValue() === edited;
      await capture("board");
      await open("/anime-studio");
      await button("Last ferry").click();
      await button("Use example").click();
      await review.click();
      await confirm();
      assert.ok((await board.inputValue()).includes("ferry"));
      await capture("next");
      await open("/anime-studio");
      await button("Restore previous board").click();
      await confirm();
      f.recovered = await board.inputValue() === edited;
      await capture("restored");
      await proof.record(width, f);
    } catch (error) {
      await page.screenshot({ path: out + "/failure.png", animations: "disabled" }).catch(() => {});
      console.warn("Failed at", width, f);
      throw error;
    } finally { await page.close(); }
  }
  await proof.save();
} finally { await browser.close(); }
