// Private installation, local notes only. There is no message delivery or provider traffic.
import assert from "node:assert/strict";
import { mkdir, readFile } from "node:fs/promises";
import { chromium } from "playwright-core";
import { disposableStudio } from "./disposable-studio.mjs";
import { evidence, widths } from "./studio-route-evidence.mjs";

const out = "coverage/service-info";
const routes = {
  "about": "/about",
  "contact": "/contact",
  "partners": "/creator-partnership-program",
  "enterprise": "/enterprise",
  "grants": "/grants",
  "pricing": "/pricing",
  "team": "/team-plan",
  "trust": "/trust",
  "referrals": "/affiliate/terms-of-use-agreement",
  "cookies": "/cookie-notice",
  "privacy": "/privacy-policy",
  "terms": "/terms-of-use-agreement"
};
const forms = ["partners", "contact", "grants"];
const estimates = ["pricing", "team"];
const policies = ["privacy", "terms", "cookies", "referrals"];
async function note(width, id) {
  const text = await readFile(out + "/" + width + "-" + id + ".txt", "utf8");
  assert.ok(text.includes("River study") && text.includes("Night scene") && text.includes("Three camera angles"));
}
if (process.argv.length === 2) for (const [width] of widths) for (const id of forms) await note(width, id);
const proof = await evidence(out, (f, width) => {
  assert.deepEqual(f.errors, []);
  assert.deepEqual(f.forms.sort(), [...forms].sort());
  assert.deepEqual(f.estimates.sort(), [...estimates].sort());
  assert.deepEqual(f.policies.sort(), [...policies].sort());
  assert.ok(f.owner && f.terms);
  for (const key of Object.keys(routes)) {
    assert.ok(f.scenes.includes(key));
    const [x, y, w, h] = f.boxes[key];
    assert.ok(x >= 0 && y > 0 && y < 600 && w > 120 && x + w <= width + 1 && h >= 25, key);
  }
  assert.equal(f.scenes.length, Object.keys(routes).length + forms.length + estimates.length);
  return f.scenes.map(s => width + "-" + s);
});
const { origin } = await disposableStudio();
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ["--disable-background-networking"] });
try {
  for (const [width, height] of widths) {
    const page = await browser.newPage({ viewport: { width, height }, hasTouch: width === 390, reducedMotion: "reduce", serviceWorkers: "block", acceptDownloads: true });
    page.setDefaultTimeout(8500);
    const f = { errors: [], scenes: [], boxes: {}, forms: [], policies: [], estimates: [] };
    page.on("pageerror", err => f.errors.push(err.name));
    await page.route("**/*", route => {
      const req = route.request();
      if (new URL(req.url()).origin !== origin) return route.abort();
      if (["GET", "HEAD"].includes(req.method())) return route.continue();
      if (/message|contact|provider|account|generations/.test(req.url())) f.errors.push("Write");
      return route.fulfill({ status: 403, json: { error: "No writes" } });
    });
    const capture = async scene => {
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(160);
      f.boxes[scene] = await page.getByRole("main").locator("h1").first().evaluate(el => {
        const { x, y, width, height } = el.getBoundingClientRect();
        return [x, y, width, height, parseFloat(getComputedStyle(el).fontSize)].map(Math.round);
      });
      await page.screenshot({ path: out + "/" + width + "-" + scene + ".png", animations: "disabled" });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width, scene);
      f.scenes.push(scene);
      console.log(width, scene);
    };
    try {
      for (const [id, path] of Object.entries(routes)) {
        const response = await page.goto(origin + path, { waitUntil: "load" });
        assert.equal(response.status(), 200, path);
        const main = page.getByRole("main");
        await main.locator("h1").first().waitFor();
        await capture(id);
        if (forms.includes(id)) {
          const fields = main.locator("textarea");
          const save = main.getByRole("button", { name: "Save note" });
          assert.ok(await save.isDisabled());
          for (const [i, value] of ["River study", "Night scene", "Three camera angles"].entries()) await fields.nth(i).fill(value);
          await save.scrollIntoViewIfNeeded();
          await capture(id + "-note");
          const [download] = await Promise.all([page.waitForEvent("download"), save.click()]);
          await download.saveAs(out + "/" + width + "-" + id + ".txt");
          await note(width, id);
          f.forms.push(id);
        }
        if (estimates.includes(id)) {
          await main.getByLabel("Runs per month").fill("10");
          await main.getByLabel("Price per run").fill("-3");
          const output = main.locator("output");
          await main.getByText(/nonnegative prices/).waitFor();
          await main.getByLabel("Price per run").fill("0.15");
          await main.getByLabel("Other monthly costs").fill("8");
          assert.equal(await output.innerText(), "$9.50 per month");
          await output.scrollIntoViewIfNeeded();
          await capture(id + "-cost");
          await main.getByRole("button", { name: "Clear estimate" }).click();
          assert.equal(await main.getByLabel("Price per run").inputValue(), "");
          f.estimates.push(id);
        }
        if (policies.includes(id)) {
          const article = main.locator("article");
          assert.ok(await article.locator("section[id]").count() >= 5);
          if (id === "privacy") f.owner = (await article.innerText()).includes("excludes the studio owner");
          if (id === "terms") f.terms = (await article.innerText()).includes("Ownership and commercial permissions can vary");
          const link = main.locator("aside nav a").last();
          if (width === 390) await main.locator("details summary").first().click();
          const nav = width === 390 ? main.locator("details nav a").last() : link;
          const hash = await nav.getAttribute("href");
          await nav.click();
          await page.waitForURL(u => u.hash === hash);
          f.policies.push(id);
        }
      }
      await proof.record(width, f);
    } catch (error) {
      await page.screenshot({ path: out + "/failure.png", animations: "disabled" }).catch(() => {});
      console.warn("Failed at", width, f);
      throw error;
    } finally { await page.close(); }
  }
  await proof.save();
} finally { await browser.close(); }
