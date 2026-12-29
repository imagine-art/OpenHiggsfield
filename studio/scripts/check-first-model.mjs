// Run on an isolated private, non-demo server with a real loopback ComfyUI.
// No install, file download or generation requests are allowed during this check.
import assert from "node:assert/strict";
import { mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright-core";

const file = (name) => join("coverage/first-model", name);
const [port] = process.argv.slice(2);
const sizes = [[390, 844], [1440, 960]];
function verify() {
  const result = JSON.parse(readFileSync(file("evidence.json")));
  assert.deepEqual(result.widths, sizes.map(([width]) => width));
  assert.equal(result.mode, "off");
  assert.equal(result.checked, true);
  assert(result.manual.includes("OpenRAIL++") && result.manual.includes("Apache-2.0"));
  assert(result.auto.includes("Z-Image Turbo") && result.auto.includes("Apache-2.0"));
  assert(!result.auto.includes("SDXL"));
  assert(result.manual.includes("Compact · 12.2 GB") || result.manual.includes("Ready to use"));
  assert(result.auto.includes("12.2 GB") || result.auto.includes("Ready to use"));
  assert.equal(result.blockedPosts, 0);
  for (const [width] of sizes) for (const id of ["ask", "best", "manual", "browser"]) {
    assert(statSync(file(width + "-" + id + ".png")).size > 1000);
  }
  console.log("Passed · first run, live local device check, both model choices and browser fallback");
}
if (port) {
  assert(/^\d{1,5}$/.test(port));
  const origin = "http://127.0.0.1:" + port;
  mkdirSync(file(""), { recursive: true });
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  const page = await browser.newPage({ serviceWorkers: "block", viewport: { width: 1440, height: 960 } });
  const blockedPosts = [];
  const errors = [];
  try {
    page.setDefaultTimeout(60000);
    page.on("pageerror", (e) => errors.push(e.message.slice(0, 150)));
    await page.route("**/*", (route) => {
      const req = route.request(), url = new URL(req.url());
      if (url.origin !== origin) return route.abort();
      if (req.method() !== "GET" && url.pathname !== "/api/gpu/check") {
        blockedPosts.push(url.pathname);
        return route.abort();
      }
      return route.continue();
    });
    const { demoMode: mode } = await (await page.request.get(origin + "/api/status")).json();
    assert.equal(mode, "off");
    await page.goto(origin + "/", { waitUntil: "domcontentloaded" });
    const card = page.locator('section[aria-labelledby="first-model-title"]');
    const capture = async (id) => {
      for (const [width, height] of sizes) {
        await page.setViewportSize({ width, height });
        await page.evaluate(() => document.fonts.ready);
        await page.waitForTimeout(350);
        assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "Horizontal overflow " + width);
        if (id !== "browser") {
          assert(await card.evaluate((el) => el.scrollWidth <= el.clientWidth + 1), "Card overflow");
          await card.evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));
        }
        await page.screenshot({ path: file(width + "-" + id + ".png"), animations: "disabled" });
      }
    };
    const automatic = card.getByRole("button", { name: "Best model for my computer" });
    await automatic.waitFor();
    await capture("ask");
    const [check] = await Promise.all([
      page.waitForResponse((r) => r.url() === origin + "/api/gpu/check" && r.ok()),
      automatic.click(),
    ]);
    assert.equal(await check.finished(), null);
    await card.getByRole("heading", { name: "Z-Image Turbo" }).waitFor();
    await card.getByText(/12\.2 GB|Ready to use/).first().waitFor();
    const auto = await card.innerText();
    await capture("best");
    await card.getByRole("button", { name: "Choose another model" }).click();
    await card.getByText(/OpenRAIL\+\+/).first().waitFor();
    await capture("manual");
    const manual = await card.innerText();
    await card.getByRole("link", { name: /Pixel art in your browser/ }).click();
    await page.waitForURL("**/image/pixel-art");
    await page.getByLabel("Describe one object").fill("Red lantern");
    await page.getByRole("button", { name: "Draw sprite" }).waitFor();
    await capture("browser");
    assert.deepEqual(errors, []);
    assert.deepEqual(blockedPosts, []);
    writeFileSync(file("evidence.json"), JSON.stringify({ widths: sizes.map(([w]) => w), checked: check.ok(), mode, auto, manual, blockedPosts: blockedPosts.length }, null, 2) + "\n");
  } catch (error) {
    await page.screenshot({ path: file("failure.png"), animations: "disabled" });
    console.error((await page.locator('section[aria-labelledby="first-model-title"]').allInnerTexts()).join(" ").slice(0, 650));
    console.error(errors, blockedPosts);
    throw error;
  } finally {
    await browser.close();
  }
}
verify();
