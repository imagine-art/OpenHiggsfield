// node scripts/check-editor-export.mjs --run PORT   (disposable loopback demo only)
// node scripts/check-editor-export.mjs              (verify the previous result offline)
// Extends the export/download check from check-studio-flows.mjs with original calibration media.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { chromium } from "playwright-core";

const out = "coverage/editor-export/";
const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");
const screenNames = ["390-editor", "1440-editor", "390-library", "1440-library"];
const caption = "Across the horizon";
const widths = [[390, 844], [1440, 900]];
const movie = out + "film.mp4";
const report = out + "evidence.json";
const sources = () => Object.fromEntries([
  "captions.ts", "controls.tsx", "edit.ts", "editor.css", "film.ts", "index.tsx", "media.ts", "movie.ts", "projects.tsx", "requests.ts",
].map((name) => [name, digest(readFileSync("src/components/editor/" + name))]));

// Two sustained calibration signals, measured separately in the decoded mix.
function tone(frequency, duration) {
  const rate = 48000;
  const samples = Math.round(duration * rate);
  const bytes = Buffer.alloc(44 + samples * 2);
  bytes.write("RIFF");
  bytes.writeUInt32LE(bytes.length - 8, 4);
  bytes.write("WAVEfmt ", 8);
  bytes.writeUInt32LE(16, 16);
  bytes.writeUInt16LE(1, 20);
  bytes.writeUInt16LE(1, 22);
  bytes.writeUInt32LE(rate, 24);
  bytes.writeUInt32LE(rate * 2, 28);
  bytes.writeUInt16LE(2, 32);
  bytes.writeUInt16LE(16, 34);
  bytes.write("data", 36);
  bytes.writeUInt32LE(samples * 2, 40);
  for (let i = 0; i < samples; ++i) {
    const envelope = Math.min(1, i / 240, (samples - i) / 240);
    bytes.writeInt16LE(Math.round(12000 * envelope * Math.sin(2 * Math.PI * frequency * i / rate)), 44 + 2 * i);
  }
  return bytes;
}

// The lead-in is green. A successful trim removes it from the beginning of the exported movie.
async function inputs(context, id, origin) {
  const page = await context.newPage();
  try {
    await page.goto(origin + "/api/status");
    await page.addScriptTag({ path: createRequire(import.meta.url).resolve("mp4-muxer") });
    const shots = await page.evaluate(async () => {
      const width = 640, height = 360, fps = 24;
      const canvas = Object.assign(document.createElement("canvas"), { width, height });
      const g = canvas.getContext("2d");
      const target = new window.Mp4Muxer.ArrayBufferTarget();
      const muxer = new window.Mp4Muxer.Muxer({
        target, fastStart: "in-memory", video: { codec: "avc", width, height, frameRate: fps },
      });
      let failure;
      const encoder = new VideoEncoder({
        output: (chunk, metadata) => muxer.addVideoChunk(chunk, metadata),
        error: (err) => { failure = err; },
      });
      encoder.configure({ codec: "avc1.42001f", width, height, framerate: fps, bitrate: 1000000, avc: { format: "avc" } });
      function draw(sky, x) {
        g.fillStyle = sky;
        g.fillRect(0, 0, width, height);
        g.fillStyle = "#fff4e2";
        g.beginPath();
        g.arc(x, 135, 55, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = "#17172a";
        g.beginPath();
        g.moveTo(0, 245);
        g.lineTo(220, 190);
        g.lineTo(380, 250);
        g.lineTo(width, 175);
        g.lineTo(width, height);
        g.lineTo(0, height);
        g.fill();
      }
      for (let i = 0; i < 60; ++i) {
        draw(i < 10 ? "#00ba55" : "#d83e2c", 80 + i * 8);
        const frame = new VideoFrame(canvas, { timestamp: Math.round(i * 1e6 / fps), duration: Math.round(1e6 / fps) });
        encoder.encode(frame, { keyFrame: i % fps === 0 });
        frame.close();
        if (i % 12 === 11) await encoder.flush();
        if (failure) throw failure;
      }
      await encoder.flush();
      encoder.close();
      muxer.finalize();
      draw("#2445c6", 530);
      const video = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(new Blob([target.buffer], { type: "video/mp4" }));
      });
      return [video, canvas.toDataURL()];
    });
    const base64 = (data) => Buffer.from(data.split(",")[1], "base64");
    return [
      { name: id + "-sunset.mp4", mimeType: "video/mp4", buffer: base64(shots[0]) },
      { name: id + "-night.png", mimeType: "image/png", buffer: base64(shots[1]) },
      { name: id + "-low.wav", mimeType: "audio/wav", buffer: tone(320, 2.2) },
      { name: id + "-high.wav", mimeType: "audio/wav", buffer: tone(910, 1) },
    ];
  } finally {
    await page.close();
  }
}

async function inspect(page, url) {
  return page.evaluate(async (src) => {
    const video = document.createElement("video");
    video.preload = "auto";
    const event = (name) => new Promise((resolve, reject) => {
      video.addEventListener(name, resolve, { once: true });
      video.onerror = () => reject(new Error("Could not decode the Library video"));
    });
    const loaded = event("loadeddata");
    video.src = src;
    await loaded;
    const frame = Object.assign(document.createElement("canvas"), { width: 640, height: 360 });
    const g = frame.getContext("2d", { willReadFrequently: true });
    const probes = [];
    for (const at of [0.1, 0.8, 1.35, 2.1]) {
      const moved = event("seeked");
      video.currentTime = at;
      await moved;
      g.drawImage(video, 0, 0, frame.width, frame.height);
      const rgb = Array.from(g.getImageData(20, 20, 1, 1).data).slice(0, 3);
      const pixels = g.getImageData(0, 280, 640, 80).data;
      let yellow = 0;
      for (let i = 0; i < pixels.length; i += 4) {
        if (pixels[i] > 180 && pixels[i + 1] > 155 && pixels[i + 2] < 140) ++yellow;
      }
      probes.push({ at, rgb, yellow });
    }
    const ctx = new OfflineAudioContext(1, 1, 48000);
    const decoded = await ctx.decodeAudioData(await (await fetch(src)).arrayBuffer());
    const channel = decoded.getChannelData(0);
    const level = (start, frequency) => {
      const samples = Math.round(decoded.sampleRate * 0.2);
      let real = 0, imaginary = 0;
      for (let i = 0; i < samples; ++i) {
        const phase = 2 * Math.PI * frequency * i / decoded.sampleRate;
        const value = channel[Math.round(start * decoded.sampleRate) + i];
        real += value * Math.cos(phase);
        imaginary += value * Math.sin(phase);
      }
      return 2 * Math.hypot(real, imaginary) / samples;
    };
    const mix = [0.15, 0.8, 1.8, 2.25].map((at) => ({ at, low: level(at, 320), high: level(at, 910) }));
    return { width: video.videoWidth, height: video.videoHeight, duration: video.duration, probes, mix };
  }, url);
}

function validate(result) {
  const { project, decoded, upload, download, timeline } = result;
  assert.deepEqual(result.sources, sources(), "Editor changed since the export. Repeat the browser run.");
  const [video, image] = project.clips;
  const [low, high] = project.sounds;
  assert.equal(video.kind, "video");
  assert.equal(video.from, 0.5);
  assert.equal(video.length, 1.6);
  assert.deepEqual(video.transition, { kind: "fade", length: 0.5, to: image.id });
  assert.equal(image.kind, "image");
  assert.equal(image.start, 1.1);
  assert.equal(image.length, 1.4);
  assert.equal(low.volume, 0.5);
  assert.equal(high.volume, 0.25);
  assert.equal(high.start, 0.5);
  assert.equal(project.captions[0].start, 0.3);
  assert.equal(project.captions[0].length, 0.9);
  assert.equal(project.captions[0].text, caption);
  assert.equal(project.captionStyle, "yellow");
  assert.equal(decoded.width, 1920);
  assert.equal(decoded.height, 1080);
  // The MP4 container includes AAC priming and trailing padding on macOS.
  assert(Math.abs(decoded.duration - 2.5) < 0.1);
  const [opening, captioned, overlap, ending] = decoded.probes;
  assert(opening.rgb[0] > 175 && opening.rgb[1] < 110, "The green leader was not trimmed");
  assert(captioned.yellow > 75 && opening.yellow < 15 && ending.yellow < 15, "Unexpected burned-in caption timing");
  assert(overlap.rgb[0] > 80 && overlap.rgb[2] > 80, "Cross-fade missing");
  assert(ending.rgb[2] > 160 && ending.rgb[0] < 90, "Second shot missing");
  const [first, both, last, tail] = decoded.mix;
  assert(first.low > 0.08 && first.high < 0.005, "Early audio does not match the mix");
  assert(both.high > 0.035 && both.low / both.high > 1.7 && both.low / both.high < 2.3, "Track gain mismatch");
  assert(last.low > 0.08 && last.high < 0.005 && tail.low < 0.005 && tail.high < 0.005, "Unexpected audio tail");
  assert.equal(upload, download);
  assert.equal(result.reopened.assetId, result.asset);
  assert.equal(result.reopened.kind, "video");
  assert(Math.abs(result.reopened.full - decoded.duration) < 0.01);
  const bytes = readFileSync(movie);
  assert.equal(bytes.toString("ascii", 4, 8), "ftyp");
  assert.equal(digest(bytes), download);
  for (const name of screenNames) {
    const png = readFileSync(out + name + ".png");
    const width = Number(name.split("-")[0]);
    assert.equal(png.readUInt32BE(16), width);
    assert.equal(result.screens[name], digest(png));
    if (name.endsWith("-editor")) {
      assert(timeline[width].separate, "An overlapping sound covers another sound at " + width);
      assert(timeline[width].thumbnail >= video.from && timeline[width].thumbnail < video.from + video.length);
    }
  }
  console.log("Verified trimmed video, transition, timed caption, mixed audio, reopened edit and identical Library MP4.", digest(bytes));
}

async function run(port) {
  assert.match(port ?? "", /^\d{1,5}$/);
  const origin = "http://127.0.0.1:" + port;
  const status = await fetch(origin + "/api/status", { redirect: "error" });
  assert.equal((await status.json()).demoMode, "on", "Use a disposable local demo.");
  mkdirSync(out, { recursive: true });
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  const id = "Horizon-" + Date.now().toString(36);
  const screens = {};
  const timeline = {};
  const errors = [];
  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce", serviceWorkers: "block" });
    context.setDefaultTimeout(20000);
    await context.route("**/*", (route) => {
      const req = route.request();
      const url = new URL(req.url());
      if (["blob:", "data:"].includes(url.protocol)) return route.continue();
      if (url.origin !== origin) return route.abort();
      if (["GET", "HEAD"].includes(req.method())) return route.continue();
      if (req.method() === "POST" && ["/api/uploads", "/api/edits"].includes(url.pathname)) return route.continue();
      if (req.method() === "PATCH" && url.pathname.startsWith("/api/edits/")) return route.continue();
      if (url.pathname.includes("generation")) errors.push("Unexpected generation request");
      return route.abort();
    });
    const page = await context.newPage();
    page.on("pageerror", (error) => errors.push(error.message));
    const button = (name) => page.getByRole("button", { name, exact: typeof name === "string" });
    const field = (name) => page.getByLabel(name, { exact: true });
    const range = async (name, value) => {
      await field(name).fill(String(value));
      assert.equal(Number(await field(name).inputValue()), value);
    };
    const seconds = async (name, value) => {
      await field(name).fill(String(value));
      await field(name).press("Enter");
    };
    const capture = async (area) => {
      for (const [width, height] of widths) {
        await page.setViewportSize({ width, height });
        await page.evaluate(async () => {
          await document.fonts.ready;
          await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
        });
        const name = width + "-" + area;
        assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), name + " overflow");
        if (area === "editor") {
          timeline[width] = await page.evaluate(() => {
            const [a, b] = [...document.querySelectorAll(".track-sound .clip-audio")].map((el) => el.getBoundingClientRect());
            return {
              separate: a.height > 0 && b.height > 0 && (a.bottom <= b.top || b.bottom <= a.top),
              thumbnail: document.querySelector(".clip-video video").currentTime,
            };
          });
        }
        screens[name] = digest(await page.screenshot({ path: out + name + ".png", animations: "disabled" }));
      }
    };
    try {
      const [video, image, low, high] = await inputs(context, id, origin);
      // Place one sound in the Library to exercise the user-facing picker as well as file import.
      const seed = await context.request.post(origin + "/api/uploads", {
        headers: { "content-type": high.mimeType, "x-file-name": encodeURIComponent(high.name), origin },
        data: high.buffer, maxRedirects: 0,
      });
      assert(seed.ok(), "Could not store the test sound (" + seed.status() + ")");
      await Promise.all([
        page.waitForResponse((r) => r.url() === origin + "/api/edits" && r.request().method() === "GET" && r.ok()),
        page.goto(origin + "/editor"),
      ]);
      const editor = page.locator(".timeline-editor");
      await editor.getByRole("button", { name: "Add from Library" }).waitFor();
      await editor.locator("input[type=file][multiple]").first().setInputFiles([video, image, low]);
      await editor.locator(".clip-audio").waitFor();
      await field("Name").fill(id);
      await editor.locator(".clip-video").click();
      await range("Starts inside the file at", 0.5);
      await range("Length", 1.6);
      await editor.locator(".clip-image").click();
      await range("Length", 1.4);
      await editor.locator(".clip-audio").click();
      await range("Volume", 0.5);
      await button("Add from Library").click();
      const picker = page.getByRole("dialog", { name: "Add from Library" });
      await picker.getByRole("tab", { name: "Audio" }).click();
      await picker.getByRole("button", { name: high.name }).click();
      await editor.locator(".clip-audio").nth(1).click();
      await seconds("Start (s)", 0.5);
      await range("Volume", 0.25);
      await button(/^Transition 1/).click();
      await field("Transition").selectOption("fade");
      await button("Done").click();
      await button("Add caption").click();
      await field("Caption text").fill(caption);
      await seconds("Start (s)", 0.3);
      await seconds("End (s)", 1.2);
      await field("Caption style").selectOption("yellow");
      await editor.getByText("Saved", { exact: true }).waitFor();
      const editId = new URL(page.url()).searchParams.get("id");
      assert(editId);
      const before = await context.request.get(origin + "/api/edits/" + encodeURIComponent(editId), { maxRedirects: 0 });
      assert(before.ok());
      const { doc: project } = await before.json();
      await page.getByRole("link", { name: "Edits", exact: true }).click();
      await page.getByRole("link", { name: "Open " + id }).click();
      await button(/Transition 1 .*Cross-fade/).waitFor();
      await editor.locator(".clip-caption").getByText(caption, { exact: true }).waitFor();
      assert.equal(await editor.locator(".clip-audio").count(), 2);
      assert.equal(await field("Name").inputValue(), id);
      await button("Play").click();
      await page.waitForFunction(() => Number(document.querySelector('[aria-label="Playhead"]')?.getAttribute("aria-valuenow")) > 0.55);
      await button("Pause").click();
      await capture("editor");
      const [download, response] = await Promise.all([
        page.waitForEvent("download", { timeout: 120000 }),
        page.waitForResponse((r) => r.url() === origin + "/api/uploads" && r.request().method() === "POST", { timeout: 120000 }),
        button("Export MP4").click(),
      ]);
      assert(response.ok(), "Saving MP4 to Library failed");
      assert.equal(download.suggestedFilename(), id + ".mp4");
      await download.saveAs(movie);
      const bytes = readFileSync(movie);
      const asset = await response.json();
      assert.match(asset.url, /^\/api\/files\//);
      const saved = await context.request.get(origin + asset.url, { maxRedirects: 0 });
      assert(saved.ok());
      const copy = await saved.body();
      assert(copy.equals(bytes), "Export and Library bytes differ");
      const decoded = await inspect(page, asset.url);
      await page.goto(origin + "/library?tab=uploads");
      const card = button(new RegExp("Open .*" + id + "[.]mp4")).first();
      await card.waitFor();
      await card.press("Enter");
      const preview = page.getByRole("dialog").locator("video").filter({ visible: true }).first();
      await preview.waitFor();
      assert.equal(await preview.evaluate((media) => new URL(media.currentSrc || media.src).pathname), asset.url);
      await capture("library");
      await page.getByRole("dialog").getByRole("button", { name: /^All \d+ actions/ }).click();
      await page.getByRole("dialog").locator('[data-action="editor"]:visible').first().click();
      await editor.locator(".clip-video").waitFor();
      await editor.getByText("Saved", { exact: true }).waitFor();
      const reopenedId = new URL(page.url()).searchParams.get("id");
      assert(reopenedId && reopenedId !== editId);
      const handoff = await context.request.get(origin + "/api/edits/" + encodeURIComponent(reopenedId), { maxRedirects: 0 });
      assert(handoff.ok());
      const [reopened] = (await handoff.json()).doc.clips;
      assert.deepEqual(errors, []);
      const result = {
        created: new Date().toISOString(), browser: browser.version(), sources: sources(),
        editId, project, decoded, timeline, reopened, asset: asset.url, upload: digest(copy), download: digest(bytes), screens,
      };
      validate(result);
      writeFileSync(report, JSON.stringify(result, null, 2) + "\n");
    } catch (error) {
      await page.screenshot({ path: out + "failure.png" }).catch(() => {});
      console.error(errors);
      throw error;
    }
  } finally {
    await browser.close();
  }
}

if (process.argv.length === 4 && process.argv[2] === "--run") await run(process.argv[3]);
else if (process.argv.length === 2) validate(JSON.parse(readFileSync(report, "utf8")));
else throw new Error("Expected no arguments or --run PORT.");
