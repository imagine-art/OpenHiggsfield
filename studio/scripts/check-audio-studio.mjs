// node scripts/check-audio-studio.mjs --source PORT (disposable media-free studio)
// node scripts/check-audio-studio.mjs --run PORT (disposable demo)
// No flags verify the saved evidence offline. Reuses recorded local speech. No model generation.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { chromium } from "playwright-core";

const folder = "coverage/audio-studio/";
const report = folder + "evidence.json";
const sizes = [[390, 844], [1440, 900]];
const modes = ["", "speech", "dialogue", "voice-change", "design", "edit-speech", "translate", "transcribe",
  "split", "sfx", "music", "song", "loop", "join", "video"].map((name) => name ? "/audio/" + name : "/audio");
const digest = (data) => createHash("sha256").update(data).digest("hex");
const sources = Object.fromEntries(["audio-tools.tsx", "browser-join.tsx", "join-local.ts"].map((f) =>
  [f, digest(readFileSync("src/components/audio-tools/" + f))]));
const voice = readFileSync("coverage/local-speech/voice.wav");
const sourceRate = voice.readUInt32LE(24);
assert.equal(voice.readUInt16LE(22), 1);
assert.equal(voice.readUInt16LE(34), 16);
const split = Math.floor((voice.length - 44) / 4);
function piece(from, until) {
  const bytes = Buffer.concat([voice.subarray(0, 44), voice.subarray(44 + from * 2, 44 + until * 2)]);
  bytes.writeUInt32LE(bytes.length - 8, 4);
  bytes.writeUInt32LE(bytes.length - 44, 40);
  return bytes;
}

function verify(proof) {
  assert.deepEqual(proof.sources, sources);
  assert.equal(proof.recording, digest(voice));
  for (const [width, height] of sizes) {
    const r = proof[width];
    assert.deepEqual(r.errors, []);
    assert.deepEqual(r.modes, modes);
    assert.deepEqual(r.restored, ["Play Beginning", "Play Ending"]);
    assert.equal(r.played, true);
    assert.equal(r.fade, "0.5");
    assert.equal(r.curve, "true");
    assert.equal(r.editor, r.recording);
    const wav = readFileSync(folder + width + ".wav");
    assert.equal(digest(wav), r.sha256);
    assert.equal(digest(wav), r.stored);
    assert.equal(wav.toString("ascii", 0, 4), "RIFF");
    assert.equal(wav.readUInt16LE(22), 1);
    assert.equal(wav.readUInt16LE(34), 16);
    assert.equal(wav.readUInt32LE(24), 48000);
    assert.equal(wav.readUInt32LE(40), wav.length - 44);
    const seconds = (voice.length - 44) / (sourceRate * 2);
    assert(Math.abs((wav.length - 44) / 96000 - seconds) < 0.001, "Unexpected joined length");
    // Compare aligned resampled speech, allowing for the browser's resampling filter.
    let signal = 0, noise = 0;
    for (let i = 32; i < (voice.length - 44) / 2 - 32; i += 4) {
      const ref = voice.readInt16LE(44 + i * 2);
      const sample = wav.readInt16LE(44 + Math.round(i * 48000 / sourceRate) * 2);
      signal += ref * ref;
      noise += (ref - sample) ** 2;
    }
    assert(signal > 0 && noise / signal < 0.015, "The joined waveform differs from the original voice");
    for (const label of ["error", "result", "editor"]) {
      const shot = readFileSync(folder + width + "-" + label + ".png");
      assert.equal(shot.readUInt32BE(16), width);
      assert.equal(shot.readUInt32BE(20), height);
      assert.equal(digest(shot), r.screens[label]);
    }
  }
}

async function exercise(browser, origin, width, height, engineMode) {
  const r = { errors: [], screens: {}, modes: [] };
  const ctx = await browser.newContext({ viewport: { width, height }, isMobile: width === 390, hasTouch: width === 390,
    reducedMotion: "reduce", serviceWorkers: "block" });
  ctx.setDefaultTimeout(22000);
  ctx.setDefaultNavigationTimeout(70000);
  await ctx.route("**/*", (route) => {
    const q = route.request(), url = new URL(q.url());
    if (["blob:", "data:"].includes(url.protocol)) return route.continue();
    if (url.origin !== origin) return route.abort();
    if (["GET", "HEAD"].includes(q.method())) return route.continue();
    if (q.method() === "POST" && ["/api/uploads", "/api/edits"].includes(url.pathname)) return route.continue();
    if (q.method() === "POST" && url.pathname === "/api/audio-tools" && url.searchParams.get("preview") === "1") return route.continue();
    if (q.method() === "PATCH" && /^\/api\/edits\/[\w-]+$/.test(url.pathname)) return route.continue();
    if (url.pathname.startsWith("/api/") && !url.pathname.endsWith("estimate")) r.errors.push(url.pathname);
    return route.abort();
  });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => r.errors.push(e.message));
  const button = (name) => page.getByRole("button", { name, exact: true }).first();
  const snap = async (label) => {
    await page.evaluate(() => document.fonts.ready);
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    r.screens[label] = digest(await page.screenshot({ path: folder + width + "-" + label + ".png", animations: "disabled" }));
  };
  try {
    await page.goto(origin + "/audio/join");
    const engine = page.getByRole("radio", { name: "Open source", exact: true });
    if (engineMode === "both") await engine.first().click();
    const files = page.locator('input[type=file][multiple]').first();
    const wav = (name, buffer) => ({ name: name + ".wav", mimeType: "audio/wav", buffer });
    // Give the two halves half a second of identical material. A linear crossfade
    // of that length should reconstruct the original PCM after resampling.
    await files.setInputFiles([wav("Ending", piece(split, (voice.length - 44) / 2)), wav("Beginning", piece(0, split + sourceRate / 2))]);
    await button("Save WAV").waitFor();
    const fade = page.getByRole("slider", { name: "Crossfade, seconds", exact: true });
    const curve = page.getByRole("radio", { name: "Steady sound", exact: true });
    await fade.press("Home");
    await curve.click();
    await button("Move clip 2 earlier").click();
    await page.waitForFunction(() => document.querySelector("ol audio")?.ariaLabel === "Play Beginning");
    await page.reload();
    await button("Save WAV").waitFor();
    await page.waitForFunction(() => [...document.querySelectorAll("ol audio")].filter((a) => a.duration > 0).length === 2);
    r.fade = await fade.getAttribute("aria-valuenow");
    r.curve = await curve.getAttribute("aria-checked");
    r.restored = await page.locator("ol audio").evaluateAll((els) => els.map((e) => e.ariaLabel));
    await page.route(origin + "/api/uploads", (route) => route.fulfill({ status: 503, json: { error: "Storage busy. Retry this join." } }), { times: 1 });
    await button("Save WAV").click();
    await button("Retry join").waitFor();
    await page.getByText("Storage busy. Retry this join.", { exact: false }).first().waitFor();
    await snap("error");
    await button("Retry join").click();
    const player = page.getByLabel("Play joined recording", { exact: true });
    await player.waitFor();
    r.recording = await player.getAttribute("src");
    assert.match(r.recording, /^\/api\/files\//);
    r.played = await player.evaluate(async (el) => {
      el.muted = true;
      await el.play();
      await new Promise((done) => el.addEventListener("timeupdate", done, { once: true }));
      el.pause();
      return el.currentTime > 0;
    });
    await snap("result");
    const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("link", { name: "Download WAV" }).click()]);
    const bytes = readFileSync(await file.path());
    r.sha256 = digest(bytes);
    r.stored = digest(await (await ctx.request.get(origin + r.recording, { maxRedirects: 0 })).body());
    writeFileSync(folder + width + ".wav", bytes);
    await page.getByRole("link", { name: "Open in Editor" }).click();
    await page.waitForURL(/\/editor\?id=/);
    await page.locator(".clip-audio").first().waitFor();
    const id = new URL(page.url()).searchParams.get("id");
    const edit = await ctx.request.get(origin + "/api/edits/" + encodeURIComponent(id), { maxRedirects: 0 });
    r.editor = (await edit.json()).doc.sounds[0].assetId;
    await snap("editor");
    for (const path of modes) {
      const res = await page.goto(origin + path);
      assert.equal(res.status(), 200);
      await page.locator('a[href="' + path + '"][aria-current="page"]').first().waitFor();
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "overflow " + path);
      r.modes.push(new URL(page.url()).pathname);
    }
    return r;
  } catch (e) {
    console.error(r.errors, (await page.locator("body").ariaSnapshot()).slice(-1400));
    throw e;
  } finally { await ctx.close(); }
}

if (["--source", "--run"].includes(process.argv[2])) {
  assert.match(process.argv[3] ?? "", /^\d{1,5}$/);
  const origin = "http://127.0.0.1:" + process.argv[3];
  const status = await (await fetch(origin + "/api/status", { redirect: "error" })).json();
  assert.equal(status.demoMode, process.argv[2] === "--source" ? "off" : "on");
  if (process.argv[2] === "--source") {
    const art = await fetch(origin + "/previews/templates/starters/cinema.desert-couture.jpg", { redirect: "error" });
    assert.match(art.headers.get("content-type"), /^image\/svg\+xml/);
  }
  mkdirSync(folder, { recursive: true });
  const proof = { sources, recording: digest(voice) };
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  try {
    for (const [width, height] of sizes) proof[width] = await exercise(browser, origin, width, height, status.engineMode);
    verify(proof);
    writeFileSync(report, JSON.stringify(proof, null, 2));
  } finally { await browser.close(); }
} else {
  assert.equal(process.argv.length, 2);
  verify(JSON.parse(readFileSync(report)));
}
console.log("Audio passed at 390 and 1440. Checked fifteen modes, draft order, recovery, WAV playback, samples and saved Editor audio.");
