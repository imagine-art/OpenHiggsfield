// Use an empty, disposable data directory. This creates a local edit and library assets.
// CHROMIUM_PATH=/path/to/chrome node scripts/check-studio-flows.mjs [port]
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { chromium } from "playwright-core";

const port = process.argv[2] ?? "3000";
if (!/^\d+$/.test(port)) throw new Error("Expected a loopback port number.");
const origin = "http://127.0.0.1:" + port;
const status = await fetch(origin + "/api/status", { redirect: "error" });
assert.equal((await status.json()).demoMode, "on", "Use FUOBE_DEMO_MODE=on with disposable local data");
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });

async function editMovie(page) {
  await page.goto(origin + "/editor");
  const button = name => page.getByRole("button", { name, exact: typeof name === "string" });
  await page.locator("input[type=file][multiple]").first().setInputFiles([
    "public/samples/demo-landscape.mp4", "public/samples/demo-square.mp4",
  ]);
  await button(/^Transition 1/).click();
  await page.getByLabel("Transition", { exact: true }).selectOption("fade");
  await page.keyboard.press("Escape");
  await button("Add caption").click();
  await page.getByLabel("Caption text").fill("Two angles");
  await page.waitForTimeout(2200);
  await page.reload();
  await button(/Transition 1 .*Cross-fade/).waitFor();
  await page.getByText("Two angles", { exact: true }).first().waitFor();
  const [download, upload] = await Promise.all([
    page.waitForEvent("download", { timeout: 120000 }),
    page.waitForResponse(r => r.url() === origin + "/api/uploads" && r.request().method() === "POST", { timeout: 120000 }),
    button("Export MP4").click(),
  ]);
  assert.ok(upload.ok(), "Saving MP4 to Library failed");
  const bytes = await readFile(await download.path());
  assert.equal(bytes.toString("ascii", 4, 8), "ftyp");
  const asset = await upload.json();
  const url = asset.url ?? asset.asset?.url;
  assert.ok(url?.startsWith("/api/files/"));
  const saved = await page.request.get(origin + url, { maxRedirects: 0 });
  assert.ok(saved.ok());
  assert.ok((await saved.body()).equals(bytes), "Export and Library bytes differ");
  const dimensions = await page.evaluate(src => new Promise((resolve, reject) => {
    const video = document.createElement("video");
    video.onloadeddata = () => resolve([video.videoWidth, video.videoHeight, video.duration]);
    video.onerror = () => reject(new Error("Export did not decode"));
    video.src = src;
  }), url);
  assert.deepEqual(dimensions.slice(0, 2), [1920, 1080]);
  assert.ok(dimensions[2] > 0);
  console.log("Saved, reopened and decoded MP4", dimensions, bytes.length, "bytes");
}

async function openColab(page) {
  // Stand in for the notebook launch button without creating a pairing secret.
  await page.route(origin + "/test-launch", r => r.fulfill({
    contentType: "text/html",
    body: '<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><button onclick="window.open(this.dataset.path)">Launch</button>',
  }));
  await page.goto(origin + "/test-launch");
  for (const route of ["image", "video", "upscale"]) {
    const launch = page.getByRole("button", { name: "Launch" });
    await launch.evaluate((button, route) => { button.dataset.path = "/" + route + "#colab"; }, route);
    const [panel] = await Promise.all([page.waitForEvent("popup"), launch.click()]);
    try {
      const dialog = panel.getByRole("dialog", { name: /Google Colab/ });
      await dialog.getByLabel("Colab pairing code").waitFor({ timeout: 15000 });
      assert.equal(await panel.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0);
      const bounds = await dialog.boundingBox();
      assert.ok(bounds.x >= 0 && bounds.x + bounds.width <= panel.viewportSize().width);
      await panel.keyboard.press("Escape");
      await dialog.waitFor({ state: "hidden" });
      await panel.getByRole("button", { name: "Colab", exact: true }).click();
      await dialog.waitFor();
    } finally {
      await panel.close();
    }
  }
  console.log("Opened the three matching Colab panels from a simulated notebook.");
}

async function reviewPrice(page) {
  // Exercise the real composer. Every estimate and final submission stays in Playwright.
  const sent = [];
  await page.route("**/api/status", async r => {
    const data = await (await r.fetch()).json();
    Object.assign(data, { demoMode: "off", engineMode: "cloud", cloudProvider: "auto" });
    data.providers.fal.configured = data.providers.replicate.configured = data.providers.imagineart.configured = true;
    await r.fulfill({ json: data });
  });
  await page.route("**/api/generations*", async r => {
    if (r.request().method() !== "POST") return r.continue();
    const { prefer, modelId } = r.request().postDataJSON();
    if (new URL(r.request().url()).searchParams.get("preview") !== "1") {
      sent.push(prefer);
      return r.fulfill({ status: 409, json: { error: "Test submission intercepted" } });
    }
    return r.fulfill({ json: { providerId: prefer, route: { provider: prefer }, modelId,
      modelName: "Test model", outputs: 1, costUsd: { fal: 0.07, replicate: 0.09, imagineart: 0.05 }[prefer] } });
  });
  await page.goto(origin + "/image");
  await page.getByRole("textbox", { name: "Prompt" }).fill("A paper kite");
  const generate = page.getByRole("button", { name: /^Generate/ }).first();
  await generate.click();
  const review = page.getByRole("dialog", { name: "Review paid run" });
  await review.getByText(/0\.07/).waitFor();
  await review.getByText(/0\.09/).waitFor();
  await review.getByText(/0\.05/).waitFor();
  await review.getByRole("button", { name: "Cancel" }).click();
  await review.waitFor({ state: "hidden" });
  assert.deepEqual(sent, []);
  const expected = [];
  for (const [id, name] of [["replicate", "Replicate"], ["fal", "fal.ai"], ["imagineart", "ImagineArt"]]) {
    await generate.click();
    const intercepted = page.waitForResponse(r => r.request().method() === "POST" && r.status() === 409 &&
      new URL(r.url()).pathname === "/api/generations");
    await review.getByRole("button", { name: "Run on " + name, exact: true }).click();
    await intercepted;
    await review.waitFor({ state: "hidden" });
    expected.push(id);
    assert.deepEqual(sent, expected);
  }
  console.log("Cancel sent nothing. All three simulated submissions stayed with the chosen provider.");
}

try {
  for (const [width, height] of [[375, 812], [1440, 900]]) {
    const context = await browser.newContext({
      viewport: { width, height }, isMobile: width === 375, hasTouch: width === 375,
      reducedMotion: "reduce", serviceWorkers: "block",
    });
    await context.route("**/*", r => new URL(r.request().url()).origin === origin ? r.continue() : r.abort());
    for (const task of [editMovie, openColab, reviewPrice]) {
      console.log(width, task.name);
      const page = await context.newPage();
      const errors = [];
      page.on("pageerror", error => errors.push(error.message));
      page.setDefaultTimeout(15000);
      try {
        await task(page);
        assert.deepEqual(errors, []);
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0);
      } catch (error) {
        console.error(await page.locator("body").innerText().then(t => t.slice(-320)));
        throw error;
      } finally {
        await page.close();
      }
    }
    await context.close();
  }
} finally {
  await browser.close();
}
