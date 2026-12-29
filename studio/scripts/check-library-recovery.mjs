// Isolated local owner only. Upload a new drawing, browse it, interrupt reads and restore them, then remove that drawing.
import assert from "node:assert/strict";
import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "playwright-core";
import sharp from "sharp";

const [mode, port, ...extra] = process.argv.slice(2);
const origin = "http://127.0.0.1:" + port;
const output = (name) => join(process.env.LIBRARY_EVIDENCE || "coverage/library-recovery", name);
const widths = [1440, 390];
const views = ["library", "folders", "images", "uploads", "list", "viewer", "empty", "upload-error", "item-error", "item", "missing", "missing-folder", "results-error", "trash"];
const illustration = '<svg xmlns="http://www.w3.org/2000/svg" width="720" height="520"><rect width="720" height="520" fill="#19786b"/><circle cx="365" cy="190" r="130" fill="#ffddaf"/><path d="M0 334l250-128 255 166 230-95v250H0z" fill="#ecc8a1"/><path d="M0 447l590-213 150 149v180H0z" fill="#ed6446"/><path d="M0 319l688 214H0z" fill="#112537"/></svg>';

async function exercise(browser, width) {
  const page = await browser.newPage({ viewport: { width, height: width === 390 ? 844 : 960 }, serviceWorkers: "block" });
  const errors = [];
  const outages = new Set();
  let block = "";
  page.setDefaultTimeout(24000);
  page.on("pageerror", (e) => errors.push(e.message));
  // A shared dev reviewer can edit another screen mid-replay. Keep the initial handshake and ignore hot refreshes only.
  if (process.env.FUOBE_DEV_REVIEW === "1") await page.routeWebSocket("**/_next/hmr?*", (socket) => {
    const server = socket.connectToServer();
    server.onMessage((message) => {
      let kind;
      if (typeof message === "string") try { kind = JSON.parse(message).type; } catch {}
      if (!["building", "built", "turbopack-message", "reloadPage"].includes(kind)) socket.send(message);
    });
  });
  await page.context().route("**/*", (route) => {
    const req = route.request(), url = new URL(req.url());
    if (url.origin !== origin) return route.abort();
    if (!["GET", "HEAD"].includes(req.method()) && url.pathname.startsWith("/api/")) {
      if (/^\/api\/(generations|jobs|uploads|shares|providers|assets|folders)/.test(url.pathname)) errors.push("Unexpected write " + url.pathname);
      return route.abort();
    }
    const uploads = url.pathname === "/api/assets" && url.searchParams.get("source") === "upload";
    const list = url.pathname === "/api/generations" && url.searchParams.get("limit") === "60";
    if ((block === "uploads" && uploads) || (block === "item" && uploads && url.searchParams.has("id")) ||
        (block === "list" && list) || (block === "folders" && url.pathname === "/api/folders")) {
      outages.add(block);
      return route.abort("connectionreset");
    }
    return route.continue();
  });
  const button = (name) => page.getByRole("button", { name, exact: typeof name === "string" });
  const tab = (name) => page.getByRole("tab", { name: new RegExp("^" + name + "( |$)") });
  const open = async (params = {}) => {
    const response = await page.goto(origin + "/library?" + new URLSearchParams(params), { waitUntil: "domcontentloaded", timeout: 60000 });
    assert.equal(response.status(), 200);
  };
  const shot = async (name) => {
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(450);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "Overflow on " + name);
    await page.screenshot({ path: output(width + "-" + name + ".png") });
  };
  const retry = async (title, shotName) => {
    await page.getByRole("heading", { name: title }).waitFor();
    await shot(shotName);
    block = "";
    await button("Try again").click();
    await page.locator("[data-library-notice]").waitFor({ state: "hidden" });
  };
  const filename = "Lamp_" + width + "_" + Date.now() + ".png";
  const png = await sharp(Buffer.from(illustration)).png().toBuffer();
  const upload = await page.request.post(origin + "/api/uploads", {
    headers: { "Content-Type": "image/png", "X-File-Name": filename }, data: png, maxRedirects: 0,
  });
  assert.ok(upload.ok(), "The local test upload was refused");
  const asset = await upload.json();
  assert.ok(asset.name === filename && asset.source === "upload" && /^[a-z0-9_-]+$/i.test(asset.id));
  const query = filename.toLowerCase();
  const search = page.getByLabel("Search file names");
  const view = button(/^View options/);
  const inViewer = async () => {
    await page.waitForFunction((src) => Array.from(document.querySelectorAll("img")).some((el) => el.naturalWidth === 720 && el.src.includes(src) && el.getBoundingClientRect().width > 230), asset.url);
    await button("Close").first().waitFor();
  };
  try {
    await open();
    await button("New folder").waitFor();
    await shot("library");
    await tab("All").focus();
    await page.keyboard.press("ArrowRight");
    await page.waitForURL((u) => u.searchParams.get("tab") === "images");
    assert.equal(await tab("Images").getAttribute("aria-selected"), "true");
    await shot("images");
    await tab("Uploads").click();
    await search.fill(query);
    await page.waitForURL((u) => u.searchParams.get("q") === query);
    await page.waitForFunction(() => document.querySelectorAll("[data-card-target]").length === 1);
    await shot("uploads");
    await view.click();
    await page.getByRole("radio", { name: "List" }).click();
    await page.keyboard.press("Escape");
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.getByText(filename, { exact: true }).first().waitFor();
    assert.equal(await search.inputValue(), query);
    assert.match(await view.getAttribute("aria-label"), /changed/);
    await shot("list");
    await page.getByText(filename, { exact: true }).first().click();
    await page.waitForURL((u) => u.searchParams.get("open") === asset.id);
    await inViewer();
    await shot("viewer");
    await page.goBack();
    await page.waitForURL((u) => !u.searchParams.has("open") && u.searchParams.get("q") === query);
    await search.fill("absent-local-file-889413");
    await page.getByText(/No matches for/).first().waitFor();
    await shot("empty");
    await search.press("Escape");
    await page.waitForURL((u) => !u.searchParams.has("q"));
    block = "uploads";
    await open({ tab: "uploads", q: query });
    await retry("Uploads could not be loaded", "upload-error");
    await page.getByText(filename, { exact: true }).first().waitFor();
    block = "item";
    await open({ tab: "uploads", q: "other-file", open: asset.id });
    await retry("This item could not be opened", "item-error");
    await inViewer();
    await shot("item");
    await page.keyboard.press("Escape");
    await page.waitForURL((u) => !u.searchParams.has("open") && u.searchParams.get("q") === "other-file");
    await open({ tab: "uploads", q: query, open: "missing_upload_link" });
    await page.getByRole("heading", { name: "This item is unavailable" }).waitFor();
    await shot("missing");
    await button("Back to Library").click();
    await page.waitForURL((u) => !u.searchParams.has("open") && u.searchParams.get("q") === query);
    await page.getByText(filename, { exact: true }).first().waitFor();
    block = "folders";
    await open({ folder: "missing_library_folder" });
    await retry("Folders could not be loaded", "folders");
    await page.getByText("This folder no longer exists").waitFor();
    await shot("missing-folder");
    await button("Back to Library").click();
    await page.waitForURL((u) => !u.searchParams.has("folder"));
    block = "list";
    await open({ q: "library-no-local-match" });
    await retry("Results could not be loaded", "results-error");
    await page.getByText(/No matches for/).first().waitFor();
    await page.getByLabel("Search prompts").press("Escape");
    await tab("Trash").click();
    await page.waitForURL((u) => u.searchParams.get("tab") === "trash");
    await shot("trash");
    assert.deepEqual(errors, []);
    return { outages: [...outages].sort(), keyboard: true, reload: true, back: true, filename: true, missing: true };
  } catch (error) {
    await page.screenshot({ path: output(width + "-failure.png") }).catch(() => {});
    console.error(errors, [...outages], (await page.locator("body").innerText().catch(() => "")).slice(0, 530));
    throw error;
  } finally {
    const cleanup = await page.request.delete(origin + "/api/assets/" + encodeURIComponent(asset.id), { maxRedirects: 0 });
    await page.close();
    assert.equal(cleanup.status(), 204, "Local test drawing requires cleanup");
  }
}

if (mode) {
  assert.ok(mode === "--run" && /^\d+$/.test(port) && Number(port) > 0 && Number(port) < 65536 && !extra.length);
  const status = await (await fetch(origin + "/api/status", { redirect: "error" })).json();
  assert.ok(!status.pool && !status.remote && !status.ownerGpu && !status.viewer, "Use a disposable owner copy.");
  await mkdir(output(""), { recursive: true });
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ["--disable-background-networking"] });
  try {
    const checks = {};
    for (const width of widths) checks[width] = await exercise(browser, width);
    await writeFile(output("checks.json"), JSON.stringify(checks, null, 2) + "\n");
  } finally {
    await browser.close();
  }
}
const result = JSON.parse(await readFile(output("checks.json"), "utf8"));
for (const width of widths) {
  const row = result[width];
  assert.deepEqual(row.outages, ["folders", "item", "list", "uploads"]);
  assert.ok(row.keyboard && row.reload && row.back && row.filename && row.missing);
  for (const name of views) assert.ok((await stat(output(width + "-" + name + ".png"))).size > 10000);
}
console.log(JSON.stringify(result));
