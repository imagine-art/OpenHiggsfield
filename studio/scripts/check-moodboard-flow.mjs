// Only the reference-only mode is allowed here. All collages are built in the browser.
import assert from "node:assert/strict";
import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "playwright-core";
import sharp from "sharp";

const [command, port, ...extra] = process.argv.slice(2);
const origin = "http://127.0.0.1:" + port;
const output = (name) => join(process.env.MOODBOARD_REVIEW || "coverage/moodboards", name);
const widths = [1440, 390];
const gallery = "/moodboards";
const api = "/api/moodboards";
const screens = [
  "intro", "load-error", "gallery", "curated", "filtered", "empty", "picker", "invalid",
  "references", "order", "reopened", "failed-save", "board", "rename", "preview", "image", "selected", "remove", "removed",
];
const validId = (s) => typeof s === "string" && /^[a-z0-9_-]{5,64}$/i.test(s);

async function illustration(width, n, size = 360) {
  const colors = ["#677bb3", "#33a690", "#e67c61", "#67b9d0", "#d3a672", "#dfc495", "#def5c5"];
  const strip = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 360 360">
    <rect width="360" height="360" fill="${colors[n]}"/>
    <circle cx="${303-n*39}" cy="${58+n*13}" r="59" fill="#ffedb5"/>
    <path fill="#204455" d="M0 260L120 ${188-n*17} 240 204 302 153 360 205V360H0Z"/>
    <path fill="#11313d" d="M0 290Q121 310 238 213T360 200V360H0Z"/>
    <path d="M0 305H260M210 322H360" stroke="#77d5cd" stroke-width="3"/>
  </svg>`;
  return { name: "board-study-" + width + "-" + n + ".png", mimeType: "image/png", buffer: await sharp(Buffer.from(strip)).png().toBuffer() };
}

async function exercise(browser, width) {
  const page = await browser.newPage({ viewport: { width, height: width === 390 ? 844 : 960 }, serviceWorkers: "block", reducedMotion: "reduce", acceptDownloads: true });
  const name = "Evening studies " + width, nextName = "Nightfall " + width;
  const testFiles = await Promise.all(Array.from({ length: 6 }, (_, i) => illustration(width, i)));
  const expected = new Set([...testFiles.map((file) => file.name), "collage-1.jpg", "collage-2.jpg"]);
  const assets = new Map();
  const errors = [];
  const before = new Set((await (await page.request.get(origin + api, { maxRedirects: 0 })).json()).items.map((entry) => entry.id));
  let blocked = true, saveInterrupted = false, created, deleted = false;
  const refs = () => [1, 0, 2, 3, 4].map((i) => assets.get(testFiles[i].name)?.url);
  const collages = () => [1, 2].map((i) => assets.get("collage-" + i + ".jpg")?.url);
  page.setDefaultTimeout(13000);
  page.on("pageerror", (e) => errors.push(e.message));
  await page.context().route("**/*", async (route) => {
    const req = route.request(), url = new URL(req.url()), path = url.pathname;
    if (url.origin !== origin) return route.abort();
    if (blocked && req.method() === "GET" && path === api) return route.abort();
    if (["GET", "HEAD"].includes(req.method())) return route.continue();
    if (req.method() === "POST" && path === "/api/uploads") {
      const label = req.headers()["x-file-name"];
      if (expected.has(label) && !assets.has(label) && /^image\/(png|jpeg)$/.test(req.headers()["content-type"])) {
        const response = await route.fetch({ maxRedirects: 0 });
        if (response.ok()) {
          const asset = await response.json();
          if (asset.source === "upload" && asset.kind === "image" && asset.name === label && validId(asset.id) && asset.url?.startsWith("/api/files/uploads/")) assets.set(label, asset);
        }
        return route.fulfill({ response });
      }
    }
    if (req.method() === "POST" && path === api && !created && assets.size === 8) {
      const body = req.postDataJSON();
      if (body.name === name && body.engine === "open" && body.referencesOnly === true &&
          JSON.stringify(body.images) === JSON.stringify(refs()) && JSON.stringify(body.collages) === JSON.stringify(collages())) {
        if (!saveInterrupted) {
          saveInterrupted = true;
          return route.abort();
        }
        const response = await route.fetch({ maxRedirects: 0 });
        if (response.status() === 201) {
          const board = await response.json();
          if (validId(board.id) && !before.has(board.id) && board.name === name && !board.generationId) created = board;
        }
        return route.fulfill({ response });
      }
    }
    if (created && path === api + "/" + created.id && !deleted) {
      if (req.method() === "PATCH" && req.postDataJSON().name === nextName) return route.continue();
      if (req.method() === "DELETE") {
        const response = await route.fetch({ maxRedirects: 0 });
        deleted = response.status() === 204;
        return route.fulfill({ response });
      }
    }
    if (/^\/api\/(moodboards|jobs|uploads|generations|shares|providers|assets)/.test(path)) errors.push("Unexpected write " + path);
    return route.abort();
  });

  const shot = async (key) => {
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(325);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll("[role=dialog]")].every((el) => el.scrollWidth <= el.clientWidth + 1)), "Horizontal scroll " + key);
    await page.screenshot({ path: output(width + "-" + key + ".png") });
  };
  const go = async (where) => {
    const response = await page.goto(origin + where, { waitUntil: "domcontentloaded" });
    assert.equal(response.status(), 200, where);
  };
  const reload = () => page.reload({ waitUntil: "domcontentloaded" });
  const role = (kind, label) => page.getByRole(kind, { name: label, exact: true });
  const button = (label) => role("button", label);
  const options = (label) => button("Options for " + label);
  const dialog = role("dialog", "New moodboard");
  const save = button("Save references only");
  const boardName = dialog.getByRole("textbox", { name: "Moodboard name" });
  try {
    await go("/moodboard");
    await role("link", "Start a moodboard").waitFor();
    await shot("intro");
    await role("link", "Browse moodboards").click();
    const error = page.getByRole("alert").filter({ hasText: "Your moodboards could not be loaded" });
    await error.waitFor();
    await shot("load-error");
    blocked = false;
    await error.getByRole("button", { name: "Try again" }).click();
    await error.waitFor({ state: "hidden" });
    await shot("gallery");
    await role("tab", "Curated").click();
    await shot("curated");
    await button("Camera").click();
    assert.equal(await button("Camera").getAttribute("aria-pressed"), "true");
    await shot("filtered");
    const search = role("textbox", "Search moodboards");
    await search.fill("missing-board-".repeat(16));
    await page.getByText(/No presets match/).waitFor();
    await shot("empty");
    await go("/moodboard");
    await role("link", "Start a moodboard").click();
    await dialog.waitFor();
    await shot("picker");
    const files = dialog.locator("input[type=file]").first();
    await files.setInputFiles(await illustration(width, 6, 64));
    await dialog.getByRole("alert").filter({ hasText: "at least 256" }).waitFor();
    assert.equal(await save.isDisabled(), true);
    await shot("invalid");
    await files.setInputFiles(testFiles);
    await button("Select image 6").waitFor();
    await dialog.getByText("6/80 pictures").waitFor();
    await shot("references");
    await button("Remove image 6").click();
    await boardName.fill(name);
    await button("Select image 2").click();
    await button("Earlier").click();
    assert.equal(await role("switch", "Keep this order").getAttribute("aria-checked"), "true");
    await save.scrollIntoViewIfNeeded();
    await shot("order");
    await reload();
    await button("Create moodboard").first().click();
    await dialog.waitFor();
    await button("Select image 5").waitFor();
    assert.equal(await boardName.inputValue(), name);
    assert.equal(await role("switch", "Generate a cover with AI").getAttribute("aria-checked"), "false");
    assert.deepEqual(await dialog.getByRole("button", { name: /^Select image/ }).locator("img").evaluateAll((els) => els.map((el) => el.getAttribute("src"))), refs());
    await shot("reopened");
    await save.click();
    await dialog.getByRole("alert").filter({ hasText: "could not be saved" }).waitFor();
    assert.ok(saveInterrupted);
    assert.equal(assets.size, 8);
    await shot("failed-save");
    await save.click();
    await options(name).waitFor();
    assert.ok(created && created.status === "complete");
    assert.deepEqual(created.images, refs());
    assert.deepEqual(created.collages, collages());
    assert.equal(created.cover, refs()[0]);
    await shot("board");
    await options(name).click();
    await role("menuitem", "Rename").click();
    await role("textbox", "Moodboard name").fill(nextName);
    await shot("rename");
    await button("Save").click();
    await options(nextName).waitFor();
    await reload();
    await options(nextName).click();
    await role("menuitem", "View references").click();
    const preview = role("dialog", nextName);
    await preview.waitFor();
    assert.equal(await preview.locator("img").count(), 7);
    await shot("preview");
    const sizes = [];
    for (const n of [1, 2]) {
      const [download] = await Promise.all([page.waitForEvent("download"), role("link", "Download collage " + n).click()]);
      const file = await readFile(await download.path());
      const meta = await sharp(file).metadata();
      assert.deepEqual([meta.format, meta.width, meta.height], ["jpeg", 1024, 1024]);
      const stored = await page.request.get(origin + collages()[n - 1], { maxRedirects: 0 });
      assert.ok(file.equals(await stored.body()));
      await writeFile(output(width + "-collage-" + n + ".jpg"), file);
      sizes.push(file.length);
    }
    await role("link", "Use in Image").click();
    await page.waitForURL((url) => url.pathname === "/image" && url.searchParams.get("moodboard") === created.id);
    const composer = page.locator("[data-composer]:visible").first();
    await composer.getByText(new RegExp(nextName + ".*collages")).first().waitFor();
    await shot("image");
    if (width === 390) await composer.getByRole("button", { name: /^Settings:/ }).first().click();
    await button("Moodboard: " + nextName).waitFor();
    await shot("selected");
    await go(gallery);
    await options(nextName).click();
    await role("menuitem", "Delete").click();
    await button("No, keep them").waitFor();
    await shot("remove");
    const [removed] = await Promise.all([
      page.waitForResponse((res) => res.request().method() === "DELETE" && new URL(res.url()).pathname === api + "/" + created.id),
      button("Yes, delete forever").click(),
    ]);
    assert.equal(removed.status(), 204);
    await role("alertdialog", "Delete moodboard " + nextName + "?").waitFor({ state: "hidden" });
    await options(nextName).waitFor({ state: "hidden" });
    assert.ok(deleted);
    await shot("removed");
    assert.deepEqual(errors, []);
    return { sizes, saved: true, references: created.images.length, uploads: assets.size, saveInterrupted, deleted, noJobs: !created.generationId, image: true };
  } catch (error) {
    console.error(page.url(), errors, [...assets.keys()], (await page.locator("body").innerText().catch(() => "")).slice(0, 660));
    await page.screenshot({ path: output(width + "-diagnostic.png") }).catch(() => {});
    throw error;
  } finally {
    const cleanup = [];
    if (created && !deleted && !before.has(created.id)) cleanup.push((await page.request.delete(origin + api + "/" + created.id, { maxRedirects: 0 })).status());
    for (const file of assets.values()) cleanup.push((await page.request.delete(origin + "/api/assets/" + file.id, { maxRedirects: 0 })).status());
    await page.close();
    assert.ok(cleanup.every((code) => code === 204), "Inspect the new test records on the disposable copy.");
  }
}

if (command) {
  assert.ok(command === "--run" && /^\d+$/.test(port) && Number(port) > 0 && Number(port) < 65536 && !extra.length);
  const status = await (await fetch(origin + "/api/status", { redirect: "error" })).json();
  assert.ok(!status.pool && !status.remote && !status.ownerGpu && !status.viewer, "Use a disposable owner copy.");
  await mkdir(output(""), { recursive: true });
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ["--disable-background-networking"] });
  try {
    const results = {};
    for (const width of widths) results[width] = await exercise(browser, width);
    await writeFile(output("checks.json"), JSON.stringify(results, null, 2) + "\n");
  } finally {
    await browser.close();
  }
}
const result = JSON.parse(await readFile(output("checks.json"), "utf8"));
for (const width of widths) {
  const row = result[width];
  assert.ok(row.saved && row.deleted && row.saveInterrupted && row.noJobs && row.image);
  assert.deepEqual([row.uploads, row.references], [8, 5]);
  for (const shot of screens) assert.ok((await stat(output(width + "-" + shot + ".png"))).size > 10000);
  for (const n of [1, 2]) {
    const file = await readFile(output(width + "-collage-" + n + ".jpg"));
    assert.equal(file.length, row.sizes[n - 1]);
    const meta = await sharp(file).metadata();
    assert.deepEqual([meta.format, meta.width, meta.height], ["jpeg", 1024, 1024]);
  }
}
console.log(JSON.stringify(result));
