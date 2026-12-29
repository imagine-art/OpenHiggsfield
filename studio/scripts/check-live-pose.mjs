// Real Pose Landmarker in a private studio. The calibration clip and camera are created in memory.
// node scripts/check-live-pose.mjs --run PORT --model PATH_TO_POSE_LANDMARKER_LITE_TASK
import { chromium } from "playwright-core";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync, statSync } from "node:fs";
import assert from "node:assert/strict";
import { join } from "node:path";
const file = (name) => join("coverage/live-pose", name);
const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
const digest = "59929e1d1ee95287735ddd833b19cf4ac46d29bc7afddbbf6753c459690d574a";
const [mode, port, flag, modelPath] = process.argv.slice(2);

function calibration() {
  const canvas = document.createElement("canvas");
  canvas.width = 480;
  canvas.height = 640;
  const ctx = canvas.getContext("2d");
  function frame() {
    const t = performance.now() / 530;
    const move = Math.sin(t);
    function oval(x, y, w, h, color) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.ellipse(x, y, w, h, 0, 0, 7);
      ctx.fill();
    }
    function joint(x, y, a, b, r, s, dark, light) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(Math.atan2(b - y, a - x));
      const len = Math.hypot(a - x, b - y);
      const g = ctx.createLinearGradient(0, -r, 0, r);
      g.addColorStop(0, dark); g.addColorStop(0.6, light); g.addColorStop(1, dark);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, r, Math.PI / 2, 3 * Math.PI / 2);
      ctx.arc(len, 0, s, -Math.PI / 2, Math.PI / 2);
      ctx.fill();
      ctx.restore();
    }
    const wall = ctx.createLinearGradient(0, 0, 0, 640);
    wall.addColorStop(0, "#dad8cb"); wall.addColorStop(0.76, "#f2ede1"); wall.addColorStop(0.77, "#b2ad9e"); wall.addColorStop(1, "#d4cebc");
    ctx.fillStyle = wall; ctx.fillRect(0, 0, 480, 640);
    oval(238, 589, 119, 10, "#8f837955");
    ctx.save();
    ctx.translate(241 + 9 * move, 0);
    const skin = ["#975133", "#d79468"], shirt = ["#1a516c", "#3586b3"], jeans = ["#142537", "#344964"];
    for (const side of [-1, 1]) {
      const x = side * 34, knee = side * 49 + move * 3, foot = side * 69 - 9 * move;
      joint(x, 323, knee, 440, 29, 21, ...jeans);
      joint(knee, 440, foot, 561, 22, 15, ...jeans);
      joint(foot, 568, foot + side * 24, 577, 16, 12, "#252321", "#443f3b");
      joint(foot - side * 8, 584, foot + side * 31, 584, 5, 5, "#b3afa0", "#fffffd");
      const el = side * (113 + 9 * move), wrist = side * (150 - move * 21);
      const ey = 192 - side * 19 * move, wy = 119 - side * 52 * move;
      joint(side * 55, 156, el, ey, 21, 15, ...skin);
      joint(el, ey, wrist, wy, 15, 10, ...skin);
      oval(wrist + side * 3, wy - 13, 12, 21, "#c7855b");
      joint(side * 53, 154, el * 0.78, 153 + (ey - 153) * 0.52, 26, 23, ...shirt);
    }
    joint(-25, 310, 25, 310, 38, 38, ...jeans);
    joint(0, 176, 0, 291, 66, 54, ...shirt);
    joint(0, 102, 0, 138, 18, 18, ...skin);
    oval(0, 87, 37, 46, "#422c22");
    oval(0, 94, 32, 39, "#ce895f");
    oval(-5, 65, 31, 13, "#422c22");
    for (const side of [-1, 1]) oval(side * 13, 93, 4, 3, "#2c211f");
    oval(0, 113, 9, 2, "#683631");
    ctx.restore();
    requestAnimationFrame(frame);
  }
  frame();
  window.captureTestStream = () => canvas.captureStream(18);
  window.testCameras = [];
  Object.defineProperty(navigator.mediaDevices, "getUserMedia", { value: async () => {
    const stream = window.captureTestStream();
    window.testCameras.push(stream);
    if (window.delayedTestCamera) await new Promise((r) => setTimeout(r, 1000));
    return stream;
  } });
}

async function clip() {
  const stream = window.captureTestStream();
  const rec = new MediaRecorder(stream, { mimeType: "video/webm" });
  const parts = [];
  rec.ondataavailable = (e) => parts.push(e.data);
  const stopped = new Promise((resolve) => rec.onstop = resolve);
  rec.start();
  await new Promise((r) => setTimeout(r, 2600));
  rec.stop();
  await stopped;
  stream.getTracks().forEach((track) => track.stop());
  const blob = new Blob(parts, { type: "video/webm" });
  const reader = new FileReader();
  const result = new Promise((resolve) => reader.onload = () => resolve(reader.result.split(",")[1]));
  reader.readAsDataURL(blob);
  return result;
}

async function run() {
  assert(mode === "--run" && /^\d+$/.test(port) && flag === "--model" && modelPath);
  assert.equal(sha(readFileSync(modelPath)), digest);
  const origin = "http://127.0.0.1:" + port;
  mkdirSync(file(""), { recursive: true });
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ["--enable-unsafe-swiftshader"] });
  const page = await browser.newPage({ viewport: { width: 1440, height: 960 }, serviceWorkers: "block" });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message.slice(0, 160)));
  page.on("console", (m) => { if (m.type() === "error") console.log(m.text().slice(0, 200)); });
  try {
    await page.addInitScript(calibration);
    await page.route("**/*", (route) => {
      const req = route.request(), u = new URL(req.url());
      if (u.origin !== origin || !["GET", "HEAD"].includes(req.method())) {
        if (/uploads|generations|files|estimate|provider/.test(u.pathname) || u.origin !== origin) errors.push(u.pathname);
        return route.abort();
      }
      return route.continue();
    });
    await page.goto(origin + "/apps/app-body-double", { waitUntil: "domcontentloaded" });
    const camera = page.getByRole("button", { name: "Use my camera", exact: true });
    const method = page.getByLabel("Tracking model");
    await method.selectOption("hmr");
    await camera.click();
    await page.getByText(/Your detailed body files are unavailable/).waitFor();
    assert.equal(await page.evaluate(() => window.testCameras.length), 0);
    await method.selectOption("pose");
    const picker = page.getByLabel("Local pose model");
    await picker.waitFor({ state: "attached" });
    await picker.setInputFiles({ name: "pose_landmarker_lite.task", mimeType: "application/octet-stream", buffer: Buffer.alloc(statSync(modelPath).size) });
    await camera.click();
    await page.getByText(/Could not verify/).waitFor();
    assert.equal(await page.evaluate(() => window.testCameras.length), 0);
    await picker.setInputFiles(modelPath);
    await page.getByText(/Local model selected/).waitFor({ state: "attached" });
    const input = Buffer.from(await page.evaluate(clip), "base64");
    await page.getByLabel("Local tracking clip").setInputFiles({ name: "motion.webm", mimeType: "video/webm", buffer: input });
    const record = page.getByRole("button", { name: "Record", exact: true });
    const stop = page.getByRole("button", { name: "Stop tracking" });
    await page.locator('button:enabled').filter({ hasText: /^\s*Record\s*$/ }).first().waitFor({ timeout: 30000 });
    await record.click();
    await page.waitForTimeout(1800);
    await page.screenshot({ path: file("1440-tracking.png") });
    const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Stop and save" }).click()]);
    await download.saveAs(file("motion.webm"));
    const bytes = readFileSync(file("motion.webm"));
    const frames = await page.evaluate(async (data) => {
      const el = document.createElement("video");
      el.muted = true;
      el.src = "data:video/webm;base64," + data;
      await el.play();
      await new Promise((resolve, reject) => {
        el.onended = resolve;
        el.onerror = reject;
        setTimeout(() => reject(new Error("Video duration exceeded")), 9000);
      });
      return { width: el.videoWidth, height: el.videoHeight, duration: el.currentTime, count: el.getVideoPlaybackQuality().totalVideoFrames };
    }, bytes.toString("base64"));
    assert(frames.count > 2 && frames.duration > 0.5);
    await stop.click();
    await page.setViewportSize({ width: 390, height: 844 });
    await page.evaluate(() => window.delayedTestCamera = true);
    await camera.click();
    await page.waitForFunction(() => window.testCameras.length === 1);
    await page.getByRole("button", { name: "Cancel", exact: true }).click();
    await page.waitForFunction(() => window.testCameras[0].getTracks()[0].readyState === "ended");
    await page.evaluate(() => window.delayedTestCamera = false);
    await camera.click();
    await page.locator('button:enabled').filter({ hasText: /^\s*Record\s*$/ }).first().waitFor();
    await page.waitForTimeout(1100);
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.screenshot({ path: file("390-tracking.png") });
    await page.getByRole("button", { name: "Mirror", exact: true }).click();
    await page.getByRole("radio", { name: "Wireframe" }).click();
    await page.evaluate(() => window.testCameras[1].getVideoTracks()[0].dispatchEvent(new Event("ended")));
    await page.getByText(/The camera disconnected/).waitFor();
    await page.waitForFunction(() => window.testCameras[1].getTracks()[0].readyState === "ended");
    await camera.click();
    await page.locator('button:enabled').filter({ hasText: /^\s*Record\s*$/ }).first().waitFor();
    await stop.click();
    await page.waitForFunction(() => window.testCameras[2].getTracks()[0].readyState === "ended");
    assert.deepEqual(errors, []);
    writeFileSync(file("evidence.json"), JSON.stringify({ model: digest, input: sha(input), recording: sha(bytes), frames, checks: ["missing private weights", "wrong checksum", "cancel", "disconnect", "reconnect"], sources: ["generated test clip", "simulated camera"] }, null, 2) + "\n");
  } catch (error) {
    console.error((await page.locator("body").innerText()).slice(-610), errors);
    await page.screenshot({ path: file("failure.png") });
    throw error;
  } finally {
    await browser.close();
  }
}

if (mode) await run();
const proof = JSON.parse(readFileSync(file("evidence.json")));
assert.equal(proof.model, digest);
assert.deepEqual(proof.sources, ["generated test clip", "simulated camera"]);
assert.deepEqual(proof.checks, ["missing private weights", "wrong checksum", "cancel", "disconnect", "reconnect"]);
assert.equal(proof.recording, sha(readFileSync(file("motion.webm"))));
assert.notEqual(proof.recording, proof.input);
assert(proof.frames.count > 2 && proof.frames.duration > 0.5 && proof.frames.width === 480 && proof.frames.height === 640);
for (const width of [390, 1440]) assert(statSync(file(width + "-tracking.png")).size > 1024);
console.log("Pose tracking, local recording and simulated camera cleanup passed", proof.frames);
