// Check tracked gallery files locally. No upload, model download or network request.
// Metadata can point to evidence for a human reviewer. Its absence conveys no rights.
import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import sharp from "sharp";
import { probeMedia } from "../src/lib/media-probe.ts";

const files = execFileSync("git", ["ls-files", "-z", "public/brand", "public/previews", "public/examples", "public/samples", "public/starters"],
  { encoding: "utf8", maxBuffer: 16 * 1024 * 1024 }).split("\0").filter(Boolean);
const counts = { images: 0, videos: 0, audio: 0, other: 0, failed: 0 };
const domains = new Map();

async function inspect(path) {
  const bytes = await readFile(path);
  const urls = bytes.toString("latin1").matchAll(/https?:\/\/([a-z0-9._-]{1,95})/gi);
  for (const host of new Set(Array.from(urls, m => m[1].toLowerCase()))) {
    domains.set(host, (domains.get(host) ?? 0) + 1);
  }
  if (/\.(mp4|m4a)$/i.test(path)) {
    const audio = path.endsWith(".m4a");
    const info = probeMedia(bytes);
    if (info?.container !== "mp4" || !(info.duration > 0) || !(audio ? info.hasAudio : info.hasVideo))
      throw new Error("Missing duration or expected media track");
    counts[audio ? "audio" : "videos"]++;
  } else if (/\.(avif|jpg|png|webp|svg)$/i.test(path)) {
    const image = sharp(bytes, { failOn: "warning" });
    const { exif, xmp, iptc } = await image.metadata();
    if (exif || xmp || iptc) console.log("Review embedded metadata", path);
    await image.resize(4, 4).raw().toBuffer();
    counts.images++;
  } else {
    counts.other++;
  }
}

async function worker() {
  while (files.length) {
    const path = files.pop();
    try {
      await inspect(path);
    } catch (error) {
      counts.failed++;
      console.error(path, error.message);
    }
  }
}

await Promise.all([worker(), worker(), worker()]);
console.log("Files by embedded URL host", Object.fromEntries([...domains].sort()));
console.log(counts);
if (counts.failed) process.exitCode = 1;
