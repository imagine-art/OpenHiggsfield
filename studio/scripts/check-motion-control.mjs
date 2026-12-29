// The clip and image are generated in the isolated browser. The two temporary
// uploads are removed even when a step fails. No generation request can leave.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdir } from "node:fs/promises";
import { createRequire } from "node:module";
import { chromium } from "playwright-core";
import { disposableStudio } from "./disposable-studio.mjs";
import { evidence, widths } from "./studio-route-evidence.mjs";

const out = "coverage/studio-motion-control";
const scenes = ["empty", "retry", "inputs", "retained", "preview", "remove", "models"];
const proof = await evidence(out, (f, width) => {
  assert.deepEqual(f.scenes, scenes);
  assert.deepEqual(f.errors, []);
  assert.deepEqual(f.slots, ["image", "video"]);
  assert.ok(f.uploads === 2 && f.retried && f.cleaned === 2);
  assert.ok(f.probe.width === 640 && f.probe.height === 360 && Math.abs(f.probe.duration - 4) < 0.05);
  assert.match(f.summary, /^Driving video · 4 s · 640×360/);
  assert.ok(f.retainedPrompt && f.retainedVideo && f.retainedPhoto);
  assert.ok(Math.abs(f.preview - 4) < 0.05 && f.removed);
  assert.ok(f.model.includes("Wan Animate") && f.otherModel);
  return f.scenes.map(name => width + "-" + name);
});

async function references(page) {
  await page.addScriptTag({ path: createRequire(import.meta.url).resolve("mp4-muxer") });
  return page.evaluate(async () => {
    const width = 640, height = 360, fps = 12;
    const canvas = Object.assign(document.createElement("canvas"), { width, height });
    const g = canvas.getContext("2d");
    const target = new window.Mp4Muxer.ArrayBufferTarget();
    const muxer = new window.Mp4Muxer.Muxer({ target, fastStart: "in-memory", video: { codec: "avc", width, height, frameRate: fps } });
    let error;
    const encoder = new VideoEncoder({
      output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
      error: err => { error = err; },
    });
    encoder.configure({ codec: "avc1.42001f", width, height, framerate: fps, bitrate: 400000, avc: { format: "avc" } });
    const mark = (x, y, r, color) => {
      g.fillStyle = color;
      g.beginPath();
      g.arc(x, y, r, 0, 2 * Math.PI);
      g.fill();
    };
    let photo;
    for (let i = 0; i < fps * 4; i++) {
      const angle = 2 * Math.PI * i / (fps * 4);
      g.fillStyle = "#171a36";
      g.fillRect(0, 0, width, height);
      mark(320, 235, 78, "#ef9959");
      mark(320, 116, 55, "#f2e0ba");
      mark(300, 120, 8, "#101544");
      mark(337, 120, 8, "#101544");
      mark(320 + Math.cos(angle) * 156, 190 + Math.sin(angle) * 105, 27, "#658ff4");
      if (!i) photo = canvas.toDataURL("image/png").split(",")[1];
      const frame = new VideoFrame(canvas, { timestamp: Math.round(i * 1e6 / fps), duration: Math.round(1e6 / fps) });
      encoder.encode(frame, { keyFrame: i % fps === 0 });
      frame.close();
    }
    await encoder.flush();
    if (error) throw error;
    encoder.close();
    muxer.finalize();
    const clip = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result.split(",")[1]);
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(new Blob([target.buffer], { type: "video/mp4" }));
    });
    return { photo, clip };
  });
}

const { origin } = await disposableStudio();
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ["--disable-background-networking"] });
try {
  for (const [width, height] of widths) {
    const page = await browser.newPage({ viewport: { width, height }, hasTouch: width === 390, reducedMotion: "reduce", serviceWorkers: "block" });
    page.setDefaultTimeout(8000);
    const tag = "study-" + randomUUID().slice(0, 8);
    const imageName = tag + ".png", clipName = tag + ".mp4";
    const files = new Map();
    const f = { scenes: [], errors: [], uploads: 0, cleaned: 0 };
    const slot = key => page.locator('[data-slot-key="' + key + '"]');
    const find = (key, action) => slot(key).locator('button[aria-label^="' + action + '"]');
    const capture = async name => {
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(170);
      await page.screenshot({ path: out + "/" + width + "-" + name + ".png", animations: "disabled" });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width, name);
      f.scenes.push(name);
      console.log(width, name);
    };
    page.on("pageerror", err => f.errors.push(err.name));
    let retryOnce = true;
    await page.route("**/*", async route => {
      const req = route.request(), url = new URL(req.url());
      if (url.origin !== origin) return route.abort();
      if (["HEAD", "GET"].includes(req.method())) return route.continue();
      const name = req.headers()["x-file-name"];
      if (url.pathname === "/api/uploads" && req.method() === "POST" && [imageName, clipName].includes(name)) {
        if (name === imageName && retryOnce) {
          retryOnce = false;
          return route.fulfill({ status: 503, json: { error: "Upload interrupted. Try again." } });
        }
        const response = await route.fetch({ maxRedirects: 0 });
        if (response.status() === 201) {
          const file = await response.json();
          files.set(file.url, file.id);
          f.uploads++;
        }
        return route.fulfill({ response });
      }
      if (url.pathname === "/api/media/probe" && req.method() === "POST" && files.has(req.postDataJSON().url)) {
        const response = await route.fetch({ maxRedirects: 0 });
        if (response.ok()) {
          const { duration, width, height } = await response.json();
          f.probe = { duration, width, height };
        }
        return route.fulfill({ response });
      }
      if (/generations|uploads|assist|chat/.test(url.pathname)) f.errors.push("Unexpected write");
      return route.fulfill({ status: 403, json: { error: "No writes" } });
    });
    try {
      await page.goto(origin + "/api/status", { waitUntil: "domcontentloaded" });
      const { photo, clip } = await references(page);
      await page.goto(origin + "/motion-control", { waitUntil: "domcontentloaded" });
      const prompt = page.locator('textarea[aria-label="Prompt"]');
      const model = page.locator('[data-composer-toolbar] button[aria-label^="Model:"]');
      await model.waitFor();
      await prompt.waitFor();
      await capture("empty");
      f.model = await model.getAttribute("aria-label");
      f.slots = await page.locator("[data-slot-key]").evaluateAll(els => els.map(el => el.dataset.slotKey));
      const words = "A small puppet follows the moving light";
      await prompt.fill(words);
      await slot("image").locator("input[type=file]").setInputFiles({ name: imageName, mimeType: "image/png", buffer: Buffer.from(photo, "base64") });
      const retry = find("image", "Try again");
      await retry.waitFor();
      await capture("retry");
      await retry.click();
      await find("image", "Remove").waitFor();
      f.retried = !retryOnce && f.uploads === 1;
      const measured = page.waitForResponse(response => response.url() === origin + "/api/media/probe" && response.ok());
      await slot("video").locator("input[type=file]").setInputFiles({ name: clipName, mimeType: "video/mp4", buffer: Buffer.from(clip, "base64") });
      await measured;
      await find("video", "Remove").waitFor();
      f.summary = await page.getByText(/^Driving video · 4 s · 640×360/).first().innerText();
      await capture("inputs");
      await page.reload({ waitUntil: "domcontentloaded" });
      await find("video", "View").waitFor();
      await capture("retained");
      f.retainedPhoto = await find("image", "Remove").isVisible();
      f.retainedVideo = await find("video", "Remove").isVisible();
      f.retainedPrompt = (await prompt.inputValue()) === words;
      await find("video", "View").click();
      const preview = page.locator('[role=dialog] video:visible').last();
      await preview.waitFor();
      f.preview = await preview.evaluate(video => video.readyState ? video.duration : new Promise(resolve => video.addEventListener("loadedmetadata", () => resolve(video.duration), { once: true })));
      await capture("preview");
      await page.keyboard.press("Escape");
      await find("video", "Remove").click();
      await find("image", "Remove").click();
      await page.reload({ waitUntil: "domcontentloaded" });
      await model.waitFor();
      await capture("remove");
      f.removed = await page.locator('[data-slot-key] button[aria-label$=": upload"]').count() === 2;
      await model.click();
      await page.getByText(/Fun Control/i).first().waitFor();
      f.otherModel = true;
      await capture("models");
    } catch (error) {
      await page.screenshot({ path: out + "/failure.png", animations: "disabled" }).catch(() => {});
      console.warn("Failed", width, f);
      throw error;
    } finally {
      await page.close();
      for (const id of files.values()) {
        assert.match(id, /^[a-zA-Z0-9_-]+$/);
        const response = await fetch(origin + "/api/assets/" + id, { method: "DELETE", headers: { origin }, redirect: "error" });
        assert.equal(response.status, 204);
        f.cleaned++;
      }
    }
    await proof.record(width, f);
  }
  await proof.save();
} finally { await browser.close(); }
