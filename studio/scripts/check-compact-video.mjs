// Use an isolated local studio with ComfyUI connected. No download or generation.
import { chromium } from "playwright-core";
import { mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";

const file = (name) => "coverage/compact-video/" + name;
const [, , run, port] = process.argv;
const widths = [390, 1440];
if (run === "--run") {
  assert(/^\d{1,5}$/.test(port));
  mkdirSync(file(""), { recursive: true });
  const origin = "http://127.0.0.1:" + port;
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  const errors = [], results = [];
  try {
    for (const width of widths) {
      const page = await browser.newPage({ viewport: { width, height: width === 390 ? 844 : 900 }, serviceWorkers: "block" });
      page.setDefaultTimeout(13000);
      page.on("pageerror", e => errors.push(e.message.slice(0, 140)));
      await page.route("**/*", route => {
        const req = route.request(), url = new URL(req.url());
        if (url.origin !== origin) return route.abort();
        if (["GET","HEAD"].includes(req.method()) || url.pathname === "/api/gpu/check" ||
          (url.pathname === "/api/generations" && url.searchParams.get("preview") === "1")) return route.continue();
        errors.push(url.pathname);
        return route.abort();
      });
      const shot = async name => {
        await page.evaluate(() => document.fonts.ready);
        await page.waitForTimeout(310);
        assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        await page.screenshot({ path: file(width + "-" + name + ".png"), animations: "disabled" });
      };
      try {
        await page.goto(origin, { waitUntil: "domcontentloaded" });
        const card = page.locator('section[aria-labelledby="first-model-title"]');
        const reopen = page.getByRole("button", { name: "Set up a local model" });
        await card.or(reopen).first().waitFor();
        if (await reopen.isVisible()) await reopen.click();
        await card.getByRole("button", { name: "Choose a model" }).click();
        const [response] = await Promise.all([
          page.waitForResponse(r => r.url() === origin + "/api/gpu/starter-install?pack=video"),
          card.getByText(/Set up video · 4\.45 GB/).click(),
        ]);
        const inventory = await response.json();
        assert.equal(inventory.total, 4446011446);
        const title = card.getByRole("heading", { name: "Wan 2.1 Compact" });
        await title.waitFor();
        assert(await card.evaluate(el => el.scrollWidth <= el.clientWidth + 1));
        await title.evaluate(el => el.scrollIntoView({ block: "center", behavior: "instant" }));
        await shot("installer");
        await card.getByRole("button", { name: "Check video setup" }).click();
        const dialog = page.getByRole("dialog").last();
        await dialog.getByText(/Wan 2.1 Compact/).first().waitFor();
        await shot("plan");
        await page.keyboard.press("Escape");
        await dialog.waitFor({ state: "hidden" });
        await card.getByRole("link", { name: "Open Video" }).click();
        await page.waitForURL(origin + "/video?model=oss-wan21-compact");
        await page.getByRole("button", { name: /^Model: Wan 2.1 Compact/ }).first().waitFor();
        const prompt = page.getByRole("textbox", { name: "Prompt", exact: true }).first();
        const motion = "Blue pennants sway in a coastal breeze";
        await prompt.fill(motion);
        const settings = page.getByRole("button", { name: /^Settings:/ }).first();
        assert.match(await settings.getAttribute("aria-label"), /16:9, 3s/);
        await settings.click();
        const duration = page.getByRole("radiogroup", { name: "Duration" });
        await duration.getByRole("radio", { name: "5s", exact: true }).click();
        await page.keyboard.press("Escape");
        await page.waitForTimeout(680);
        assert.match(await settings.getAttribute("aria-label"), /16:9, 5s/);
        await shot("studio");
        await page.reload({ waitUntil: "domcontentloaded" });
        await prompt.waitFor();
        await page.waitForFunction(s => [...document.querySelectorAll('textarea, [contenteditable="true"]')].some(el => (el.value || el.textContent).includes(s)), motion);
        await page.getByRole("button", { name: /^Settings: 16:9, 5s/ }).first().waitFor();
        assert.match(await settings.getAttribute("aria-label"), /16:9, 5s/);
        results.push({ width, bytes: inventory.total, seconds: 5, restored: true });
      } catch (error) {
        await shot("failed");
        console.error((await page.locator("body").innerText()).slice(-510), errors);
        throw error;
      } finally {
        await page.close();
      }
    }
    assert.deepEqual(errors, []);
    writeFileSync(file("evidence.json"), JSON.stringify(results, null, 2) + "\n");
  } finally {
    await browser.close();
  }
}
const rows = JSON.parse(readFileSync(file("evidence.json")));
assert.deepEqual(rows.map(x=>x.width), widths);
for (const row of rows) {
  assert.equal(row.bytes, 4446011446);
  assert.equal(row.seconds, 5);
  assert(row.restored);
  for (const name of ["installer","plan","studio"]) assert(statSync(file(row.width + "-" + name + ".png")).size > 7000);
}
console.log("Verified the compact pack, model setup and Video studio at both widths.");
