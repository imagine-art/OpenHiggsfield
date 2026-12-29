// Install only the browser runtime. The user's selected model stays outside the package.
import { constants, copyFileSync, lstatSync, mkdirSync, readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const tasks = dirname(createRequire(import.meta.url).resolve("@mediapipe/tasks-vision"));
const project = fileURLToPath(new URL("../", import.meta.url));
const checks = {
  "vision_bundle.mjs": "40f4123dfcd75cfa58add046919cc6f52fde66f009ff582997c09ba54c6ba27c",
  "wasm/vision_wasm_internal.js": "4a97e2520ba506c680ecd6ba6acfb146888afa0e2746d57f205352bc6ebb82eb",
  "wasm/vision_wasm_internal.wasm": "f00ec4731faa23b3e714d00e88d4d10e2df5c0a427d3a2b4ae6e3526fdd14ef7",
  "wasm/vision_wasm_nosimd_internal.js": "927def7b465c51b86e4b3060f93646aca4e27121f4b8fc0483786e407ea9cf1f",
  "wasm/vision_wasm_nosimd_internal.wasm": "3821ea9b1f7fb8c549ef2a064ef5c85750bf375c545a49fd6eea0df44a95f1f4",
};
const runtime = join(project, "public/runtime/mediapipe");
for (const dir of ["public", "public/runtime", "public/runtime/mediapipe", "public/runtime/mediapipe/wasm"]) {
  const path = join(project, dir);
  mkdirSync(path, { recursive: true });
  if (!lstatSync(path).isDirectory()) throw new Error("Expected a local directory at " + path);
}
function verify(path, expected) {
  if (!lstatSync(path).isFile() || createHash("sha256").update(readFileSync(path)).digest("hex") !== expected) {
    throw new Error("Unexpected tracking runtime. Back up and move this file before continuing " + path);
  }
}
for (const [name, expected] of Object.entries(checks)) {
  const from = join(tasks, name);
  const to = join(runtime, name);
  verify(from, expected);
  try {
    copyFileSync(from, to, constants.COPYFILE_EXCL);
  } catch (err) {
    if (err.code !== "EEXIST") throw err;
  }
  verify(to, expected);
}
