// Replay on an isolated, illustrated owner installation. Stores one local illustration and one silent clip per viewport.
// No sign-ins, provider requests, website lookups or generation jobs.
import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "playwright-core";
import { unzipSync } from "fflate";
import sharp from "sharp";

const [mode, port, ...rest] = process.argv.slice(2);
const origin = "http://127.0.0.1:" + port;
const dir = process.env.CAMPAIGN_EVIDENCE || "coverage/ad-campaign";
const output = (name) => join(dir, name);
const widths = [1440, 390];
const shots = ["start", "claim", "review", "retry", "stop", "clip", "shorts", "clear"];
const hookA = "A warm welcome home";
const hookB = "A little desk light";
const notes = "Store offer dated Tuesday";

function product() {
  const illustration = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 760" width="640" height="760">
  <defs><radialGradient id="bg"><stop stop-color="#ffd29d"/><stop offset="1" stop-color="#b55940"/></radialGradient>
  <linearGradient id="lamp"><stop stop-color="#328786"/><stop offset=".38" stop-color="#135553"/><stop offset="1" stop-color="#042839"/></linearGradient></defs>
  <path fill="url(#bg)" d="M0 0h640v760H0z"/><path fill="#7a433b" d="M0 600l640-120v290H0z"/>
  <ellipse cx="341" cy="563" rx="207" ry="42" fill="#3a171d" opacity=".42"/><ellipse cx="320" cy="552" rx="108" ry="18" fill="#052331"/>
  <path d="M214 551q106-72 212 0q-106 22-212 0" fill="url(#lamp)"/><path fill="url(#lamp)" d="M302 265h36v272h-36z"/>
  <circle cx="320" cy="296" r="56" fill="#fff2b2"/><path d="M133 293a187 187 0 0 1 374 0Z" fill="url(#lamp)"/>
  <ellipse cx="320" cy="294" rx="187" ry="17" fill="#f6b45a"/><path d="M175 238q42-104 140-109" fill="none" stroke="#e2e6d9" stroke-opacity=".45" stroke-width="14" stroke-linecap="round"/></svg>`;
  return sharp(Buffer.from(illustration)).png().toBuffer();
}

async function archive(width) {
  const files = unzipSync(await readFile(output(width + "-campaign.zip")));
  const review = Buffer.from(files["review.json"]).toString("utf8");
  const list = JSON.parse(review);
  assert.equal(list.length, 3);
  assert.equal(Object.keys(files).length, 4);
  for (const word of [notes, hookB, "/api/", "campaign-image"]) assert.ok(!review.includes(word));
  const dimensions = [];
  for (const v of list) {
    assert.equal(v.hook, "A");
    assert.equal(v.headline, hookA);
    const png = sharp(files[v.file]);
    const { width: w, height, format } = await png.metadata();
    assert.equal(format, "png");
    assert.equal(w, v.width);
    assert.equal(height, v.height);
    dimensions.push([w, height]);
    assert.ok((await png.stats()).channels[0].stdev > 32, "Missing product in " + v.file);
  }
  assert.deepEqual(dimensions, [[1080, 1080], [1080, 1350], [1080, 1920]]);
  assert.equal(list[1].layout, "panel");
}

async function exercise(browser, width) {
  const page = await browser.newPage({ viewport: { width, height: width === 390 ? 844 : 960 }, serviceWorkers: "block" });
  page.setDefaultTimeout(24000);
  // A shared dev reviewer can edit another screen mid-replay. Keep the initial handshake and ignore hot refreshes only.
  if (process.env.FUOBE_DEV_REVIEW === "1") await page.routeWebSocket("**/_next/hmr?*", (socket) => {
    const server = socket.connectToServer();
    server.onMessage((message) => {
      let kind;
      if (typeof message === "string") try { kind = JSON.parse(message).type; } catch {}
      if (!["building", "built", "turbopack-message", "reloadPage"].includes(kind)) socket.send(message);
    });
  });

  const errors = [];
  const writes = [];
  let failFileCheck = false;
  page.on("pageerror", (e) => errors.push(e.message));
  await page.context().route("**/*", (r) => {
    const request = r.request();
    const url = new URL(request.url());
    if (url.origin !== origin) return r.abort();
    if (failFileCheck && url.pathname.startsWith("/api/files/") && request.method() === "HEAD") {
      failFileCheck = false;
      return r.abort();
    }
    if (!["GET", "HEAD"].includes(request.method()) && url.pathname.startsWith("/api/")) {
      if (request.method() === "POST" && url.pathname === "/api/uploads" && writes.length < 2) {
        const content = request.headers()["content-type"];
        if (writes.length === 0 ? content === "image/png" : /^video\/(mp4|webm)$/.test(content)) {
          writes.push(content);
          return r.continue();
        }
      }
      if (url.pathname === "/api/media/probe" && request.postData()?.includes("/api/files/uploads/")) return r.continue();
      if (/^\/api\/(?:ads|marketing|shorts|generations|providers|canvases|jobs|community|shares|brands|products)/.test(url.pathname)) errors.push("Unexpected write " + url.pathname);
      return r.abort();
    }
    return r.continue();
  });
  const button = (name) => page.getByRole("button", { name, exact: true });
  const link = (name) => page.getByRole("link", { name, exact: true });
  const label = (name) => page.getByLabel(name, { exact: true });
  const approve = (ratio) => button("Approve hook A at " + ratio);
  const review = page.getByRole("checkbox", { name: /I checked the claims/ });
  const nApproved = (n) => page.getByText(n + " of 6 approved", { exact: true }).waitFor();
  const shot = async (name, fullPage = true) => {
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(360);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "Overflow " + name);
    await page.screenshot({ path: output(width + "-" + name + ".png"), fullPage });
  };
  try {
    const response = await page.goto(origin + "/ads", { waitUntil: "domcontentloaded", timeout: 60000 });
    assert.equal(response.status(), 200);
    await link("Build a campaign").click();
    await page.waitForURL(origin + "/marketing/campaign", { timeout: 60000 });
    await label("Product name").waitFor();
    await shot("start");
    const upload = page.locator("[data-slot-key='campaign-image'] input[type=file]");
    await upload.setInputFiles({ name: "tide-lamp.png", mimeType: "image/png", buffer: await product() });
    await page.getByText("Photo ready", { exact: false }).first().waitFor();
    await label("Product name").fill("Tide lamp");
    await label("Hook A").fill(hookA);
    await label("Hook B (optional)").fill(hookB);
    await label("Details").fill("20% off the brass finish");
    await label("Call to action").fill("See the finish");
    await page.getByText("20%", { exact: true }).waitFor();
    assert.ok(await review.isDisabled());
    await shot("claim");
    await page.getByRole("textbox", { name: "Private review note", exact: true }).fill(notes);
    await review.check();
    for (const ratio of ["1:1", "4:5", "9:16"]) await approve(ratio).click();
    await nApproved(3);
    await label("Layout for hook A at 4:5").selectOption("panel");
    await nApproved(2);
    await approve("4:5").click();
    await nApproved(3);
    await label("Hook B (optional)").fill(hookB + " by the bed");
    assert.ok(!(await review.isChecked()));
    await nApproved(0);
    assert.ok(await button("Download ZIP").isDisabled());
    await review.check();
    for (const ratio of ["1:1", "4:5", "9:16"]) await approve(ratio).click();
    await nApproved(3);
    await page.reload({ waitUntil: "domcontentloaded" });
    await nApproved(3);
    assert.equal(await label("Product name").inputValue(), "Tide lamp");
    assert.equal(await page.getByRole("textbox", { name: "Private review note", exact: true }).inputValue(), notes);
    assert.equal(await label("Layout for hook A at 4:5").inputValue(), "panel");
    await page.getByText("Photo ready", { exact: false }).first().waitFor();
    await shot("review");
    failFileCheck = true;
    await button("Download ZIP").click();
    await button("Retry export").waitFor();
    assert.ok(!failFileCheck);
    await shot("retry");
    const download = page.waitForEvent("download");
    await button("Retry export").click();
    await (await download).saveAs(output(width + "-campaign.zip"));
    await archive(width);
    await button("Save vertical clip").click();
    await button("Stop").click();
    await page.getByText(/Export stopped/).waitFor();
    await shot("stop");
    await nApproved(3);
    await button("Retry export").click();
    await link("Open in Shorts").waitFor({ timeout: 60000 });
    const clip = page.locator("video[aria-label='Approved clip']");
    await page.waitForFunction(() => document.querySelector("video[aria-label='Approved clip']")?.readyState >= 2);
    const metadata = await clip.evaluate((el) => ({ width: el.videoWidth, height: el.videoHeight, seconds: el.duration }));
    const path = await clip.getAttribute("src");
    assert.ok(path.startsWith("/api/files/uploads/"));
    assert.equal(new URL(await link("Open in Shorts").getAttribute("href"), origin).searchParams.get("video"), path);
    const film = await fetch(origin + path, { redirect: "error" });
    assert.equal(film.status, 200);
    const extension = writes[1].split("/")[1];
    await writeFile(output(width + "-clip." + extension), new Uint8Array(await film.arrayBuffer()));
    await shot("clip");
    await link("Open in Shorts").click();
    await page.waitForURL((url) => url.pathname === "/shorts", { timeout: 60000 });
    await page.locator("#shorts-setup video[src*='/api/files/uploads/']").first().waitFor({ state: "attached" });
    assert.ok(await page.locator("#shorts-setup video").evaluateAll((nodes, value) => nodes.some((v) => v.getAttribute("src") === value), path));
    await page.locator("#shorts-setup").scrollIntoViewIfNeeded();
    await page.waitForFunction(() => Array.from(document.querySelectorAll("#shorts-setup video")).some((v) => v.readyState >= 2 && v.videoWidth === 720 && v.duration >= 4));
    await page.waitForTimeout(500);
    assert.equal(await page.locator("#shorts-setup").getByText(/needs at least|too short|too long|too big/i).count(), 0);
    await shot("shorts", false);
    await page.goto(origin + "/marketing/campaign", { waitUntil: "domcontentloaded" });
    await nApproved(3);
    await button("Start over").click();
    await button("Cancel").click();
    await nApproved(3);
    await button("Start over").click();
    await button("Clear draft").click();
    await page.reload({ waitUntil: "domcontentloaded" });
    await label("Product name").waitFor();
    assert.equal(await label("Product name").inputValue(), "");
    assert.ok(await button("Download ZIP").isDisabled());
    await shot("clear");
    assert.deepEqual(errors, []);
    return { writes, metadata, extension, approved: 3, restored: true, retry: true, stopped: true, shorts: true, cleared: true };
  } catch (error) {
    await page.screenshot({ path: output(width + "-failure.png"), fullPage: true }).catch(() => {});
    console.error(errors, page.url().split("?")[0], (await page.locator("body").innerText().catch(() => "")).slice(-740));
    throw error;
  } finally {
    await page.close();
  }
}

if (mode) {
  assert.ok(mode === "--run" && /^\d+$/.test(port) && Number(port) > 0 && Number(port) < 65536 && !rest.length);
  const status = await (await fetch(origin + "/api/status", { redirect: "error" })).json();
  assert.ok(!status.pool && !status.remote && !status.ownerGpu && !status.viewer, "Use a disposable local owner installation.");
  await mkdir(dir, { recursive: true });
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ["--disable-background-networking"] });
  try {
    const result = {};
    for (const width of widths) result[width] = await exercise(browser, width);
    await writeFile(output("checks.json"), JSON.stringify(result, null, 2) + "\n");
  } finally {
    await browser.close();
  }
}

const result = JSON.parse(await readFile(output("checks.json"), "utf8"));
for (const width of widths) {
  await archive(width);
  const row = result[width];
  assert.equal(row.approved, 3);
  for (const key of ["restored", "retry", "stopped", "shorts", "cleared"]) assert.equal(row[key], true);
  assert.ok(["mp4", "webm"].includes(row.extension));
  assert.deepEqual(row.writes, ["image/png", "video/" + row.extension]);
  const bytes = await readFile(output(width + "-clip." + row.extension));
  assert.ok(bytes.length > 12000);
  assert.ok(row.extension === "mp4" ? bytes.toString("ascii", 4, 8) === "ftyp" : bytes.readUInt32BE() === 0x1a45dfa3);
  assert.equal(row.metadata.width, 720);
  assert.equal(row.metadata.height, 1280);
  assert.ok(Math.abs(row.metadata.seconds - 5) < 0.06);
  for (const name of shots) assert.ok((await readFile(output(width + "-" + name + ".png"))).length > 9000);
}
console.log(JSON.stringify(result));
