// Default verifies an earlier result offline. Only --run starts speech and writes to the Library.
// CHROMIUM_PATH=/path/to/chrome node scripts/check-local-speech.mjs --ui PORT
// CHROMIUM_PATH=/path/to/chrome node scripts/check-local-speech.mjs --run PORT --models DIR [--runtime DIR]
// Use a disposable local studio with demo mode off. The model and voice must already exist.
// Without --runtime the three pinned support files may come from jsDelivr.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "playwright-core";
import { filename, speechFiles, voices } from "../src/components/audio-tools/voice/files.ts";

// Set STUDIO_TEST_VOICE to check another Kokoro voice with the same sentence.
const voice = process.env.STUDIO_TEST_VOICE || "af_heart";
assert(Object.hasOwn(voices, voice), "Select an installed voice");
const out = "coverage/local-speech" + (voice === "af_heart" ? "" : "-" + voice);
const files = speechFiles(voice);
const prompt = "A little blue boat sailed past the lighthouse at sunset.";
const model = "Kokoro-82M v1.0 quantized";
const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");
const output = (name) => join(out, name);
const evidencePath = output("evidence.json");
const [mode, port, modelsFlag, modelDir, runtimeFlag, runtimeDir, ...extra] = process.argv.slice(2);

function checkAudio(bytes) {
  assert.equal(bytes.toString("ascii", 0, 4), "RIFF");
  assert.equal(bytes.readUInt32LE(4), bytes.length - 8);
  assert.equal(bytes.toString("ascii", 8, 16), "WAVEfmt ");
  assert.equal(bytes.readUInt16LE(20), 1, "Expected PCM");
  assert.equal(bytes.readUInt16LE(22), 1, "Expected mono");
  assert.equal(bytes.readUInt32LE(24), 24000);
  assert.equal(bytes.readUInt16LE(34), 16);
  assert.equal(bytes.toString("ascii", 36, 40), "data");
  assert.equal(bytes.readUInt32LE(40), bytes.length - 44);
  const samples = (bytes.length - 44) / 2;
  assert(samples >= 24000 && samples <= 24000 * 20, "Unexpected duration for the test sentence");
  let squares = 0;
  for (let i = 44; i < bytes.length; i += 2) squares += (bytes.readInt16LE(i) / 32768) ** 2;
  const rms = Math.sqrt(squares / samples);
  assert(rms > 0.001 && rms < 0.95, "Silent or clipped output");
  return { sha256: digest(bytes), bytes: bytes.length, duration: samples / 24000, rms };
}

function verifyEvidence() {
  assert(existsSync(evidencePath), "No real speech result saved yet. Run this check explicitly with --run PORT --models DIR.");
  const evidence = JSON.parse(readFileSync(evidencePath, "utf8"));
  assert.equal(evidence.prompt, prompt);
  assert.equal(evidence.real.kind, "video-or-audio");
  assert.equal(evidence.real.model, model);
  assert.equal(evidence.real.licence, "Apache-2.0");
  assert(evidence.real.seconds > 0);
  assert.deepEqual(evidence.files, files);
  assert.deepEqual(evidence.audio, checkAudio(readFileSync(output("voice.wav"))));
  assert.equal(evidence.librarySha256, evidence.audio.sha256);
  assert.match(evidence.asset, /^\/api\/files\//);
  assert.equal(evidence.clip.assetId, evidence.asset);
  assert.equal(evidence.clip.kind, "audio");
  assert.equal(evidence.clip.start, 0);
  assert(Math.abs(evidence.clip.length - evidence.audio.duration) < 0.05);
  assert(Math.abs(evidence.played - evidence.audio.duration) < 0.05);
  for (const [name, width] of [["390-speech", 390], ["1440-speech", 1440], ["saved", 1440], ["edit", 1440]]) {
    const png = readFileSync(output(name + ".png"));
    assert.equal(png.toString("ascii", 1, 4), "PNG");
    assert.equal(png.readUInt32BE(16), width);
    assert.equal(digest(png), evidence.screens[name]);
  }
  console.log("Verified speech, playback, the Library copy and reopened edit.", evidence.real, evidence.audio);
}

function localSelection() {
  const paths = [];
  const downloads = [];
  for (const spec of files) {
    const weight = new URL(spec.url).hostname === "huggingface.co";
    const path = resolve(weight ? modelDir : runtimeDir ?? modelDir, filename(spec));
    if (!weight && !runtimeDir && !existsSync(path)) {
      assert.equal(new URL(spec.url).hostname, "cdn.jsdelivr.net");
      downloads.push(spec.url);
      continue;
    }
    assert.equal(statSync(path).size, spec.size, "Unexpected file size for " + filename(spec));
    assert.equal(digest(readFileSync(path)), spec.sha256, "Unexpected SHA-256 for " + filename(spec));
    paths.push(path);
  }
  return { paths, downloads };
}

async function run() {
  assert.match(port ?? "", /^\d{1,5}$/);
  assert(Number(port) > 0 && Number(port) < 65536);
  const origin = "http://127.0.0.1:" + Number(port);
  const real = mode === "--run";
  const { paths, downloads } = real ? localSelection() : { paths: [], downloads: [] };
  const status = await fetch(origin + "/api/status", { redirect: "error" });
  assert(status.ok, "Expected a local studio on the given port");
  if (real) assert.equal((await status.json()).demoMode, "off", "Use a local studio with demo mode off.");
  mkdirSync(out, { recursive: true });
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  const screens = {};
  const errors = [];
  let uploads = 0;
  let edits = 0;
  try {
    const context = await browser.newContext({ reducedMotion: "reduce", serviceWorkers: "block" });
    // The first visit on a development server compiles both the studio and the editor.
    context.setDefaultTimeout(90000);
    await context.route("**/*", (route) => {
      const req = route.request();
      const url = new URL(req.url());
      if (url.protocol === "blob:" || url.protocol === "data:") return route.continue();
      if (url.origin !== origin) {
        if (downloads.includes(url.href) && req.method() === "GET") return route.continue();
        if (url.hostname === "huggingface.co" || url.hostname === "cdn.jsdelivr.net") errors.push("Unexpected external model request");
        return route.abort();
      }
      if (["GET", "HEAD"].includes(req.method())) return route.continue();
      if (real && req.method() === "POST" && url.pathname === "/api/uploads" && ++uploads === 1) return route.continue();
      if (real && req.method() === "POST" && url.pathname === "/api/edits" && ++edits === 1) return route.continue();
      if (url.pathname.includes("generation")) errors.push("Unexpected generation API request");
      return route.abort();
    });
    const page = await context.newPage();
    page.on("pageerror", (e) => errors.push(e.message));
    const dialog = page.getByRole("dialog", { name: "Turn text into a voice" });
    const make = dialog.getByRole("button", { name: "Make voice", exact: true });
    const consent = dialog.getByRole("checkbox");
    const picker = dialog.getByLabel("Local voice files");
    const advanced = dialog.locator("summary");
    const settle = () => page.evaluate(async () => {
      await document.fonts.ready;
      await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
    });
    const capture = async (name) => {
      await settle();
      const file = output((real ? "" : "ui-") + name + ".png");
      screens[name] = digest(await page.screenshot({ path: file, animations: "disabled" }));
    };
    try {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto(origin + "/audio/speech", { waitUntil: "domcontentloaded" });
      const trigger = page.getByRole("button", { name: "Free browser voice", exact: true }).first();
      await trigger.waitFor();
      await settle();
      await trigger.click();
      await dialog.getByLabel("Words to read").fill(prompt);
      assert(await make.isDisabled(), "Downloads need consent");
      await advanced.click();
      await picker.setInputFiles({ name: "af_heart.bin", mimeType: "application/octet-stream", buffer: Buffer.alloc(0) });
      await dialog.getByRole("alert").filter({ hasText: "Could not verify" }).waitFor();
      assert(await consent.isDisabled());
      await dialog.getByRole("button", { name: "Clear", exact: true }).click();
      if (real) {
        await dialog.getByRole("combobox", { name: "Voice", exact: true }).selectOption(voice);
        await picker.setInputFiles(paths);
        assert.equal(await dialog.getByRole("combobox", { name: "Voice", exact: true }).inputValue(), voice);
        await dialog.getByText(downloads.length ? /from jsDelivr/ : /No downloads needed/).waitFor();
      }
      await consent.check();
      assert(await make.isEnabled());
      for (const [width, height] of [[390, 844], [1440, 900]]) {
        await page.setViewportSize({ width, height });
        await dialog.evaluate((node) => { node.scrollTop = 0; });
        assert(await dialog.evaluate((node) => node.scrollWidth <= node.clientWidth + 1), "Dialog overflow at " + width);
        await capture(width + "-speech");
      }
      assert.deepEqual(errors, []);
      if (!real) return console.log("Speech dialog and file validation passed at 390 and 1440 px. No inference ran.");
      await advanced.click();
      const started = performance.now();
      await make.click();
      const audio = dialog.locator("audio");
      await audio.or(dialog.getByRole("alert")).first().waitFor({ timeout: 180000 });
      assert(await audio.isVisible(), await dialog.innerText());
      const seconds = Math.ceil((performance.now() - started) / 1000);
      await audio.evaluate(async (el) => {
        el.muted = true;
        await el.play();
      });
      await page.waitForFunction(() => document.querySelector('[role="dialog"] audio')?.ended, null, { timeout: 30000 });
      const played = await audio.evaluate((el) => el.currentTime);
      const [download] = await Promise.all([
        page.waitForEvent("download"),
        dialog.getByRole("link", { name: "Download WAV" }).click(),
      ]);
      assert.equal(download.suggestedFilename(), "voice.wav");
      await download.saveAs(output("voice.wav"));
      const checked = checkAudio(readFileSync(output("voice.wav")));
      const post = async (button, path) => {
        const [response] = await Promise.all([
          page.waitForResponse((r) => r.url() === origin + path && r.request().method() === "POST"),
          dialog.getByRole("button", { name: button, exact: true }).click(),
        ]);
        assert(response.ok(), path + " returned " + response.status());
        return response.json();
      };
      const asset = await post("Save to Library", "/api/uploads");
      assert.equal(asset.kind, "audio");
      assert.match(asset.url, /^\/api\/files\//);
      await dialog.getByRole("button", { name: "Saved to Library" }).waitFor();
      const stored = await context.request.get(origin + asset.url, { maxRedirects: 0 });
      assert(stored.ok());
      const librarySha256 = digest(await stored.body());
      assert.equal(librarySha256, checked.sha256);
      await capture("saved");
      const card = await post("Add to edit", "/api/edits");
      await page.waitForURL(origin + "/editor?id=" + card.id);
      const track = page.locator(".track-sound .clip").first();
      await track.waitFor();
      await page.reload({ waitUntil: "domcontentloaded" });
      await track.waitFor();
      const reopened = await context.request.get(origin + "/api/edits/" + encodeURIComponent(card.id), { maxRedirects: 0 });
      assert(reopened.ok());
      const edit = await reopened.json();
      assert.equal(edit.doc.sounds.length, 1);
      assert.equal(edit.doc.sounds[0].assetId, asset.url);
      assert.equal(uploads, 1);
      assert.equal(edits, 1);
      await capture("edit");
      assert.deepEqual(errors, []);
      const evidence = {
        created: new Date().toISOString(), prompt, files, screens, played, audio: checked, librarySha256,
        local: paths.map((path) => path.split("/").pop()), asset: asset.url, editId: card.id, clip: edit.doc.sounds[0],
        real: { model, licence: "Apache-2.0", kind: "video-or-audio", seconds },
      };
      writeFileSync(evidencePath, JSON.stringify(evidence, null, 2) + "\n");
      verifyEvidence();
    } catch (error) {
      await page.screenshot({ path: output("failure.png") }).catch(() => {});
      if (errors.length) console.error(errors);
      throw error;
    }
  } finally {
    await browser.close();
  }
}

if (!mode) verifyEvidence();
else if ((mode === "--ui" && !modelsFlag) || (mode === "--run" && modelsFlag === "--models" && modelDir &&
  (!runtimeFlag || (runtimeFlag === "--runtime" && runtimeDir)) && !extra.length)) await run();
else throw new Error("Expected no arguments, --ui PORT, or --run PORT --models DIR [--runtime DIR].");
