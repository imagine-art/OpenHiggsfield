// Run the real screen only on a private loopback server, with the original local files supplied.
// node scripts/check-pixel-art.mjs --run PORT --models DIR --runtime DIR
// --ui PORT checks layout only. Without arguments verify the artifact offline.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright-core";
import sharp from "sharp";
import { paletteFile, spriteModel, steps, vocabFile } from "../src/lib/pixel-art.ts";
import { RUNTIME } from "../src/components/audio-tools/voice/model-runtime.js";

const [mode, port, flag, directory, runtimeFlag, runtime, ...extra] = process.argv.slice(2);
const output = (name) => join("coverage/local-image", name);
const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");
const caption = "Green cactus in a red clay pot";
const seed = 42;
const model = "AnticPan/mini-pixel-art L-P1";
const specs = [spriteModel.files.wasm, paletteFile, vocabFile, RUNTIME.lib, RUNTIME.wasm];

async function verifyImage(source) {
  const { info, data } = await sharp(source).raw().toBuffer({ resolveWithObject: true });
  assert.equal(info.width, 16);
  assert.equal(info.height, 16);
  assert.equal(info.channels, 4);
  const colors = new Set();
  for (let p = 0; p < data.length; p += 4) colors.add(data.readUInt32BE(p));
  assert(colors.has(0) && colors.size >= 6, "Expected a visible multicolor sprite with transparent pixels");
}

async function check() {
  const image = readFileSync(output("sprite.png"));
  const proof = JSON.parse(readFileSync(output("evidence.json")));
  assert.equal(proof.mode, "browser-wasm");
  assert.equal(proof.model, model);
  assert.equal(proof.seed, seed);
  assert.equal(proof.caption, caption);
  assert.equal(proof.steps, steps);
  assert.deepEqual(proof.files, specs.map((s) => s.sha256));
  assert(proof.seconds > 0);
  assert.equal(proof.image, digest(image));
  assert.equal(proof.library, proof.image);
  await verifyImage(image);
  for (const name of ["1440-sprite.png", "390-sprite.png", "library.png"]) assert(statSync(output(name)).size > 1000);
  console.log(model, proof.seconds, "seconds, PNG matches Library", proof.image);
}

async function layout(page, label) {
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 960 });
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(300);
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "Horizontal overflow");
    const draw = page.getByRole("button", { name: "Draw sprite" });
    const box = await draw.boundingBox();
    assert(box?.width > 100 && box.x >= 0 && box.x + box.width <= width);
    await page.screenshot({ path: output(`${width}-${label}.png`), fullPage: true, animations: "disabled" });
  }
}

async function run() {
  assert(/^\d+$/.test(port) && Number(port) > 0 && Number(port) < 65536);
  assert(mode === "--ui" || (mode === "--run" && flag === "--models" && directory && runtimeFlag === "--runtime" && runtime && !extra.length));
  const origin = "http://127.0.0.1:" + port;
  mkdirSync(output(""), { recursive: true });
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ["--disable-background-networking"] });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 960 }, serviceWorkers: "block" });
    await page.route("**/*", (route) => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
    page.on("pageerror", (e) => console.error(e.message.slice(0, 240)));
    page.on("console", (e) => { if (e.type() === "error") console.error(e.text().slice(0, 240)); });
    const status = await (await page.request.get(origin + "/api/status")).json();
    assert.equal(status.demoMode, "off", "Use a non-demo test studio");
    await page.goto(origin + "/image", { waitUntil: "domcontentloaded", timeout: 120000 });
    await page.locator('a[href="/image/pixel-art"]').first().click();
    await page.waitForURL("**/image/pixel-art");
    const prompt = page.getByLabel("Describe one object");
    await prompt.fill(caption);
    await page.getByLabel("Seed", { exact: true }).fill(String(seed));
    await layout(page, "before");
    if (mode === "--ui") return;
    const files = specs.map((s, i) => join(i < 3 ? directory : runtime, s.url.split("/").at(-1)));
    const hashes = files.map((name) => digest(readFileSync(name)));
    assert.deepEqual(hashes, specs.map((s) => s.sha256));
    await page.locator("details").filter({ hasText: "Use local files" }).locator("summary").click();
    await page.getByLabel("Local pixel art files").setInputFiles(files);
    await page.getByText(/All files local/).waitFor();
    await page.locator("details").filter({ hasText: "Use local files" }).locator("summary").click();
    assert.equal(await prompt.inputValue(), caption);
    const start = performance.now();
    await page.getByRole("button", { name: "Draw sprite" }).click();
    const sprite = page.getByAltText(caption, { exact: true });
    await sprite.or(page.locator('form [role="alert"]')).first().waitFor({ timeout: 180000 });
    assert(await sprite.isVisible(), await page.locator('form [role="alert"]').allTextContents().then((e) => e.join(" ")));
    const seconds = Math.round(performance.now() - start) / 1000;
    await layout(page, "sprite");
    const [download] = await Promise.all([page.waitForEvent("download"), page.locator('a[download^="sprite-"]').click()]);
    const image = readFileSync(await download.path());
    await verifyImage(image);
    await download.saveAs(output("sprite.png"));
    const [response] = await Promise.all([
      page.waitForResponse((r) => r.url() === origin + "/api/uploads" && r.request().method() === "POST"),
      page.getByRole("button", { name: "Save to Library" }).click(),
    ]);
    assert(response.ok(), "The Library rejected the image");
    const saved = await response.json();
    const url = new URL(saved.url, origin);
    assert.equal(url.origin, origin);
    const library = await (await page.request.get(url.href)).body();
    assert.deepEqual(library, image);
    await page.getByRole("link", { name: "Open Library", exact: true }).click();
    await page.waitForURL(/\/library\?tab=uploads/);
    await page.locator("img").filter({ visible: true }).first().waitFor();
    await page.waitForFunction((id) => [...document.images].some((i) => i.src.includes(id) && i.complete && i.naturalWidth > 0), saved.id);
    await page.locator(`img[src*="${saved.id}"]`).first().click();
    await page.waitForTimeout(800);
    await page.screenshot({ path: output("library.png"), animations: "disabled" });
    const proof = { mode: "browser-wasm", caption, seed, steps, model, licence: "MIT", seconds, files: hashes, image: digest(image), library: digest(library) };
    writeFileSync(output("evidence.json"), JSON.stringify(proof, null, 2) + "\n");
  } finally {
    await browser.close();
  }
}

if (mode) await run();
if (mode !== "--ui") await check();
