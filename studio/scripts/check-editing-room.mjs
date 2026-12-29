// node scripts/check-editing-room.mjs [--source PORT | --run DEMO_PORT]
// The Editor's original test reel includes coloured cards and measured sound.
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { digest, verifyAV } from "./av-browser-proof.mjs";

const directory = "coverage/editing-room/";
const reel = "coverage/editor-export/film.mp4";
const film = readFileSync(reel);
await verifyAV("editing-room", [
  ...["editing-room.tsx", "room.ts", "painter.ts", "room-export.tsx", "room-preview.tsx"].map((f) => "src/components/editing-room/" + f),
  "src/components/av/export-selection.ts", reel,
], ["empty", "failed", "shot", "masked", "restored", "saved", "inserted", "handoff"], async ({ origin, ctx, page, width, result, snap, upload, button }) => {
  await page.goto(origin + "/editing-room");
  await button("Upload a video").waitFor();
  await snap("empty");
  await page.goto(origin + "/editing-room?video=%2Fapi%2Ffiles%2Fuploads%2Froom_missing.mp4");
  await page.getByText(/This clip could not be opened/).waitFor();
  await snap("failed");
  await button("Remove the video").click();
  result.source = await upload(page.locator("main input[type=file]").first(), { name: "Cards.mp4", mimeType: "video/mp4", buffer: film });
  const preview = page.locator('canvas[aria-label="Edited video preview"]');
  const sample = () => preview.evaluate((c) => {
    const g = c.getContext("2d");
    return [0.25, 0.75].map((x) => Array.from(g.getImageData(Math.round(c.width * x), Math.round(c.height * 0.15), 1, 1).data));
  });
  await preview.waitFor();
  await page.waitForFunction(() => document.querySelector('canvas[aria-label="Edited video preview"]')?.width === 960);
  const cursor = page.getByRole("slider", { name: "Preview position", exact: true });
  await cursor.press("Home");
  for (let n = 0; n < 8 && !(await button("Split here").isEnabled()); n++) await cursor.press("PageUp");
  await button("Split here").click();
  await button(/^Shot 2/).waitFor();
  await button(/^Shot 1/).click();
  await snap("shot");
  await button("Select all").click();
  const end = page.getByLabel("End (seconds)", { exact: true });
  await end.fill("2.2");
  await end.press("Enter");
  await button("Paint mask").click();
  await preview.scrollIntoViewIfNeeded();
  await page.waitForFunction(() => {
    const c = document.querySelector('canvas[aria-label="Edited video preview"]');
    return c.getContext("2d").getImageData(c.width / 4, c.height * 0.15, 1, 1).data[0] > 110;
  });
  result.before = await sample();
  const box = await preview.boundingBox();
  await page.mouse.move(box.x + box.width * 0.21, box.y + box.height * 0.15);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.29, box.y + box.height * 0.15, { steps: 5 });
  await page.mouse.up();
  await page.getByText(/1\/24 strokes/).waitFor();
  await snap("masked");
  await button("Finish mask").click();
  await page.getByLabel("Strength", { exact: true }).press("Home");
  await button("Apply exposure").click();
  await button("Hide Exposure").waitFor();
  await page.waitForFunction(() => {
    const c = document.querySelector('canvas[aria-label="Edited video preview"]');
    return c.getContext("2d").getImageData(c.width / 4, c.height * 0.15, 1, 1).data[0] < 135;
  });
  result.after = await sample();
  await button("Original").click();
  await page.waitForFunction((base) => {
    const c = document.querySelector('canvas[aria-label="Edited video preview"]');
    return c.getContext("2d").getImageData(c.width / 4, c.height * 0.15, 1, 1).data[0] === base;
  }, result.before[0][0]);
  await button("Show edits").click();
  await button("Zoom").click();
  await button("Apply zoom").click();
  await button("Hide Zoom").click();
  await page.reload();
  await button("Show Zoom").waitFor();
  await button("Hide Exposure").waitFor();
  await button(/^Shot 2/).waitFor();
  await end.waitFor();
  result.end = await end.inputValue();
  await snap("restored");
  await page.getByLabel("Maximum long side").selectOption("640");
  await button("Save MP4").click();
  const player = page.getByLabel("Export preview", { exact: true });
  await player.waitFor({ timeout: 90000 });
  result.asset = await player.getAttribute("src");
  assert.match(result.asset, /^\/api\/files\//);
  const stored = await ctx.request.get(origin + result.asset, { maxRedirects: 0 });
  result.stored = digest(await stored.body());
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("link", { name: "Download MP4" }).click()]);
  const file = readFileSync(await download.path());
  writeFileSync(directory + width + ".mp4", file);
  result.decoded = await player.evaluate(async (v) => {
    v.muted = true;
    await v.play();
    await new Promise((done) => v.addEventListener("timeupdate", done, { once: true }));
    v.pause();
    const c = Object.assign(document.createElement("canvas"), { width: v.videoWidth, height: v.videoHeight });
    const g = c.getContext("2d");
    g.drawImage(v, 0, 0);
    const red = [0.25, 0.75].map((x) => g.getImageData(c.width * x, c.height * 0.15, 1, 1).data[0]);
    const bytes = await (await fetch(v.src)).arrayBuffer();
    const audio = await new OfflineAudioContext(2, 1, 48000).decodeAudioData(bytes);
    return { w: v.videoWidth, h: v.videoHeight, seconds: v.duration, red, sound: audio.getChannelData(0).some((n) => Math.abs(n) > 0.005) };
  });
  await snap("saved");
  const handoff = page.getByRole("link", { name: "Edit with words" });
  const href = await handoff.getAttribute("href");
  result.handoff = new URL(href, origin).searchParams.get("video");
  assert.equal(new URL(href, origin).origin, origin);
  await button("Insert result").click();
  result.replacement = await upload(page.locator('aside input[type=file][accept^="video"]').first(), {
    name: "Finished insert.mp4", mimeType: "video/mp4", buffer: file,
  });
  await button("Apply insert result").click();
  await button("Hide Insert result").waitFor();
  await page.reload();
  await button("Hide Insert result").waitFor();
  await page.waitForFunction(() => {
    const c = document.querySelector('canvas[aria-label="Edited video preview"]');
    return c.width === 960 && c.getContext("2d").getImageData(c.width / 4, c.height * 0.15, 1, 1).data[0] > 20;
  });
  result.inserted = await sample();
  await snap("inserted");
  await button("Delete Insert result").click();
  await button("Hide Insert result").waitFor({ state: "hidden" });
  await page.goto(origin + href);
  await button("Remove Video").waitFor();
  await snap("handoff");
}, (r, width) => {
  assert.deepEqual(r.after[1], r.before[1]);
  assert(r.after[0][0] < r.before[0][0] * 0.6);
  assert.equal(r.end, "2.2");
  assert.equal(r.handoff, r.asset);
  assert.match(r.replacement, /^\/api\/files\//);
  assert(r.inserted[0][0] < r.inserted[1][0] * 0.7);
  const file = readFileSync(directory + width + ".mp4");
  assert.equal(r.stored, digest(file));
  const d = r.decoded;
  assert.deepEqual([d.w, d.h, d.sound], [640, 360, true]);
  assert(d.seconds > 2.4 && d.seconds < 2.8);
  assert(d.red[0] < d.red[1] * 0.7);
});
