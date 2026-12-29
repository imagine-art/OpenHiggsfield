// Run on a disposable local illustrated owner copy. The only writes are the
// two test PNGs per viewport and deletion of those exact test uploads.
import assert from "node:assert/strict";
import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "playwright-core";
import sharp from "sharp";

const [command, port, ...extra] = process.argv.slice(2);
const origin = "http://127.0.0.1:" + port;
const output = (name) => join(process.env.UPSCALE_EVIDENCE || "coverage/upscale-flow", name);
const widths = [1440, 390];
const modes = ["image", "video", "fps", "hdr", "export"];
const options = { video: "Resolution", fps: "Frame rate", hdr: "Format", export: "Format" };
const captures = [...modes, ...Object.keys(options).map((id) => id + "-choice"), "models", "settings", "loaded", "failure", "stopped", "double", "restored", "quad", "saved", "library"];
const drawing = `<svg xmlns="http://www.w3.org/2000/svg" width="768" height="448">
<rect width="768" height="448" rx="30" fill="#161d38"/>
<circle cx="511" cy="170" r="126" fill="#faac79"/>
<path d="M0 225 L202 45 L404 311 L602 123 L768 307 V420 Q768 448 738 448 H30 Q0 448 0 418 Z" fill="#617ec4"/>
<path d="M0 300 Q195 228 378 311 T768 261 V418 Q768 448 738 448 H30 Q0 448 0 418 Z" fill="#85ebe9"/>
<path d="M30 400 H580 M99 364 H720 M412 387 H510" stroke="#203658" stroke-width="3"/>
</svg>`;
const inputName = (width) => "mountains-" + width + ".png";

async function verify(png, scale) {
  const { width, height, format } = await sharp(png).metadata();
  assert.deepEqual([format, width, height], ["png", 768 * scale, 448 * scale]);
  const pixel = (x, y) => sharp(png).extract({ left: x * scale, top: y * scale, width: 1, height: 1 }).ensureAlpha().raw().toBuffer();
  assert.deepEqual([...await pixel(511, 132)], [250, 172, 121, 255]);
  assert.deepEqual([...await pixel(280, 421)], [133, 235, 233, 255]);
  assert.equal((await pixel(1, 1))[3], 0);
}

async function inspect(browser, width) {
  const page = await browser.newPage({
    viewport: { width, height: width === 390 ? 844 : 960 },
    serviceWorkers: "block", reducedMotion: "reduce", acceptDownloads: true,
  });
  const errors = [];
  const assets = [];
  const controls = {};
  let block = "";
  let posted = 0;
  page.setDefaultTimeout(18000);
  page.on("pageerror", (e) => errors.push(e.message));
  await page.context().route("**/*", async (route) => {
    const req = route.request(), url = new URL(req.url());
    if (url.origin !== origin) return route.abort();
    if (block && url.pathname === block && req.resourceType() === "fetch") {
      block = "";
      return route.abort();
    }
    if (!["GET", "HEAD"].includes(req.method()) && url.pathname.startsWith("/api/")) {
      if (req.method() === "POST" && url.pathname === "/api/uploads" && posted < 2 &&
          req.headers()["content-type"] === "image/png" &&
          req.headers()["x-file-name"] === [inputName(width), "enlarged-4x.png"][posted]) {
        posted++;
        const response = await route.fetch({ maxRedirects: 0 });
        if (response.ok()) {
          const asset = await response.json();
          if (asset.source === "upload" && asset.kind === "image" && /^[a-z0-9_-]+$/i.test(asset.id) &&
              asset.url?.startsWith("/api/files/uploads/") && asset.name === req.headers()["x-file-name"]) {
            assets.push(asset);
          } else errors.push("Unexpected upload response");
        }
        return route.fulfill({ response });
      }
      if (/^\/api\/(providers|jobs|generations|uploads|shares|canvases|assets)/.test(url.pathname)) errors.push("Unexpected write " + url.pathname);
      return route.abort();
    }
    return route.continue();
  });

  const shot = async (name) => {
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(350);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth &&
      [...document.querySelectorAll("[role=dialog]")].every((el) => el.scrollWidth <= el.clientWidth + 1)), "Horizontal scroll " + name);
    await page.screenshot({ path: output(width + "-" + name + ".png") });
  };
  const go = async (path) => {
    const r = await page.goto(origin + path, { waitUntil: "domcontentloaded" });
    assert.equal(r.status(), 200);
  };
  const button = (name) => page.getByRole("button", { name, exact: true });
  const tabs = page.getByRole("navigation", { name: "Modes", exact: true });
  const mode = (id) => tabs.locator("a[data-mode='" + id + "']");
  const composer = page.locator("[data-composer]:visible").first();
  const dialog = page.getByRole("dialog", { name: "Enlarge locally" });
  const local = button("Enlarge locally");
  const action = (name) => dialog.getByRole("button", { name, exact: true });
  const download = dialog.getByRole("link", { name: "Download PNG" });
  const view = dialog.getByRole("link", { name: "Open in Library" });
  const checkMode = async (id) => {
    await tabs.locator("a[data-mode='" + id + "'][aria-current='page']").waitFor();
    await composer.waitFor();
    const media = id === "image" ? "image" : "video";
    await composer.locator("[data-slot-key='" + media + "']").first().waitFor();
    if (id === "image") await local.waitFor();
    else await local.waitFor({ state: "hidden" });
    await page.waitForTimeout(400);
  };
  const getImage = async (scale) => {
    const [file] = await Promise.all([page.waitForEvent("download"), download.click()]);
    assert.equal(file.suggestedFilename(), "enlarged-" + scale + "x.png");
    const data = await readFile(await file.path());
    await verify(data, scale);
    await writeFile(output(width + "-result-" + scale + "x.png"), data);
    await file.delete();
    return data;
  };

  try {
    await go("/upscale");
    for (const id of modes) {
      if (id !== "image") {
        await mode(id).click();
        await page.waitForURL((url) => url.pathname === "/upscale/" + id);
      }
      await checkMode(id);
      const model = composer.getByRole("button", { name: /^Model:/ }).first();
      const settings = composer.getByRole("button", { name: /^Settings:/ }).first();
      controls[id] = {
        model: await model.isVisible() ? await model.getAttribute("aria-label") : null,
        settings: await settings.isVisible() ? await settings.getAttribute("aria-label") : null,
      };
      await shot(id);
      if (id === "image") {
        await model.click();
        const search = page.getByRole("dialog").getByRole("combobox");
        await search.fill("seedvr");
        await page.getByRole("option", { name: /SeedVR/i }).first().waitFor();
        await shot("models");
        await page.keyboard.press("Escape");
        await search.waitFor({ state: "hidden" });
        await settings.click();
        await page.getByRole("dialog").first().waitFor();
        await shot("settings");
        await page.keyboard.press("Escape");
        await page.getByRole("dialog").first().waitFor({ state: "hidden" });
      }
      if (id === "video") {
        const restore = page.getByRole("link", { name: /Restore archive footage first/ }).first();
        assert.equal(await restore.getAttribute("href"), "/video-tools/restore?then=upscale");
        const finish = page.getByRole("radiogroup", { name: "How to finish the clip" });
        assert.equal(await finish.getByRole("radio", { name: /Restore/ }).getAttribute("aria-checked"), "true");
      }
      if (id in options) {
        await settings.click();
        const group = page.getByRole("radiogroup", { name: options[id], exact: true });
        await group.waitFor();
        const enabled = group.locator("[role=radio]:not([aria-disabled=true])");
        const chosen = await enabled.evaluateAll((els) => els.findIndex((el) => el.getAttribute("aria-checked") === "true"));
        const count = await enabled.count();
        assert.ok(count >= 2 && chosen >= 0);
        const other = enabled.nth(chosen === 0 ? 1 : 0);
        await other.click();
        assert.equal(await other.getAttribute("aria-checked"), "true");
        await shot(id + "-choice");
        await enabled.nth(chosen).click();
        assert.equal(await enabled.nth(chosen).getAttribute("aria-checked"), "true");
        controls[id].choices = count;
        await page.keyboard.press("Escape");
        await group.waitFor({ state: "hidden" });
      }
    }
    await page.reload({ waitUntil: "domcontentloaded" });
    await checkMode("export");
    await page.goBack();
    await checkMode("hdr");
    await go("/upscale/image");
    await checkMode("image");
    await local.click();
    assert.ok(await action("Enlarge 2×").isDisabled());
    await dialog.locator("[data-slot-key=resize] input[type=file]").setInputFiles({
      name: inputName(width), mimeType: "image/png", buffer: await sharp(Buffer.from(drawing)).png().toBuffer(),
    });
    await dialog.getByText(/1536 × 896 px/).waitFor();
    await shot("loaded");
    assert.equal(assets.length, 1);
    block = assets[0].url;
    await action("Enlarge 2×").click();
    await dialog.getByRole("alert").waitFor();
    assert.equal(block, "");
    await shot("failure");
    await action("Try again").click();
    await download.waitFor();
    await getImage(2);
    await shot("double");
    await action("4×").click();
    await dialog.getByText(/3072 × 1792 px/).waitFor();
    await page.reload({ waitUntil: "domcontentloaded" });
    await local.click();
    await dialog.getByText(/3072 × 1792 px/).waitFor();
    assert.equal(await action("4×").getAttribute("aria-pressed"), "true");
    await shot("restored");
    await action("Enlarge 4×").click();
    await page.waitForFunction(() => {
      const progress = document.querySelector("progress[aria-label='Processing image']");
      return !!progress && progress.value > 0 && progress.value < 100;
    });
    await action("Stop").click();
    await dialog.getByRole("alert").filter({ hasText: "Stopped" }).waitFor();
    await shot("stopped");
    await action("Try again").click();
    await download.waitFor();
    const slider = dialog.getByRole("slider", { name: "Compare before and after" });
    await slider.focus();
    await page.keyboard.press("ArrowRight");
    assert.equal(await slider.inputValue(), "51");
    await shot("quad");
    const bytes = await getImage(4);
    await action("Save to Library").click();
    await view.waitFor();
    assert.equal(assets.length, 2);
    assert.equal(new URL(await view.getAttribute("href"), origin).searchParams.get("open"), assets[1].id);
    await shot("saved");
    const result = await page.request.get(origin + assets[1].url, { maxRedirects: 0 });
    assert.ok(result.ok());
    assert.ok(bytes.equals(await result.body()), "The saved image differs from the download");
    await view.click();
    await page.waitForURL((url) => url.pathname === "/library" && url.searchParams.get("open") === assets[1].id);
    await page.waitForFunction((url) => [...document.images].some((img) =>
      img.src.includes(url) && img.naturalWidth === 3072 && img.getBoundingClientRect().width > 230), assets[1].url);
    await shot("library");
    assert.deepEqual(errors, []);
    return { controls, interrupted: true, stopped: true, restored: true, compare: 51, libraryBytes: bytes.length };
  } catch (error) {
    await page.screenshot({ path: output(width + "-diagnostic.png") }).catch(() => {});
    console.error(page.url().split("?")[0], errors, controls, (await page.locator("body").innerText().catch(() => "")).slice(-770));
    throw error;
  } finally {
    const cleanup = [];
    for (const asset of assets) {
      const response = await page.request.delete(origin + "/api/assets/" + encodeURIComponent(asset.id), { maxRedirects: 0 });
      cleanup.push(response.status());
    }
    await page.close();
    assert.ok(cleanup.every((status) => status === 204), "Please check the test files on this isolated installation");
  }
}

if (command) {
  assert.ok(command === "--run" && /^\d+$/.test(port) && Number(port) > 0 && Number(port) < 65536 && !extra.length);
  const status = await (await fetch(origin + "/api/status", { redirect: "error" })).json();
  assert.ok(!status.pool && !status.remote && !status.ownerGpu && !status.viewer, "Use a disposable owner copy.");
  await mkdir(output(""), { recursive: true });
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ["--disable-background-networking"] });
  try {
    const checks = {};
    for (const width of widths) checks[width] = await inspect(browser, width);
    await writeFile(output("checks.json"), JSON.stringify(checks, null, 2) + "\n");
  } finally {
    await browser.close();
  }
}
const result = JSON.parse(await readFile(output("checks.json"), "utf8"));
for (const width of widths) {
  const row = result[width];
  assert.ok(row.interrupted && row.stopped && row.restored && row.compare === 51);
  assert.deepEqual(Object.keys(row.controls), modes);
  assert.match(row.controls.image.model, /SeedVR/i);
  for (const id of Object.keys(options)) {
    assert.match(row.controls[id].model, /^Model: /);
    assert.match(row.controls[id].settings, /^Settings: /);
    assert.ok(row.controls[id].choices >= 2);
  }
  for (const scale of [2, 4]) {
    const png = await readFile(output(width + "-result-" + scale + "x.png"));
    await verify(png, scale);
    if (scale === 4) assert.equal(png.length, row.libraryBytes);
  }
  for (const name of captures) assert.ok((await stat(output(width + "-" + name + ".png"))).size > 10000);
}
console.log(JSON.stringify(result));
