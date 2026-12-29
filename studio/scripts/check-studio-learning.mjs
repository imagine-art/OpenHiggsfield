// Use the site's real local drafts, with every submission and off-origin request blocked.
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { chromium } from "playwright-core";
import { disposableStudio } from "./disposable-studio.mjs";
import { evidence, widths } from "./studio-route-evidence.mjs";

const out = "coverage/studio-learning";
const courses = ["east-reach", "riptide", "tokyo-night"];
const scenes = ["academy", "help", "missing", "filtered", "rights", ...courses, "progress", "image", "video", "builder", "cleared", "example", "draft"];
const proof = await evidence(out, (f, width) => {
  assert.deepEqual(f.scenes, scenes);
  assert.deepEqual(f.errors, []);
  assert.equal(f.redirect, "/creator-hub/help-center");
  assert.ok(f.topics >= 12 && f.missing && f.restore && f.privacy && f.reset && f.empty);
  assert.deepEqual(f.steps, [3, 3, 3]);
  assert.deepEqual(f.transfers, ["/image", "/video", "/image"]);
  for (const id of ["academy", "help", "rights", ...courses, "builder"]) {
    const [left, top, size] = f.boxes[id];
    assert.ok(left >= 0 && size > 190 && left + size <= width + 1 && top < 350, id);
  }
  return scenes.map(s => width + "-" + s);
});

const { origin } = await disposableStudio();
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ["--disable-background-networking"] });
try {
  for (const [width, height] of widths) {
    const page = await browser.newPage({ viewport: { width, height }, hasTouch: width === 390, reducedMotion: "reduce", serviceWorkers: "block" });
    page.setDefaultTimeout(9000);
    const f = { errors: [], transfers: [], steps: [], boxes: {}, scenes: [] };
    page.on("pageerror", err => f.errors.push(err.name));
    await page.route("**/*", route => {
      const req = route.request(), url = new URL(req.url());
      if (url.origin !== origin) return route.abort();
      if (["GET", "HEAD"].includes(req.method())) return route.continue();
      if (/generations|assist|uploads/.test(url.pathname) && url.search !== "?preview=1") f.errors.push("Write");
      return route.fulfill({ status: 403, json: { error: "No writes" } });
    });
    const capture = async scene => {
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(180);
      const heading = page.getByRole("main").locator("h1").first();
      if (await heading.count()) f.boxes[scene] = await heading.evaluate(el => {
        const { x, y, width, height } = el.getBoundingClientRect();
        return [x, y, width, height, parseFloat(getComputedStyle(el).fontSize)].map(Math.round);
      });
      await page.screenshot({ path: out + "/" + width + "-" + scene + ".png", animations: "disabled" });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width, scene);
      f.scenes.push(scene);
      console.log(width, scene);
    };
    const open = async path => {
      const response = await page.goto(origin + path, { waitUntil: "load" });
      assert.equal(response.status(), 200);
      await page.getByRole("main").locator("h1").first().waitFor();
    };
    const followDraft = async (link, scene) => {
      const url = new URL(await link.getAttribute("href"), origin);
      const words = url.searchParams.get("prompt");
      assert.ok(words.length > 30);
      await link.click();
      await page.waitForURL(u => u.pathname === url.pathname);
      await page.waitForFunction(expected => document.querySelector('textarea[aria-label="Prompt"]')?.value === expected, words);
      f.transfers.push(new URL(page.url()).pathname);
      await capture(scene);
    };
    try {
      await open("/academy");
      await capture("academy");
      await open("/creator-hub");
      await page.waitForURL(u => u.pathname === "/creator-hub/help-center");
      f.redirect = new URL(page.url()).pathname;
      const search = page.getByRole("searchbox", { name: "Search help" });
      const cards = page.getByRole("main").locator("section:nth-child(2) a");
      f.topics = await cards.count();
      await capture("help");
      await search.fill("no lesson ".repeat(30));
      const clear = page.getByRole("button", { name: "Clear search" });
      await clear.waitFor();
      f.missing = !(await cards.count());
      await capture("missing");
      await clear.click();
      await search.fill("COMMERCIAL rights");
      assert.equal(await cards.count(), 1);
      await capture("filtered");
      await cards.first().click();
      await page.waitForURL(u => u.pathname.endsWith("use-them-commercially"));
      await page.getByRole("link", { name: "Back to help" }).waitFor();
      f.privacy = await page.locator('article a[href="/library"]').count() === 1;
      await capture("rights");
      for (const course of courses) {
        await open("/guides/" + course);
        await capture(course);
        const steps = page.locator("article blockquote");
        const prompts = await steps.allInnerTexts();
        f.steps.push(prompts.length);
        assert.ok(prompts[2].startsWith(prompts[1]) && prompts[1].startsWith(prompts[0]));
        await page.getByRole("button", { name: "Mark complete" }).first().click();
        await page.getByText("1 of 3 complete", { exact: true }).waitFor();
        await page.reload();
        await page.getByRole("button", { name: "Completed" }).first().waitFor();
      }
      await open("/academy");
      await page.getByText("1 of 3 complete", { exact: true }).first().waitFor();
      f.restore = await page.getByText("1 of 3 complete", { exact: true }).count() === 3;
      await page.locator("#courses").scrollIntoViewIfNeeded();
      await capture("progress");
      for (const [course, kind] of [["east-reach", "image"], ["riptide", "video"]]) {
        await open("/guides/" + course);
        await followDraft(page.getByRole("link", { name: "Open " + kind + " draft" }).last(), kind);
      }
      await open("/nano-banana-pro-prompt-guide");
      await capture("builder");
      const fields = page.locator("article textarea");
      const first = await fields.first().inputValue();
      for (const field of await fields.all()) await field.fill("");
      const imageDraft = page.getByRole("link", { name: "Open image draft" });
      await page.getByText("Write a description to continue.").waitFor();
      f.empty = !(await imageDraft.count());
      await capture("cleared");
      await page.getByRole("button", { name: "Reset example" }).click();
      f.reset = (await fields.first().inputValue()) === first;
      await fields.first().fill("A small blue paper boat with a sail on a tray.");
      await capture("example");
      await followDraft(imageDraft, "draft");
      await proof.record(width, f);
    } catch (error) {
      await page.screenshot({ path: out + "/failure.png", animations: "disabled" }).catch(() => {});
      console.warn("Failed at", width, f);
      throw error;
    } finally { await page.close(); }
  }
  await proof.save();
} finally { await browser.close(); }
