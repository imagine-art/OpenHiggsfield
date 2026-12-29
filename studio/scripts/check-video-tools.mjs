// node scripts/check-video-tools.mjs [--source PORT | --run DEMO_PORT]
// Reuse the original Editor calibration reel, including its measured audio track.
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { digest, verifyAV } from "./av-browser-proof.mjs";

const film = readFileSync("coverage/editor-export/film.mp4");
const modes = ["", "green-screen", "remove-object", "remove-dialogue", "remove-person", "evolution", "restore", "relight", "depth", "captions", "trim", "join", "colors"]
  .map((id) => "/video-tools" + (id ? "/" + id : ""));
const output = (width) => "coverage/video-tools/" + width + ".mp4";

await verifyAV("video-tools", [
  ...["browser-trim.tsx", "export-selection.ts", "trim-tool.tsx", "video-selection.ts"].map((f) => "src/components/av/" + f),
  "coverage/editor-export/film.mp4",
], ["empty", "restored", "error", "saved", "editor"], async ({ page, ctx, origin, width, button, snap, result, upload }) => {
  result.modes = [];
  for (const mode of modes) {
    const res = await page.goto(origin + mode);
    assert.equal(res.status(), 200);
    await page.locator('a[href="' + mode + '"][aria-current="page"]').first().waitFor();
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    result.modes.push(new URL(page.url()).pathname);
  }
  await page.goto(origin + "/video-tools/trim");
  await button("Upload a video").waitFor();
  await snap("empty");
  const input = page.locator("main input[type=file]").first();
  result.source = await upload(input, { name: "Reel.mp4", mimeType: "video/mp4", buffer: film });
  await button("Save MP4").waitFor();
  const start = page.getByLabel("Start (seconds)", { exact: true });
  const end = page.getByLabel("End (seconds)", { exact: true });
  await start.fill("0.4");
  await start.press("Enter");
  await end.fill("1.9");
  await end.press("Enter");
  await page.waitForURL((url) => url.searchParams.get("start") === "0.4" && url.searchParams.get("end") === "1.9");
  await page.reload();
  await button("Save MP4").waitFor();
  result.range = [await start.inputValue(), await end.inputValue()];
  await snap("restored");
  await page.route(origin + "/api/uploads", (r) => r.fulfill({ status: 503, json: { error: "Storage busy" } }), { times: 1 });
  await button("Save MP4").click();
  await page.getByRole("alert").filter({ hasText: "Storage busy" }).waitFor({ timeout: 90000 });
  await snap("error");
  await button("Retry MP4").click();
  const player = page.getByLabel("Play trimmed selection", { exact: true });
  await player.waitFor({ timeout: 90000 });
  result.asset = await player.getAttribute("src");
  assert.match(result.asset, /^\/api\/files\//);
  result.decoded = await player.evaluate(async (video) => {
    video.muted = true;
    await video.play();
    await new Promise((resolve) => video.addEventListener("timeupdate", resolve, { once: true }));
    video.pause();
    const sound = await new OfflineAudioContext(2, 1, 48000).decodeAudioData(await (await fetch(video.src)).arrayBuffer());
    const samples = sound.getChannelData(0);
    return { w: video.videoWidth, h: video.videoHeight, duration: video.duration, seconds: sound.duration,
      audible: samples.some((v) => Math.abs(v) > 0.005), played: video.currentTime > 0 };
  });
  await snap("saved");
  const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("link", { name: "Download MP4" }).click()]);
  const bytes = readFileSync(await file.path());
  writeFileSync(output(width), bytes);
  result.hash = digest(bytes);
  result.stored = digest(await (await ctx.request.get(origin + result.asset, { maxRedirects: 0 })).body());
  await page.getByRole("link", { name: "Open in Editor" }).click();
  await page.waitForURL(/\/editor\?id=/);
  await page.locator(".clip-video").first().waitFor();
  const id = new URL(page.url()).searchParams.get("id");
  const saved = await ctx.request.get(origin + "/api/edits/" + encodeURIComponent(id), { maxRedirects: 0 });
  result.edit = (await saved.json()).doc.clips[0].assetId;
  await snap("editor");
  await page.goto(origin + "/video-tools/trim?" + new URLSearchParams({ video: result.source, start: "0.4", end: "1.9" }));
  await page.getByRole("link", { name: "Open selection in Editing Room" }).click();
  await page.waitForURL(/\/editing-room\?/);
  await page.locator('canvas[aria-label="Edited video preview"]').waitFor();
  await page.getByRole("group", { name: "Edit interval" }).waitFor();
  result.room = await Promise.all(["Start", "End"].map((edge) =>
    page.getByRole("textbox", { name: edge + " (seconds)", exact: true }).inputValue()));
}, (r, width) => {
  assert.deepEqual(r.modes, modes);
  assert.deepEqual(r.range, ["0.4", "1.9"]);
  assert.deepEqual(r.room, r.range);
  assert.equal(r.edit, r.asset);
  assert.equal(r.stored, r.hash);
  const mp4 = readFileSync(output(width));
  assert.equal(digest(mp4), r.hash);
  assert.equal(mp4.toString("ascii", 4, 8), "ftyp");
  const { w, h, audible, played, duration, seconds } = r.decoded;
  assert.deepEqual([w, h, audible, played], [1920, 1080, true, true]);
  assert(Math.abs(duration - 1.5) < 0.1 && Math.abs(seconds - 1.5) < 0.1);
});
