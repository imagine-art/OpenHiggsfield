// node scripts/check-cel-video.mjs [--source PORT | --run DEMO_PORT]
// Local ink and MP4 processing only. A model preview stops at the Shorts form.
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { digest, verifyAV } from "./av-browser-proof.mjs";
import { cards } from "./av-test-cards.mjs";
const recording = "coverage/local-speech/voice.wav";
const clip = (width) => "coverage/cel-video/" + width + ".mp4";

await verifyAV("cel-video", [
  "src/app/(launch)/genkai/page.tsx", recording, "scripts/av-test-cards.mjs",
  ...["cel.ts", "cel-video.tsx", "render.ts", "cel-video.module.css"].map((path) => "src/components/cel-video/" + path),
], ["hero", "invalid", "cut", "drawing", "restored", "export", "handoff"], async ({ page, origin, result, width, upload, button, ctx, snap }) => {
  await page.goto(origin + "/api/status");
  const { picture, video } = await cards(page);
  await page.goto(origin + "/genkai");
  const title = page.locator("main h1").first();
  await button("Choose a clip").waitFor();
  await snap("hero");
  const box = await title.boundingBox();
  result.geometry = [box.x, box.y, box.width, box.height].map(Math.round);
  const movie = page.getByLabel("Source video", { exact: true });
  await movie.setInputFiles(picture);
  await page.getByText(/Choose a video file/).waitFor();
  await snap("invalid");
  result.source = await upload(movie, video);
  const start = page.getByLabel("Start (seconds)", { exact: true });
  const end = page.getByLabel("End (seconds)", { exact: true });
  await end.fill("5");
  await end.press("Enter");
  await start.fill("1");
  await start.press("Enter");
  await snap("cut");
  await button("Sunlit paper").click();
  await page.getByLabel("Motion lines").check();
  const output = page.getByRole("combobox", { name: "Output", exact: true });
  await output.selectOption("1080");
  result.photo = await upload(page.getByLabel("Palette pictures", { exact: true }), picture);
  await button("Remove reference 1").waitFor();
  result.audio = await upload(page.getByLabel("Replacement recording", { exact: true }), { name: "narration.wav", mimeType: "audio/wav", buffer: readFileSync(recording) });
  await page.getByLabel("New audio").waitFor();
  await button("Preview frame").click();
  const frame = page.getByLabel("Style preview");
  await frame.waitFor();
  result.frame = await frame.evaluate((c) => [...c.getContext("2d").getImageData(c.width >> 1, c.height >> 2, 1, 1).data]);
  await frame.scrollIntoViewIfNeeded();
  await snap("drawing");
  await page.reload();
  await button("Remove reference 1").waitFor();
  await start.waitFor();
  result.restored = [await start.inputValue(), await end.inputValue(), await output.inputValue(),
    await page.getByLabel("Motion lines").isChecked(), await button("Sunlit paper").getAttribute("aria-pressed"),
    await page.getByLabel("New audio").getAttribute("src")];
  await snap("restored");
  await output.selectOption("480");
  await button("Render to Library").click();
  const player = page.getByLabel("Rendered clip", { exact: true });
  await player.waitFor({ timeout: 90000 });
  result.asset = await player.getAttribute("src");
  assert.match(result.asset, /^\/api\/files\//);
  const stored = await ctx.request.get(origin + result.asset, { maxRedirects: 0 });
  result.stored = digest(await stored.body());
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("link", { name: "Download MP4" }).click()]);
  writeFileSync(clip(width), readFileSync(await download.path()));
  result.decoded = await player.evaluate(async (v) => {
    v.muted = true;
    await v.play();
    await new Promise((done) => v.addEventListener("timeupdate", done, { once: true }));
    v.pause();
    const c = Object.assign(document.createElement("canvas"), { width: v.videoWidth, height: v.videoHeight });
    const g = c.getContext("2d");
    g.drawImage(v, 0, 0);
    const pixel = [...g.getImageData(c.width >> 1, c.height >> 2, 1, 1).data];
    const bytes = await (await fetch(v.src)).arrayBuffer();
    const audio = await new OfflineAudioContext(2, 1, 48000).decodeAudioData(bytes);
    const samples = audio.getChannelData(0);
    const rms = Math.sqrt(samples.reduce((sum, x) => sum + x * x, 0) / samples.length);
    return { width: v.videoWidth, height: v.videoHeight, time: v.currentTime, seconds: v.duration, pixel, rms };
  });
  await player.scrollIntoViewIfNeeded();
  await snap("export");
  await page.reload();
  await player.waitFor();
  result.reopened = await player.getAttribute("src");
  await page.getByText("Use a video model instead").click();
  const created = page.waitForResponse((r) => r.url() === origin + "/api/shorts/presets" && r.request().method() === "POST" && r.status() === 201);
  await button("Save look and review").click();
  result.style = (await created).request().postDataJSON();
  await page.waitForURL(/\/shorts\?/);
  await button("Remove the clip").waitFor();
  result.next = Object.fromEntries(new URL(page.url()).searchParams);
  await snap("handoff");
}, (r, width) => {
  assert.deepEqual(r.geometry, width === 390 ? [49, 385, 292, 73] : [514, 629, 412, 103]);
  assert.match(r.photo, /^\/api\/files\//);
  assert.match(r.audio, /^\/api\/files\//);
  assert.match(r.source, /^\/api\/files\//);
  assert.deepEqual(r.restored, ["1.0", "5.0", "1080", true, "true", r.audio]);
  assert.equal(r.stored, digest(readFileSync(clip(width))));
  assert.equal(r.reopened, r.asset);
  assert.deepEqual(r.style.references, [r.photo]);
  assert.equal(r.style.name, "Sunlit paper");
  assert.equal(r.next.video, r.source);
  assert(r.next.preset);
  assert.equal(Number(r.next.start), 1);
  assert.equal(Number(r.next.end), 5);
  const d = r.decoded;
  assert(d.time > 0 && Math.abs(d.seconds - 4) < 0.12);
  assert.equal(d.width, 854);
  assert.equal(d.height, 480);
  assert(d.rms > 0.002);
  assert(d.pixel.slice(0, 3).every((x, i) => Math.abs(x - r.frame[i]) < 10));
  assert.notDeepEqual(r.frame, [27, 45, 80, 255]);
});
