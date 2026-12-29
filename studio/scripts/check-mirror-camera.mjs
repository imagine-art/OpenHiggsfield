// Run against a disposable local studio. GPU transport and camera are simulated.
// The browser loads the real, digest-checked MediaPipe model. No render is submitted.
// CHROMIUM_PATH=/path/to/chrome node scripts/check-mirror-camera.mjs --run PORT /path/to/face_landmarker.task
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
const [mode, port, filename] = process.argv.slice(2);
const hash = (bytes) => createHash("sha256").update(bytes).digest("hex");
const digest = "64184e229b263107bc2b804c6625db1341ff2bb731874b0bcc2fe6544e0bc9ff";
const out = (name) => "coverage/live-mirror/" + name;
function capture() {
  window.streams = [];
  let deny = true;
  Object.defineProperty(navigator.mediaDevices, "getUserMedia", { value: async () => {
    if (deny) {
      deny = false;
      throw new DOMException("Permission declined", "NotAllowedError");
    }
    const canvas = document.createElement("canvas");
    canvas.width = 360;
    canvas.height = 480;
    const ctx = canvas.getContext("2d");
    function loop() {
      ctx.fillStyle = "#293344";
      ctx.fillRect(0, 0, 360, 480);
      ctx.fillStyle = "#6cddc3";
      ctx.fillRect(124 + 55 * Math.sin(performance.now() / 600), 178, 112, 112);
      requestAnimationFrame(loop);
    }
    loop();
    const stream = canvas.captureStream(12);
    window.streams.push(stream);
    return stream;
  } });
}

async function run() {
  assert(mode === "--run" && /^\d+$/.test(port) && filename);
  const model = readFileSync(filename);
  assert.equal(hash(model), digest);
  const source = readFileSync("coverage/local-image/sprite.png");
  const origin = "http://127.0.0.1:" + port;
  const path = "/api/files/uploads/check.png";
  mkdirSync(out(""), { recursive: true });
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ["--enable-unsafe-swiftshader"] });
  const results = [];
  try {
    for (const width of [390, 1440]) {
      const page = await browser.newPage({ viewport: { width, height: width === 390 ? 844 : 900 }, hasTouch: width === 390, serviceWorkers: "block" });
      const errors = [];
      page.setDefaultTimeout(15000);
      page.on("pageerror", (e) => errors.push(e.message));
      await page.addInitScript(capture);
      let reads = 0;
      await page.route("**/*", route => {
        const request = route.request(), u = new URL(request.url());
        const p = u.pathname;
        if (u.origin !== origin) { errors.push("External " + p); return route.abort(); }
        if (p === path) return route.fulfill({ contentType: "image/png", body: source });
        if (p === "/api/live/session") return route.fulfill({ json: { sessionId: "mirror-offline", mode: "server", seed: 3, nodes: { version: 3 }, highvram: true, missing: [] } });
        if (p === "/api/live/events") return route.fulfill({ contentType: "text/event-stream", body: "event: status\ndata: {\"online\":true,\"running\":null,\"queue\":0,\"otherRan\":false}\n\n" });
        if (p === "/api/live/inputs") return route.fulfill({ json: { name: "check.png", width: source.readUInt32BE(16), height: source.readUInt32BE(20), sha256: hash(source) } });
        if (p === "/api/live/render") return route.fulfill({ status: 409, json: { error: "GPU isolated for the mirror test" } });
        if (p === "/api/live/cancel") return route.fulfill({ json: {} });
        if (p === "/models/mediapipe/face_landmarker.task") {
          if (request.method() === "HEAD") return route.fulfill({ status: 200 });
          reads++;
          return route.fulfill({ contentType: "application/octet-stream", body: reads === 1 ? Buffer.alloc(model.length) : model });
        }
        if (request.method() !== "GET" && request.method() !== "HEAD") {
          if (/uploads|generation|provider/.test(p)) errors.push(p);
          return route.abort();
        }
        return route.continue();
      });
      try {
        await page.goto(origin + "/live-edit?image=" + encodeURIComponent(path), { waitUntil: "domcontentloaded" });
        const button = (name) => page.getByRole("button", { name });
        if (width === 390) await button("Live settings").click();
        await button(/^Mirror:/).click();
        await page.getByText("Let Mirror use your camera").waitFor();
        assert.equal(reads, 0);
        await button("Try again").click();
        await page.getByText("Mirror needs a moment online").waitFor();
        await page.waitForFunction(() => window.streams[0].getTracks()[0].readyState === "ended");
        await button("Try again").click();
        await page.locator('[data-live-mirror="live"]').waitFor();
        await page.getByText("Face the camera", { exact: true }).waitFor();
        assert.equal(reads, 2);
        const png = await page.screenshot({ path: out(width + ".png") });
        assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        await page.evaluate(() => window.streams[1].getTracks()[0].dispatchEvent(new Event("ended")));
        await page.getByText("Connect a camera", { exact: true }).waitFor();
        await button("Try again").click();
        await page.locator('[data-live-mirror="live"]').waitFor();
        await page.locator("[data-live-mirror-stop]").click();
        await page.waitForFunction(() => window.streams.length === 3 && window.streams.every(s => s.getTracks()[0].readyState === "ended"));
        assert.deepEqual(errors, []);
        results.push({ width, reads, screenshot: hash(png), streamsStopped: 3 });
      } catch (e) {
        console.error((await page.locator("body").innerText()).slice(-600), errors);
        await page.screenshot({ path: out(width + "-failure.png") });
        throw e;
      } finally { await page.close(); }
    }
    writeFileSync(out("evidence.json"), JSON.stringify({ digest, results }, null, 2) + "\n");
  } finally { await browser.close(); }
}
if (mode) await run();
const proof = JSON.parse(readFileSync(out("evidence.json")));
assert.equal(proof.digest, digest);
assert.deepEqual(proof.results.map(r => r.width), [390, 1440]);
for (const row of proof.results) {
  assert(row.reads >= 2 && row.streamsStopped === 3);
  assert.equal(row.screenshot, hash(readFileSync(out(row.width + ".png"))));
}
console.log("Verified Mirror permission, checksum, no-face preview, disconnect, retry and stop at 390 and 1440.");
