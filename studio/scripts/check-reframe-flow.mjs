// Disposable loopback owner build only. Inputs come from the local campaign export.
// The desktop pass is silent, the phone pass adds one quiet generated calibration tone.
import assert from "node:assert/strict";
import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "playwright-core";

const [command, port, ...extra] = process.argv.slice(2);
const origin = "http://127.0.0.1:" + port;
const output = (key) => join(process.env.REFRAME_REVIEW || "coverage/reframe", key);
const widths = [1440, 390];
const shots = ["studio", "model", "settings", "empty", "preview", "crop", "crop-result", "fit", "restored", "outage", "stopped", "exported", "saved", "library", "alternate"];
const sourceName = (w) => "reframe-study-" + w + ".mp4";

// Make this short AV fixture in the isolated browser. The oscillator is routed only into the recording.
async function withTone(page, clip) {
  const bytes = await page.evaluate(async (source) => {
    const input = document.createElement("video");
    input.muted = input.playsInline = true;
    const ready = new Promise((resolve, reject) => { input.onloadeddata = resolve; input.onerror = reject; });
    input.src = URL.createObjectURL(new Blob([Uint8Array.from(atob(source), (s) => s.charCodeAt(0))], { type: "video/mp4" }));
    await ready;
    const context = new AudioContext({ sampleRate: 48000 });
    const output = context.createMediaStreamDestination();
    const tone = context.createOscillator(), gain = context.createGain();
    tone.frequency.value = 440;
    gain.gain.value = 0.04;
    tone.connect(gain).connect(output);
    await context.resume();
    const stream = input.captureStream();
    stream.addTrack(output.stream.getAudioTracks()[0]);
    const format = ["video/mp4;codecs=avc1.420028,mp4a.40.2", "video/mp4"].find((kind) => MediaRecorder.isTypeSupported(kind));
    if (!format) throw new Error("A Chromium build that records MP4 is required for the AV test.");
    const parts = [];
    const recorder = new MediaRecorder(stream, { mimeType: format, videoBitsPerSecond: 1600000 });
    recorder.ondataavailable = (e) => parts.push(e.data);
    const done = new Promise((resolve, reject) => { recorder.onstop = resolve; recorder.onerror = reject; });
    const ended = new Promise((resolve) => { input.onended = resolve; });
    recorder.start();
    tone.start();
    await input.play();
    await ended;
    recorder.stop();
    await done;
    tone.stop();
    await context.close();
    URL.revokeObjectURL(input.src);
    const reader = new FileReader();
    const data = new Promise((resolve, reject) => { reader.onload = () => resolve(reader.result.split(",")[1]); reader.onerror = reject; });
    reader.readAsDataURL(new Blob(parts, { type: "video/mp4" }));
    return data;
  }, clip.toString("base64"));
  return Buffer.from(bytes, "base64");
}

async function inspect(page, video) {
  return page.evaluate(async (data) => {
    const bytes = Uint8Array.from(atob(data), (ch) => ch.charCodeAt(0));
    const clip = document.createElement("video");
    const ready = new Promise((resolve, reject) => { clip.onloadeddata = resolve; clip.onerror = reject; });
    clip.src = URL.createObjectURL(new Blob([bytes], { type: "video/mp4" }));
    await ready;
    const seek = new Promise((resolve, reject) => { clip.onseeked = resolve; clip.onerror = reject; });
    clip.currentTime = 1.2;
    await seek;
    const sample = document.createElement("canvas");
    sample.width = 64;
    sample.height = 36;
    const ctx = sample.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(clip, 0, 0, 64, 36);
    function average(x) {
      const colors = ctx.getImageData(x, 3, 2, 30).data.filter((_, i) => i % 4 !== 3);
      return Math.round(colors.reduce((a, b) => a + b, 0) / colors.length);
    }
    const summary = { width: clip.videoWidth, height: clip.videoHeight, seconds: clip.duration,
      audio: false, hz: 0, edge: Math.round((average(1) + average(61)) / 2), middle: average(31) };
    const audio = await new OfflineAudioContext(1, 48000, 48000).decodeAudioData(bytes.buffer).catch(() => null);
    if (audio) {
      const samples = audio.getChannelData(0).subarray(48000, 96000);
      summary.audio = samples.some((n) => Math.abs(n) > 0.005);
      // Count complete cycles, rejecting small zero-crossing spikes from the AAC encoder.
      let negative = false;
      for (const sample of samples) {
        if (sample < -.01) negative = true;
        if (negative && sample > .01) {
          summary.hz++;
          negative = false;
        }
      }
    }
    URL.revokeObjectURL(clip.src);
    return summary;
  }, video.toString("base64"));
}

async function exercise(browser, width) {
  const page = await browser.newPage({ viewport: { width, height: width === 390 ? 844 : 960 }, serviceWorkers: "block", reducedMotion: "reduce" });
  const errors = [], files = [];
  const labels = [sourceName(width), "reframed-16x9.mp4"];
  let block = "";
  page.setDefaultTimeout(17000);
  page.on("pageerror", (e) => errors.push(e.message));
  await page.context().route("**/*", async (route) => {
    const req = route.request(), url = new URL(req.url());
    if (url.origin !== origin) return route.abort();
    if (block && url.pathname === block && req.resourceType() === "fetch") {
      block = "";
      return route.abort();
    }
    if (!["GET", "HEAD"].includes(req.method()) && url.pathname.startsWith("/api/")) {
      if (url.pathname === "/api/uploads" && req.method() === "POST" && files.length < 2 &&
          req.headers()["content-type"] === "video/mp4" && req.headers()["x-file-name"] === labels[files.length]) {
        const response = await route.fetch({ maxRedirects: 0 });
        if (response.ok()) {
          const asset = await response.json();
          if (asset.source === "upload" && asset.kind === "video" && asset.name === labels[files.length] &&
              /^[\w-]+$/.test(asset.id) && asset.url.startsWith("/api/files/uploads/")) files.push(asset);
          else errors.push("Unrecognized upload");
        }
        return route.fulfill({ response });
      }
      if (url.pathname === "/api/media/probe" && files.some((file) => req.postData()?.includes(file.url))) return route.continue();
      if (/^\/api\/(uploads|jobs|generations|assets|providers|shares)/.test(url.pathname)) errors.push("Unexpected request " + url.pathname);
      return route.abort();
    }
    return route.continue();
  });

  const go = async (where) => {
    const response = await page.goto(origin + where, { waitUntil: "domcontentloaded" });
    assert.equal(response.status(), 200);
  };
  const shot = async (name) => {
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(300);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll("[role=dialog]")].every((el) => el.scrollWidth <= el.clientWidth + 1)), "Overflow " + name);
    await page.screenshot({ path: output(width + "-" + name + ".png") });
  };
  const open = page.getByRole("button", { name: "Crop or fit locally" });
  const dialog = page.getByRole("dialog", { name: "Crop or fit locally" });
  const button = (name) => dialog.getByRole("button", { name, exact: true });
  const position = dialog.getByRole("slider", { name: "Frame position" });
  const play = async (locator) => {
    await locator.evaluate(async (video) => {
      const prior = video.muted;
      video.muted = true;
      await video.play();
      await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error("Video did not play")), 8000);
        function frame() {
          if (video.currentTime < .38 || video.readyState < 2) return requestAnimationFrame(frame);
          clearTimeout(timer);
          video.pause();
          video.muted = prior;
          resolve();
        }
        frame();
      });
    });
  };
  const preview = dialog.locator('video[aria-label="Framing preview"]');
  const resultPlayer = dialog.locator('video[aria-label="Exported clip"]');
  try {
    await go("/reframe");
    const raw = await readFile(join(process.env.CAMPAIGN_CLIPS || "coverage/ad-campaign", width + "-clip.mp4"));
    const buffer = width === 390 ? await withTone(page, raw) : raw;
    const input = await inspect(page, buffer);
    assert.deepEqual([input.width, input.height, input.audio], [720, 1280, width === 390]);
    assert.ok(input.seconds >= 4.8 && input.seconds <= 5.5);
    if (input.audio) assert.ok(Math.abs(input.hz - 440) < 5, JSON.stringify(input));
    await writeFile(output(width + "-input.mp4"), buffer);
    const composer = page.locator("[data-composer]:visible").first();
    const model = composer.getByRole("button", { name: /^Model:/ }).first();
    const settings = composer.getByRole("button", { name: /^Settings:/ }).first();
    await open.waitFor();
    await model.waitFor();
    await shot("studio");
    const selectedModel = await model.getAttribute("aria-label");
    assert.match(selectedModel, /Reframe|Wan|VACE/i);
    await model.click();
    await page.getByRole("dialog").first().waitFor();
    await shot("model");
    await page.keyboard.press("Escape");
    await page.getByRole("dialog").first().waitFor({ state: "hidden" });
    await settings.click();
    await page.getByRole("dialog").first().waitFor();
    await shot("settings");
    await page.keyboard.press("Escape");
    await page.getByRole("dialog").first().waitFor({ state: "hidden" });
    await open.click();
    assert.equal(await button("Export clip").isDisabled(), true);
    await shot("empty");
    await dialog.locator("[data-slot-key='local-reframe'] input[type=file]").setInputFiles({ name: labels[0], mimeType: "video/mp4", buffer });
    await dialog.getByText(/720 × 1280 · /).waitFor();
    await play(preview);
    await shot("preview");
    for (const ratio of ["1:1", "4:5", "4:3", "3:4", "9:16", "16:9"]) {
      await button(ratio).click();
      assert.equal(await button(ratio).getAttribute("aria-pressed"), "true");
    }
    await position.press("ArrowLeft");
    assert.equal(await position.inputValue(), "49");
    await shot("crop");
    await dialog.getByRole("switch", { name: "Mute" }).click();
    await button("Export clip").click();
    await resultPlayer.waitFor({ timeout: 60000 });
    await play(resultPlayer);
    const mp4 = dialog.getByRole("link", { name: "Download MP4" });
    const [cropFile] = await Promise.all([page.waitForEvent("download"), mp4.click()]);
    const crop = await readFile(await cropFile.path());
    const cropped = await inspect(page, crop);
    assert.deepEqual([cropped.width, cropped.height, cropped.audio], [1280, 720, false]);
    assert.ok(Math.abs(cropped.seconds - input.seconds) < 0.15);
    await writeFile(output(width + "-crop.mp4"), crop);
    await shot("crop-result");
    await dialog.getByRole("switch", { name: "Mute" }).click();
    await button("Fit").click();
    await dialog.getByText(/Horizontal position/).waitFor();
    await shot("fit");
    await page.reload({ waitUntil: "domcontentloaded" });
    await open.click();
    await dialog.getByText(/720 × 1280 · /).waitFor();
    assert.equal(await position.inputValue(), "49");
    assert.equal(await button("Fit").getAttribute("aria-pressed"), "true");
    assert.equal(await button("16:9").getAttribute("aria-pressed"), "true");
    await play(preview);
    await shot("restored");
    block = files[0].url;
    await button("Export clip").click();
    await dialog.getByRole("alert").waitFor();
    assert.equal(block, "");
    await shot("outage");
    await button("Try again").click();
    await page.waitForFunction(() => {
      const meter = document.querySelector("progress[aria-label='Export progress']");
      return meter && meter.value > 0 && meter.value < 100;
    });
    await button("Stop").click();
    await dialog.getByRole("alert").filter({ hasText: "Stopped" }).waitFor();
    await shot("stopped");
    await button("Try again").click();
    const link = dialog.getByRole("link", { name: "Download MP4" });
    await link.waitFor({ timeout: 60000 });
    await play(resultPlayer);
    await shot("exported");
    const [download] = await Promise.all([page.waitForEvent("download"), link.click()]);
    const result = await readFile(await download.path());
    const media = await inspect(page, result);
    assert.deepEqual([media.width, media.height, media.audio], [1280, 720, input.audio]);
    assert.ok(Math.abs(media.seconds - input.seconds) < 0.15);
    if (input.audio) assert.ok(Math.abs(media.hz - input.hz) < 6);
    assert.ok(media.edge < 24 && media.middle > media.edge + 16 && cropped.edge > media.edge + 16,
      "Crop should fill the frame and fit should keep dark margins");
    await writeFile(output(width + "-fit.mp4"), result);
    await button("Save to Library").click();
    const view = dialog.getByRole("link", { name: "Open in Library" });
    await view.waitFor();
    assert.equal(files.length, 2);
    await shot("saved");
    const saved = await page.request.get(origin + files[1].url, { maxRedirects: 0 });
    assert.ok(result.equals(await saved.body()));
    await view.click();
    await page.waitForURL((url) => url.pathname === "/library" && url.searchParams.get("open") === files[1].id);
    const viewer = page.getByRole("dialog").filter({ has: page.getByRole("group", { name: "Frame tools" }) });
    const savedVideo = viewer.locator("video[src*='" + files[1].url + "']");
    await savedVideo.waitFor();
    await play(savedVideo);
    assert.equal(await savedVideo.evaluate((video) => video.videoWidth), 1280);
    await shot("library");
    await go("/ai/video/reframe");
    await open.click();
    await dialog.getByText(/720 × 1280 · /).waitFor();
    assert.equal(await button("Fit").getAttribute("aria-pressed"), "true");
    await play(preview);
    await shot("alternate");
    assert.deepEqual(errors, []);
    return { input, media, cropped, cropBytes: crop.length, selectedModel, stopped: true, saved: true, outage: true, bytes: result.length };
  } catch (e) {
    console.error(page.url(), errors, files.map((f) => f.name), (await page.locator("body").innerText().catch(() => "")).slice(0, 690));
    await page.screenshot({ path: output(width + "-diagnostic.png") }).catch(() => {});
    throw e;
  } finally {
    const codes = [];
    for (const file of files) codes.push((await page.request.delete(origin + "/api/assets/" + file.id, { maxRedirects: 0 })).status());
    await page.close();
    assert.ok(codes.every((n) => n === 204), "Inspect the test uploads on this disposable copy.");
  }
}

if (command) {
  assert.ok(command === "--run" && /^\d+$/.test(port) && Number(port) > 0 && Number(port) < 65536 && !extra.length);
  const status = await (await fetch(origin + "/api/status", { redirect: "error" })).json();
  assert.ok(!status.pool && !status.remote && !status.ownerGpu && !status.viewer, "Use a disposable local owner copy.");
  await mkdir(output(""), { recursive: true });
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ["--disable-background-networking", "--autoplay-policy=no-user-gesture-required"] });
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
  assert.ok(row.saved && row.stopped && row.outage);
  assert.deepEqual([row.input.width, row.input.height, row.media.width, row.media.height], [720, 1280, 1280, 720]);
  assert.ok(Math.abs(row.media.seconds - row.input.seconds) < 0.15);
  assert.equal(row.media.audio, width === 390);
  if (row.media.audio) assert.ok(Math.abs(row.media.hz - 440) < 6);
  assert.ok(row.media.edge < 24 && row.cropped.edge > row.media.edge + 16);
  const crop = await readFile(output(width + "-crop.mp4"));
  assert.equal(crop.length, row.cropBytes);
  assert.equal(crop.subarray(4, 8).toString(), "ftyp");
  assert.deepEqual([row.cropped.width, row.cropped.height, row.cropped.audio], [1280, 720, false]);
  const file = await readFile(output(width + "-fit.mp4"));
  assert.equal(file.length, row.bytes);
  assert.equal(file.subarray(4, 8).toString(), "ftyp");
  for (const shot of shots) assert.ok((await stat(output(width + "-" + shot + ".png"))).size > 10000);
}
console.log(JSON.stringify(result));
