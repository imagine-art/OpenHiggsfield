// Only GPU inspection can leave the browser, to the isolated studio. No installs or inference.
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { chromium } from "playwright-core";
import { disposableStudio } from "./disposable-studio.mjs";
import { evidence, widths } from "./studio-route-evidence.mjs";

const out = "coverage/gpu-guide";
const scenes = ["start", "setup", "failed", "recommended", "choose", "colab", "restored", "key", "settings"];
const proof = await evidence(out, (f, width) => {
  assert.deepEqual(f.errors, []);
  assert.deepEqual(f.scenes, scenes);
  assert.ok(f.checked >= 2 && f.failed && f.licences && f.remembered && f.recommended);
  assert.equal(f.colab, "/settings#colab");
  assert.equal(f.cloud, "/settings#engine");
  assert.equal(f.opened, "#engine");
  const [left, top, size, height] = f.heading;
  assert.ok(left >= 0 && left + size <= width + 1 && top < 620 && height > 43);
  return scenes.map(s => width + "-" + s);
});

const { origin, local } = await disposableStudio();
assert.equal((await local("/api/status")).engineMode, "open");
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ["--disable-background-networking"] });
try {
  for (const [width, height] of widths) {
    const page = await browser.newPage({ viewport: { width, height }, hasTouch: width === 390, reducedMotion: "reduce", serviceWorkers: "block" });
    page.setDefaultTimeout(22000);
    const f = { errors: [], checked: 0, failed: false, scenes: [] };
    page.on("pageerror", err => f.errors.push(err.name));
    page.on("response", response => {
      if (response.url() === origin + "/api/gpu/check" && response.ok()) f.checked++;
    });
    await page.route("**/*", route => {
      const req = route.request(), url = new URL(req.url());
      if (url.origin !== origin) return route.abort();
      if (["GET", "HEAD"].includes(req.method())) return route.continue();
      if (req.method() === "POST" && url.pathname === "/api/gpu/check" && !req.postData()) {
        if (!f.failed) {
          f.failed = true;
          return route.fulfill({ status: 503, json: { error: "Local inspection unavailable" } });
        }
        return route.continue();
      }
      if (/gpu|generations|settings|uploads/.test(url.pathname)) f.errors.push("Unexpected write");
      return route.fulfill({ status: 403, json: { error: "No writes" } });
    });
    const setup = page.locator("#setup");
    const capture = async scene => {
      await page.evaluate(() => document.fonts.ready);
      if (!["start", "settings"].includes(scene)) await setup.evaluate(el => el.scrollIntoView({ block: "start", behavior: "instant" }));
      await page.waitForTimeout(220);
      await page.screenshot({ path: out + "/" + width + "-" + scene + ".png", animations: "disabled" });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width, scene);
      f.scenes.push(scene);
      console.log(width, scene);
    };
    const button = name => setup.getByRole("button", { name, exact: true });
    try {
      await page.goto(origin + "/gpu");
      await button("Best model for my computer").waitFor();
      await capture("start");
      f.heading = await page.locator("main h1").evaluate(el => {
        const { x, y, width, height } = el.getBoundingClientRect();
        return [x, y, width, height, parseFloat(getComputedStyle(el).fontSize)].map(Math.round);
      });
      await page.locator('main a[href="#setup"]').click();
      await capture("setup");
      await button("Best model for my computer").click();
      await button("Check again").waitFor();
      await capture("failed");
      await button("Check again").click();
      await setup.getByRole("heading", { name: "Z-Image Turbo" }).first().waitFor();
      f.recommended = true;
      await capture("recommended");
      await button("Back").click();
      await button("Choose a model").click();
      await setup.getByText(/OpenRAIL/).first().waitFor();
      f.licences = true;
      await capture("choose");
      await button("Google Colab").click();
      const link = setup.locator('a[href="/settings#colab"]');
      await link.waitFor();
      f.colab = await link.getAttribute("href");
      await capture("colab");
      await page.reload();
      await link.waitFor();
      f.remembered = await button("Google Colab").getAttribute("aria-pressed") === "true";
      await capture("restored");
      await button("My API key").click();
      const engine = setup.locator('a[href="/settings#engine"]');
      await engine.waitFor();
      f.cloud = await engine.getAttribute("href");
      await capture("key");
      await engine.click();
      await page.waitForURL(url => url.pathname === "/settings" && url.hash === "#engine");
      await page.locator("#engine").waitFor();
      f.opened = new URL(page.url()).hash;
      await capture("settings");
      await proof.record(width, f);
    } catch (error) {
      await page.screenshot({ path: out + "/failure.png", animations: "disabled" }).catch(() => {});
      console.warn("Failed at", width, f);
      throw error;
    } finally { await page.close(); }
  }
  await proof.save();
} finally { await browser.close(); }
