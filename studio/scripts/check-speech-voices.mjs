// Offline only. See scripts/check-local-speech.mjs for how to generate each recording.
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { voices } from "../src/components/audio-tools/voice/files.ts";

const hashes = new Set();
for (const id of Object.keys(voices)) {
  const check = spawnSync(process.execPath, ["scripts/check-local-speech.mjs"], {
    env: { ...process.env, STUDIO_TEST_VOICE: id }, encoding: "utf8",
  });
  assert.equal(check.status, 0, id + ": " + (check.stderr || check.stdout));
  const dir = id === "af_heart" ? "local-speech" : "local-speech-" + id;
  const run = JSON.parse(readFileSync("coverage/" + dir + "/evidence.json", "utf8"));
  assert.equal(run.files[1].sha256, voices[id].sha256);
  assert(!hashes.has(run.audio.sha256), "Two voices produced the same recording");
  hashes.add(run.audio.sha256);
  console.log(id, run.audio.duration, "seconds", run.audio.bytes, "bytes");
}
