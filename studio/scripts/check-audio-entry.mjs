// node scripts/check-audio-entry.mjs [--source PORT | --run DEMO_PORT]
// Never agrees to download or starts a speech job. Reuses the recorded voice from the local speech test.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { digest, verifyAV } from "./av-browser-proof.mjs";

const words = "The last train rounds the headland just before midnight.";
const script = "Wishing you sunny skies";
const speech = "coverage/local-speech/voice.wav";
const pages = ["ai-podcast-generator", "ai-voice-generator", "ai-voice-over", "epidemic-sfx-intro", "musical-cards", "text-to-speech", "voice-cloning"];
await verifyAV("audio-entry", [
  ...pages.map((p) => "src/app/(launch)/" + p + "/page.tsx"),
  ...["audio-entry.tsx", "greeting.tsx", "audio-entry.module.css"].map((p) => "src/components/audio-entry/" + p),
  "src/components/audio-tools/voice/browser-voice.tsx", speech,
], [...pages, "dialog", "personal", "editor"], async ({ page, ctx, origin, result, button, snap }) => {
  result.geometry = {};
  const visit = async (name) => {
    await page.goto(origin + "/" + name);
    const h = page.locator("main h1").first();
    await h.waitFor();
    await page.evaluate(() => document.fonts.ready);
    const box = await h.boundingBox();
    result.geometry[name] = [box.x, box.y, box.width, box.height].map(Math.round);
    await snap(name);
  };
  const link = (name) => page.getByRole("link", { name, exact: true }).first();
  result.voices = [];
  for (const path of ["ai-voice-generator", "ai-voice-over", "text-to-speech"]) {
    await visit(path);
    const review = button("Review voice");
    assert(await review.isDisabled());
    await page.getByLabel("Narration", { exact: true }).fill(words);
    await page.getByLabel("English voice").selectOption("am_michael");
    await review.click();
    const dialog = page.getByRole("dialog");
    await dialog.waitFor();
    result.voices.push([
      await dialog.getByLabel("Words to read").inputValue(),
      await dialog.getByRole("combobox", { name: "Voice", exact: true }).inputValue(),
      await button("Make voice").isDisabled(),
    ]);
    if (path === "text-to-speech") await snap("dialog");
    await page.keyboard.press("Escape");
  }
  await visit("voice-cloning");
  await page.getByLabel("Narration", { exact: true }).fill(words);
  const sample = page.getByLabel("Voice sample", { exact: true });
  await sample.setInputFiles(speech);
  result.sampleGuard = await button("Open Speech").isDisabled();
  await sample.setInputFiles([]);
  await button("Open Speech").click();
  await button("Free browser voice").click();
  result.speech = await page.getByRole("dialog").getByLabel("Words to read").inputValue();
  await visit("ai-podcast-generator");
  await link("Write a conversation").click();
  await page.waitForURL(origin + "/audio/dialogue");
  result.podcast = new URL(page.url()).pathname;
  await visit("epidemic-sfx-intro");
  const effect = page.locator('main a[href^="/audio/sfx?"]').first();
  const line = new URL(await effect.getAttribute("href"), origin).searchParams.get("prompt");
  await effect.click();
  await page.waitForFunction((line) => [...document.querySelectorAll("textarea,[contenteditable]")].some((el) => (el.value || el.innerText)?.includes(line)), line);
  result.effect = new URL(page.url()).pathname;
  await visit("musical-cards");
  await button("Tide").click();
  await page.getByLabel("Greeting", { exact: true }).fill(script);
  await page.getByLabel("Signature").fill("From the lighthouse");
  const soundtrack = page.getByLabel("Soundtrack", { exact: true });
  await soundtrack.setInputFiles(speech);
  await button("Remove soundtrack").click();
  assert.equal(await soundtrack.inputValue(), "");
  await soundtrack.setInputFiles(speech);
  await page.locator("main canvas").first().scrollIntoViewIfNeeded();
  await snap("personal");
  const [download] = await Promise.all([page.waitForEvent("download"), button("Save image").click()]);
  const picture = readFileSync(await download.path());
  result.dimensions = [picture.readUInt32BE(16), picture.readUInt32BE(20)];
  result.picture = digest(picture);
  await button("Open in Editor").click();
  await page.waitForURL(/\/editor\?id=/);
  const id = new URL(page.url()).searchParams.get("id");
  const response = await ctx.request.get(origin + "/api/edits/" + encodeURIComponent(id), { maxRedirects: 0 });
  const { doc } = await response.json();
  const fetchDigest = async (clip) => {
    assert.match(clip.assetId, /^\/api\/files\//);
    const stored = await ctx.request.get(origin + clip.assetId, { maxRedirects: 0 });
    assert.equal(stored.status(), 200);
    return digest(await stored.body());
  };
  result.edit = {
    length: doc.clips[0].length, sound: doc.sounds[0].length,
    image: await fetchDigest(doc.clips[0]), recording: await fetchDigest(doc.sounds[0]),
  };
  await page.locator(".clip-audio").first().waitFor();
  await snap("editor");
}, (r, width) => {
  assert.deepEqual(r.voices, Array(3).fill([words, "am_michael", true]));
  assert.equal(r.speech, words);
  assert(r.sampleGuard);
  assert.equal(r.podcast, "/audio/dialogue");
  assert.equal(r.effect, "/audio/sfx");
  assert.deepEqual(r.dimensions, [1280, 720]);
  assert.equal(r.edit.image, r.picture);
  assert.equal(r.edit.recording, digest(readFileSync(speech)));
  assert.equal(r.edit.length, r.edit.sound);
  assert(r.edit.length > 2);
  for (const path of pages) {
    const [x, y, w, h] = r.geometry[path];
    assert(x >= 0 && x + w <= width + 1 && y >= 52 && h > 0, path);
  }
});
