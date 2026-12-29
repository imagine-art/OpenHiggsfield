// Replay local exports in an isolated Chrome tab, with all network requests blocked.
// Record with node scripts/check-studio-playback.mjs canvas --run (or video --run).
import { strict as assert } from "node:assert";
import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { chromium } from "playwright-core";

const [kind, command, ...rest] = process.argv.slice(2);
assert.ok(["canvas","video"].includes(kind) && !rest.length && (!command || command === "--run"));
const canvas = kind === "canvas";
const dir = canvas ? "coverage/canvas-pixel/" : "coverage/local-render-video/";
const movie = await readFile(dir + (canvas ? "film.mp4" : "bay.mp4"));
const proof = dir + "playback.json";
const digest = createHash("sha256").update(movie).digest("hex");

function verify(report) {
  assert.equal(report.sha256, digest);
  assert.equal(report.ended, true);
  assert.equal(report.error, null);
  assert.ok(report.width > 0 && report.height > 0);
  assert.ok(report.duration > 0 && report.playedFrom < 0.1);
  assert.ok(Math.abs(report.duration - report.playedTo) < 0.1);
  assert.ok(report.presented >= 4 && report.distinctFrames >= 3);
  assert.ok(report.firstFrame < report.duration / 3);
  assert.ok(report.lastFrame >= 2 * report.duration / 3);
  if (canvas) {
    assert.deepEqual([report.width, report.height], [1080,1080]);
    assert.ok(Math.abs(report.duration - 4) < 0.05);
  }
}

if (command === "--run") {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  try {
    const page = await browser.newPage({ serviceWorkers:"block" });
    await page.route("**/*", route => route.abort());
    const stats = await page.evaluate(async encoded => {
      const bytes = Uint8Array.from(atob(encoded), ch => ch.charCodeAt(0));
      const film = document.createElement("video");
      film.muted = true;
      film.playsInline = true;
      document.body.append(film);
      const surface = document.createElement("canvas");
      surface.width = 64;
      surface.height = 64;
      const ctx = surface.getContext("2d", { willReadFrequently: true });
      const frames = new Set();
      let firstFrame, lastFrame, presented = 0;
      const sample = (_, frame) => {
        ctx.drawImage(film, 0, 0, 64, 64);
        frames.add(surface.toDataURL());
        firstFrame ??= frame.mediaTime;
        lastFrame = frame.mediaTime;
        presented++;
        film.requestVideoFrameCallback(sample);
      };
      const url = URL.createObjectURL(new Blob([bytes], {type:"video/mp4"}));
      try {
        await new Promise((resolve, reject) => {
          const timer = setTimeout(() => reject(new Error("Film failed to end")), 45000);
          film.onended = () => { clearTimeout(timer); resolve(); };
          film.onerror = () => { clearTimeout(timer); reject(new Error(film.error?.message || "Decode failed")); };
          film.src = url;
          film.requestVideoFrameCallback(sample);
          film.play().catch(reject);
        });
        return {
          ended: film.ended, error: film.error?.code ?? null, duration: film.duration,
          playedFrom: film.played.start(0), playedTo: film.played.end(film.played.length - 1),
          width: film.videoWidth, height: film.videoHeight, firstFrame, lastFrame,
          presented, distinctFrames: frames.size
        };
      } finally { URL.revokeObjectURL(url); }
    }, movie.toString("base64"));
    const report = { sha256: digest, ...stats };
    verify(report);
    await writeFile(proof, JSON.stringify(report, null, 2) + "\n");
  } finally { await browser.close(); }
}
const report = JSON.parse(await readFile(proof, "utf8"));
verify(report);
console.log(kind, report.duration, "seconds,", report.presented, "frames observed,", report.distinctFrames, "distinct.");
