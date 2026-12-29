// Replay against a disposable, self-hosted owner build with demo mode off.
import assert from "node:assert/strict";
import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "playwright-core";
import sharp from "sharp";

const [command, port, ...extra] = process.argv.slice(2);
const origin = "http://127.0.0.1:" + port;
const output = key => join(process.env.FILM_REVIEW || "coverage/film-launch", key);
const widths = [1440, 390];
const shots = ["hero", "gallery", "dialog", "invalid", "sample", "image", "reference", "edit"];
const shape = w => w === 1440 ? "21:9" : "9:16";
const text = "Violet sunrise over a cliff & a single sail + a morning breeze";

async function exercise(browser, width) {
  const phone = width === 390;
  const page = await browser.newPage({
    viewport: { width, height: phone ? 844 : 960 }, serviceWorkers: "block",
    isMobile: phone, hasTouch: phone, reducedMotion: "reduce",
  });
  const name = "film-study-" + width + ".png";
  const errors = [];
  let asset;
  page.setDefaultTimeout(15000);
  page.on("pageerror", (error) => errors.push(error.message));
  await page.context().route("**/*", async route => {
    const req = route.request(), url = new URL(req.url());
    if (url.origin !== origin) return route.abort();
    if (["GET", "HEAD"].includes(req.method())) return route.continue();
    if (!asset && req.method() === "POST" && url.pathname === "/api/uploads" &&
        req.headers()["x-file-name"] === name && req.headers()["content-type"] === "image/png") {
      const response = await route.fetch({ maxRedirects: 0 });
      if (response.ok()) {
        const file = await response.json();
        if (file.kind === "image" && file.source === "upload" && file.name === name &&
            /^[\w-]+$/.test(file.id) && file.url.startsWith("/api/files/uploads/")) asset = file;
        else errors.push("Unexpected upload");
      }
      return route.fulfill({ response });
    }
    if (/generation|provider|uploads|jobs|shares/.test(url.pathname)) errors.push(url.pathname);
    return route.abort();
  });
  const start = page.getByRole("button", { name: "Set up a shot" });
  const dialog = page.getByRole("dialog", { name: "Set up a shot" });
  const submit = dialog.getByRole("button", { name: "Open in Image" });
  const prompt = dialog.getByRole("textbox", { name: "Shot description" });
  const go = async () => {
    const response = await page.goto(origin + "/soul-cinema", { waitUntil: "domcontentloaded" });
    assert.equal(response.status(), 200);
    await start.waitFor();
    await page.evaluate(() => document.fonts.ready);
  };
  const shot = async key => {
    await page.waitForTimeout(320);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth &&
      [...document.querySelectorAll("[role=dialog]")].every(el => el.scrollWidth <= el.clientWidth + 1)), "Overflow in " + key);
    await page.screenshot({ path: output(width + "-" + key + ".png") });
  };
  const check = async (mode, expected) => {
    await page.waitForURL(url => url.pathname === "/" + mode);
    const query = new URL(page.url()).searchParams;
    assert.equal(query.has("go"), false);
    assert.equal(query.get("prompt"), expected);
    const editing = mode === "edit";
    const model = query.get("model");
    assert.equal(model, editing ? "oss-qwen-edit" : "fuobe-soul-cinema");
    assert.equal(query.get("image"), editing ? asset.url : null);
    assert.equal(query.get("aspect"), editing ? null : shape(width));
    const composer = page.locator("[data-composer]:visible").first();
    const modelChip = composer.getByRole("button", { name: /^Model:/ }).first();
    await modelChip.waitFor();
    await page.waitForFunction(value => [...document.querySelectorAll("[data-composer] textarea")].some(el => el.value === value), expected);
    const label = await modelChip.getAttribute("aria-label");
    assert.match(label, editing ? /Qwen.*Edit/i : /Film portrait/i);
    if (editing) await composer.locator("img[src*='" + asset.url + "']").first().waitFor();
    await shot(mode);
    return label;
  };
  try {
    await go();
    await shot("hero");
    const bounds = await page.locator("[role=main] section").first().boundingBox();
    const header = await page.getByRole("banner").first().boundingBox();
    const title = await page.locator("h1").boundingBox();
    assert.deepEqual(await page.locator("[role=main] a").evaluateAll(nodes => nodes.map(el => el.getAttribute("href"))), ["/cinema", "/storyboard", "/video"]);
    await start.click();
    await shot("dialog");
    await submit.click();
    await dialog.getByRole("alert").waitFor();
    await shot("invalid");
    await page.keyboard.press("Escape");
    const scene = page.getByRole("button", { name: /Blue hour/ });
    await scene.scrollIntoViewIfNeeded();
    await shot("gallery");
    await scene.click();
    const sample = await prompt.inputValue();
    assert.match(sample, /indigo/);
    for (const ratio of ["4:3", "1:1", "2:3", "16:9", "3:2", "3:4", shape(width)]) {
      const button = dialog.getByRole("button", { name: ratio, exact: true });
      await button.click();
      assert.equal(await button.getAttribute("aria-pressed"), "true");
    }
    await shot("sample");
    await submit.click();
    const image = await check("image", sample);
    await go();
    await start.click();
    await prompt.fill(text);
    const buffer = await sharp(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="600" height="450"><rect width="600" height="450" fill="#484176"/><circle cx="340" cy="187" r="92" fill="#f6b978"/><path d="M0 150L291 297 563 232 600 268V450H0Z" fill="#141433"/></svg>')).png().toBuffer();
    await dialog.locator("[data-slot-key=film-start] input[type=file]").setInputFiles({ name, mimeType: "image/png", buffer });
    const change = dialog.getByRole("button", { name: "Open in Edit" });
    await change.waitFor();
    assert.ok(asset);
    assert.equal(await dialog.getByRole("group", { name: "Frame" }).count(), 0);
    await shot("reference");
    await change.click();
    const edit = await check("edit", text);
    assert.deepEqual(errors, []);
    return { width, header, bounds, title, image, edit, shape: shape(width), uploaded: true };
  } catch (e) {
    console.error(page.url(), errors, (await page.locator("body").innerText().catch(() => "")).slice(0, 800));
    await page.screenshot({ path: output(width + "-diagnostic.png") }).catch(() => {});
    throw e;
  } finally {
    const status = asset && (await page.request.delete(origin + "/api/assets/" + asset.id, { maxRedirects: 0 })).status();
    await page.close();
    if (asset) assert.equal(status, 204);
  }
}

if (command) {
  assert.ok(command === "--run" && /^\d+$/.test(port) && Number(port) > 0 && Number(port) < 65536 && !extra.length);
  const status = await (await fetch(origin + "/api/status", { redirect: "error" })).json();
  assert.ok(status.demoMode === "off" && !status.pool && !status.remote && !status.ownerGpu && !status.viewer);
  await mkdir(output(""), { recursive: true });
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ["--disable-background-networking"] });
  try {
    const result = {};
    for (const w of widths) result[w] = await exercise(browser, w);
    await writeFile(output("checks.json"), JSON.stringify(result, null, 2) + "\n");
  } finally {
    await browser.close();
  }
}
const result = JSON.parse(await readFile(output("checks.json"), "utf8"));
for (const w of widths) {
  const row = result[w];
  assert.equal(row.width, w);
  assert.equal(row.shape, shape(w));
  assert.ok(row.uploaded);
  assert.match(row.image, /Film portrait/i);
  assert.match(row.edit, /Qwen.*Edit/i);
  assert.equal(row.header.height, 52);
  assert.equal(row.bounds.y, 52);
  assert.ok(Math.abs(row.bounds.width - (w === 1440 ? 1320 : 390)) < 2);
  assert.ok(Math.abs(row.bounds.height - (w === 1440 ? 848 : 532)) < 2);
  assert.ok(Math.abs(row.title.height - (w === 1440 ? 64 : 28)) < 2);
  for (const key of shots) assert.ok((await stat(output(w + "-" + key + ".png"))).size > 10000);
}
console.log(JSON.stringify(result));
