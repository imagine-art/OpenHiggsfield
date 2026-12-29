// Use a disposable demo server. Intercept the GPU reports in the browser and block submissions.
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { chromium } from "playwright-core";

const port = process.argv[2] ?? "3000";
assert.match(port, /^\d+$/);
const origin = "http://127.0.0.1:" + port;
const status = await fetch(origin + "/api/status", { redirect: "error" });
assert.equal((await status.json()).demoMode, "on", "Use a private demo with an empty data directory.");
const out = "coverage/local-image";
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });

async function exercise(width, height) {
  const context = await browser.newContext({
    viewport: { width, height }, reducedMotion: "reduce", isMobile: width < 768,
    hasTouch: width < 1000, serviceWorkers: "block",
  });
  context.setDefaultTimeout(10000);
  const errors = [];
  let installed = false;
  const checkedAt = Date.now();
  const ref = "oss-sdxl#t2i";
  const page = await context.newPage();
  page.on("pageerror", e => errors.push(e.message));
  await context.route("**/*", async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin !== origin) return route.abort();
    if (request.method() !== "GET") {
      if (/generations|estimate|provider|install|download|upload/.test(url.pathname)) errors.push("Unexpected request " + url.pathname);
      return route.abort();
    }
    if (url.pathname === "/api/gpu/readiness") return route.fulfill({ json: {
      connected: true, target: "install", checkedAt,
      report: { checkedAt, studios: [], warnings: [], summary: { files: { have: Number(installed), of: 1 } } },
    } });
    if (url.pathname === "/api/gpu/badges") return route.fulfill({ json: {
      connected: true, checkedAt, models: { [ref]: installed ? ["r", 0, 0, 0] : ["a", 1, 69, 0] }, presets: {},
    } });
    if (url.pathname === "/api/gpu/plan") {
      if (url.searchParams.get("ref") !== "model:" + ref) errors.push("Wrong setup target");
      return route.fulfill({ status: 409, json: { error: "Test plan reached" } });
    }
    return route.continue();
  });

  async function capture(id) {
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(220);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0, id);
    await page.screenshot({ path: out + "/" + width + "-" + id + ".png", animations: "disabled" });
  }
  async function localSettings() {
    await page.goto(origin + "/settings");
    await page.getByRole("button", { name: /This computer Run your own/ }).click();
    await page.waitForTimeout(640);
    const disclosure = page.locator("details").filter({ hasText: "Manual SDXL setup" }).first();
    await disclosure.locator("summary").waitFor();
    if (!(await disclosure.evaluate((el) => el.open))) await disclosure.locator("summary").click();
    await disclosure.getByText(/OpenRAIL/).waitFor();
  }
  async function selected(id) {
    const composer = page.locator("[data-composer]:visible").first();
    await composer.getByText("SDXL", { exact: true }).filter({ visible: true }).first().waitFor();
    await capture(id);
    assert.match(await composer.innerText(), /SDXL/);
    assert.doesNotMatch(await composer.innerText(), /Nano Banana/);
    assert.equal(new URL(page.url()).searchParams.get("model"), "oss-sdxl");
  }
  try {
    await localSettings();
    const setup = page.getByRole("button", { name: "Set up SDXL" });
    await setup.waitFor();
    await setup.evaluate(el => el.scrollIntoView({ block: "center", behavior: "instant" }));
    await capture("download");
    await setup.click();
    await page.getByRole("dialog").getByText("Test plan reached").waitFor();
    installed = true;
    await localSettings();
    const open = page.getByRole("link", { name: "Open SDXL in Image" });
    await open.waitFor();
    await open.evaluate(el => el.scrollIntoView({ block: "center", behavior: "instant" }));
    await capture("ready");
    await open.click();
    await selected("from-settings");
    await page.goto(origin + "/image?model=oss-sdxl&prompt=Blue%20sky");
    await selected("direct");
    await page.locator("[data-composer]:visible").getByText("Blue sky").first().waitFor();
    assert.deepEqual(errors, []);
    console.log(width, "setup plan, explicit selection, direct link and prompt passed");
  } catch (e) {
    await page.screenshot({ path: out + "/" + width + "-failure.png" });
    console.error(errors);
    throw e;
  } finally {
    await context.close();
  }
}

try {
  for (const [width, height] of [[375, 812], [390, 844], [768, 1024], [1440, 900]]) await exercise(width, height);
} finally {
  await browser.close();
}
