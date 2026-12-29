// Shared assertions for the illustrated local Marketing and Ads editors.
import assert from "node:assert/strict";
import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "playwright-core";
import sharp from "sharp";

const [command, port, ...extra] = process.argv.slice(2);
const origin = "http://127.0.0.1:" + port;
const widths = [1440, 390];
const pathFor = (surface) => surface === "ads" ? "/ads" : surface === "marketing" ? "/marketing" : "/marketing/click-to-ad";
const safeId = (id) => typeof id === "string" && /^[a-z0-9_-]{5,64}$/i.test(id);

async function exercise(browser, width, output, test) {
  const page = await browser.newPage({
    viewport: { width, height: width === 390 ? 844 : 960 },
    serviceWorkers: "block", reducedMotion: "reduce",
  });
  const errors = [];
  const interrupted = new Set();
  const images = new Set();
  const created = new Map();
  const writes = [];
  const read = async (path) => {
    const response = await page.request.get(origin + path, { maxRedirects: 0 });
    assert.ok(response.ok(), "Could not read " + path);
    return response.json();
  };
  const prior = new Set((await read("/api/brands")).items.map((b) => b.id));
  let block = "";
  let opening = "";
  const clipName = "studio-promo-" + width + ".mp4";
  let clipUpload = false;
  let clipAsset;
  page.setDefaultTimeout(16000);
  page.on("pageerror", (e) => errors.push(e.message));
  await page.context().route("**/*", async (route) => {
    const req = route.request(), url = new URL(req.url());
    if (url.origin !== origin) return route.abort();
    const path = url.pathname;
    if (block && path === block && req.method() === "GET") {
      interrupted.add(path);
      return route.abort();
    }
    if (!["GET", "HEAD"].includes(req.method()) && path.startsWith("/api/")) {
      if (req.method() === "POST" && /^\/api\/(marketing(\/click-to-ad)?|ads(\/multiplier)?)\/estimate$/.test(path)) return route.continue();
      if (opening && req.method() === "POST" && path === "/api/starters/" + opening) {
        writes.push(opening);
        opening = "";
        return route.continue();
      }
      if (clipUpload && path === "/api/uploads" && req.method() === "POST" &&
          req.headers()["x-file-name"] === clipName && req.headers()["content-type"] === "video/mp4") {
        clipUpload = false;
        const response = await route.fetch({ maxRedirects: 0 });
        if (response.ok()) {
          const asset = await response.json();
          if (safeId(asset.id) && asset.source === "upload" && asset.name === clipName &&
              asset.kind === "video" && asset.url?.startsWith("/api/files/uploads/")) clipAsset = asset;
        }
        return route.fulfill({ response });
      }
      if (path === "/api/media/probe" && clipAsset && req.postData()?.includes(clipAsset.url)) return route.continue();
      if (/^\/api\/(providers|jobs|generations|uploads|shares|canvases|assets|brands|products|marketing|ads|starters)/.test(path)) errors.push("Unexpected write " + path);
      return route.abort();
    }
    return route.continue();
  });

  const shot = async (name) => {
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(410);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "Horizontal scroll " + name);
    await page.screenshot({ path: output(width + "-" + name + ".png") });
  };

  const uploadClip = async (input) => {
    // Use only this studio’s own silent campaign render from the local ad campaign check.
    assert.equal(clipAsset, undefined);
    const buffer = await readFile(join(process.env.CAMPAIGN_CLIPS || "coverage/ad-campaign", width + "-clip.mp4"));
    assert.equal(buffer.subarray(4, 8).toString(), "ftyp");
    clipUpload = true;
    const [response] = await Promise.all([
      page.waitForResponse((r) => new URL(r.url()).pathname === "/api/uploads" && r.request().method() === "POST"),
      input.setInputFiles({ name: clipName, mimeType: "video/mp4", buffer }),
    ]);
    assert.equal(response.status(), 201);
    assert.ok(clipAsset);
    return clipAsset.url;
  };
  const go = async (path) => {
    const r = await page.goto(origin + path, { waitUntil: "domcontentloaded" });
    assert.equal(r.status(), 200);
  };
  const button = (name) => page.getByRole("button", { name, exact: true });
  const radio = (name) => page.getByRole("radio", { name, exact: true });
  const suite = (label) => page.getByRole("navigation", { name: "Marketing tools" }).getByRole("link", { name: label, exact: true });
  const outage = async (path, navigate, message, capture) => {
    block = path;
    await navigate();
    const card = page.getByRole("alert").filter({ hasText: message }).first();
    await card.scrollIntoViewIfNeeded();
    await shot(capture);
    block = "";
    await card.getByRole("button", { name: "Try again" }).click();
    await card.waitFor({ state: "hidden" });
    assert.ok(interrupted.has(path));
  };

  const starter = async (surface, id, capture) => {
    const base = pathFor(surface);
    assert.match(id, /^(mk|c2a|ads)\.[a-z0-9-]+$/);
    await go(base + "/start/" + id);
    await page.waitForURL((url) => url.pathname === base + "/start/" + id);
    // Never open a legacy starter that might use a helper. Only the new, drawn covers qualify.
    await page.waitForFunction(() => Array.from(document.images).some((i) =>
      i.src.includes("/brand/art/kit-") && i.complete && i.naturalWidth === 960));
    await button("Use template").waitFor();
    await shot(capture);
    opening = id;
    const [res] = await Promise.all([
      page.waitForResponse((r) => new URL(r.url()).pathname === "/api/starters/" + id && r.request().method() === "POST"),
      button("Use template").click(),
    ]);
    assert.equal(res.status(), 201);
    const dest = new URL((await res.json()).href, origin);
    assert.equal(dest.origin, origin);
    const brandMode = surface === "ads";
    const productId = dest.searchParams.get("product");
    const brandId = dest.pathname.split("/")[2];
    if (brandMode) assert.ok(safeId(brandId) && dest.searchParams.get("step") === "new");
    else assert.ok(dest.pathname === base && safeId(productId));
    const product = brandMode ? (await read("/api/brands/" + brandId)).products[0] : await read("/api/products/" + productId);
    assert.ok(safeId(product?.id) && safeId(product?.brandId));
    const brand = (await read("/api/brands/" + product.brandId)).brand;
    assert.ok(["Maison Verre", "Studio Marlow"].includes(brand.name));
    if (!prior.has(brand.id)) created.set(brand.id, product.id);
    assert.ok(product.images[0]?.startsWith("/api/files/"));
    const png = await page.request.get(origin + product.images[0], { maxRedirects: 0 });
    const { width: w, height: h, format } = await sharp(await png.body()).metadata();
    assert.deepEqual([format, w, h], ["png", 960, 960]);
    images.add(product.images[0]);
    await page.waitForURL((url) => url.pathname === dest.pathname);
    return { product, brand, dest };
  };

  try {
    const checks = await test({ page, shot, go, button, radio, suite, outage, starter, read, uploadClip });
    assert.deepEqual(errors, []);
    assert.equal(images.size, 2);
    return { ...checks, interrupted: [...interrupted], writes, pictures: images.size };
  } catch (error) {
    console.error(page.url().split("?")[0], writes, errors, (await page.locator("body").innerText().catch(() => "")).slice(0, 760));
    await page.screenshot({ path: output(width + "-diagnostic.png") }).catch(() => {});
    throw error;
  } finally {
    const cleanup = [];
    if (clipAsset) {
      const response = await page.request.delete(origin + "/api/assets/" + clipAsset.id, { maxRedirects: 0 });
      cleanup.push(response.status() === 204);
    }
    for (const [brandId, productId] of created) {
      const kit = await read("/api/brands/" + brandId);
      // Restrict deletion to a kit and single product created in this isolated run.
      if (kit.brand.id !== brandId || kit.products.length !== 1 || kit.products[0].id !== productId || prior.has(brandId)) {
        cleanup.push(false);
        continue;
      }
      const response = await page.request.delete(origin + "/api/brands/" + brandId, { maxRedirects: 0 });
      cleanup.push(response.status() === 204);
    }
    await page.close();
    assert.ok(cleanup.every(Boolean), "Check the new test kits on the isolated server");
  }
}

export async function review({ name, screens, test, check }) {
  const output = (file) => join(process.env.CAMPAIGN_REVIEW || "coverage/" + name, file);
  if (command) {
    assert.ok(command === "--run" && /^\d+$/.test(port) && Number(port) > 0 && Number(port) < 65536 && !extra.length);
    const status = await (await fetch(origin + "/api/status", { redirect: "error" })).json();
    assert.ok(!status.pool && !status.remote && !status.ownerGpu && !status.viewer, "Use a disposable owner copy.");
    await mkdir(output(""), { recursive: true });
    const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ["--disable-background-networking"] });
    try {
      const checks = {};
      for (const width of widths) checks[width] = await exercise(browser, width, output, test);
      await writeFile(output("checks.json"), JSON.stringify(checks, null, 2) + "\n");
    } finally {
      await browser.close();
    }
  }
  const result = JSON.parse(await readFile(output("checks.json"), "utf8"));
  for (const width of widths) {
    assert.equal(result[width].pictures, 2);
    check(result[width]);
    for (const shot of screens) assert.ok((await stat(output(width + "-" + shot + ".png"))).size > 10000);
  }
  console.log(JSON.stringify(result));
}
