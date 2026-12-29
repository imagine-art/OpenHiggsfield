// node scripts/check-shorts-studio.mjs [--source PORT | --run DEMO_PORT]
// All footage comes from the original browser test cards. No provider request is allowed.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { verifyAV } from "./av-browser-proof.mjs";

async function createMovie(page, exposure) {
  const text = await page.evaluate(async (exposure) => {
    const width = 640, height = 360, fps = 12;
    const canvas = Object.assign(document.createElement("canvas"), { width, height });
    const g = canvas.getContext("2d");
    const target = new window.Mp4Muxer.ArrayBufferTarget();
    const muxer = new window.Mp4Muxer.Muxer({ target, fastStart: "in-memory", video: { codec: "avc", width, height, frameRate: fps } });
    let failure;
    const encoder = new VideoEncoder({
      output: (chunk, metadata) => muxer.addVideoChunk(chunk, metadata),
      error: (error) => { failure = error; },
    });
    encoder.configure({ codec: "avc1.42001f", width, height, framerate: fps, bitrate: 400000, avc: { format: "avc" } });
    const shade = (colors) => "rgb(" + colors.map((n) => Math.round(n * 2 ** exposure)).join(",") + ")";
    for (let i = 0; i < 96; i++) {
      g.fillStyle = shade([27, 72, 120]);
      g.fillRect(0, 0, width, height);
      g.fillStyle = shade([170, 107, 33]);
      g.fillRect(0, 260, width, 100);
      g.beginPath();
      g.arc(80 + i * 5, 180, 60, 0, Math.PI * 2);
      g.fill();
      const frame = new VideoFrame(canvas, { timestamp: Math.round(i * 1e6 / fps), duration: Math.round(1e6 / fps) });
      encoder.encode(frame, { keyFrame: i % fps === 0 });
      frame.close();
    }
    await encoder.flush();
    if (failure) throw failure;
    encoder.close();
    muxer.finalize();
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(new Blob([target.buffer], { type: "video/mp4" }));
    });
  }, exposure);
  return Buffer.from(text.split(",")[1], "base64");
}

await verifyAV("shorts-studio", [
  "src/components/shorts/shorts-studio.tsx", "src/components/shorts/shorts-cut.ts",
  "src/components/studio/video-trimmer.tsx", "src/components/av/video-selection.ts", "coverage/editor-export/film.mp4",
], ["empty", "selected", "short", "reopened", "editor", "missing"], async ({ origin, ctx, page, snap, result, button, upload }) => {
  await page.goto(origin + "/api/status");
  await page.addScriptTag({ path: createRequire(import.meta.url).resolve("mp4-muxer") });
  const cards = { name: "Dawn.mp4", mimeType: "video/mp4", buffer: await createMovie(page, 0) };
  const short = { name: "Cards.mp4", mimeType: "video/mp4", buffer: readFileSync("coverage/editor-export/film.mp4") };
  await page.goto(origin + "/shorts");
  const presets = page.getByRole("tab", { name: "Presets", exact: true });
  const history = page.getByRole("tab", { name: "History", exact: true });
  const generate = button("Generate short");
  await generate.waitFor();
  assert.equal(await generate.getAttribute("aria-disabled"), "true");
  await snap("empty");
  await page.getByLabel("Search presets").fill("Crosswalk Ink");
  const look = page.locator("button[aria-pressed]").filter({ hasText: "Crosswalk Ink" }).first();
  await look.click();
  result.preset = new URL(page.url()).searchParams.get("preset");
  await snap("selected");
  const file = page.locator("#shorts-setup input[type=file]").first();
  await upload(file, short);
  await page.locator("#shorts-blocker").filter({ hasText: "Select at least 4 seconds" }).waitFor();
  await page.locator("#shorts-setup").scrollIntoViewIfNeeded();
  await snap("short");
  assert.equal(await generate.getAttribute("aria-disabled"), "true");
  await button("Remove the clip").click();
  result.source = await upload(file, cards);
  await button("Edit original selection").waitFor();
  const start = page.getByLabel("Start (seconds)", { exact: true });
  const end = page.getByLabel("End (seconds)", { exact: true });
  await start.fill("1");
  await start.press("Enter");
  await end.fill("7");
  await end.press("Enter");
  await page.getByRole("slider", { name: "Start of selection" }).press("ArrowRight");
  await page.getByRole("slider", { name: "End of selection" }).press("ArrowLeft");
  const landscape = page.getByRole("radio", { name: /^16:9/ });
  await landscape.click();
  await page.waitForURL((url) => url.searchParams.get("start") === "1.1" && url.searchParams.get("end") === "6.9");
  await history.click();
  await page.waitForURL(/tab=history/);
  await presets.click();
  await button("Edit original selection").waitFor();
  assert.equal(await landscape.getAttribute("aria-checked"), "true");
  await page.reload();
  await button("Edit original selection").waitFor();
  assert.equal(await look.getAttribute("aria-pressed"), "true");
  assert.equal(await landscape.getAttribute("aria-checked"), "true");
  result.restored = [await start.inputValue(), await end.inputValue()];
  await button("Play the selection").click();
  await button("Pause").waitFor();
  await page.waitForFunction(() => [...document.querySelectorAll("#shorts-setup video")].some((v) => !v.paused && v.currentTime > 1.2 && v.currentTime < 6.9));
  await button("Pause").click();
  await snap("reopened");
  await button("Edit original selection").click();
  await page.waitForURL(/\/editor\?id=/);
  const id = new URL(page.url()).searchParams.get("id");
  const saved = await ctx.request.get(origin + "/api/edits/" + encodeURIComponent(id), { maxRedirects: 0 });
  const { doc } = await saved.json();
  assert.equal(doc.clips.length, 1);
  const { from, length, full, assetId, kind } = doc.clips[0];
  result.edit = { from, length, full, assetId, kind, aspect: doc.aspect };
  await page.locator(".clip-video").first().waitFor();
  await snap("editor");
  await page.goto(origin + "/shorts/absent-session-for-test");
  await page.getByText("This page isn’t here", { exact: true }).waitFor();
  await snap("missing");
}, (r) => {
  assert.match(r.source, /^\/api\/files\//);
  assert.equal(r.preset, "shorts-crosswalk-ink");
  assert.deepEqual(r.restored, ["1.1", "6.9"]);
  assert.deepEqual(r.edit, { from: 1.1, length: 5.8, full: 8, assetId: r.source, kind: "video", aspect: "16:9" });
});
