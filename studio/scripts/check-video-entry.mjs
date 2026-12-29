// node scripts/check-video-entry.mjs [--source PORT | --run DEMO_PORT]
// Exercises the guide and clip handoffs only. A recording is reused without speech synthesis.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { verifyAV } from "./av-browser-proof.mjs";
import { cards } from "./av-test-cards.mjs";

const recording = "coverage/local-speech/voice.wav";
const pages = ["lipsync-studio", "mixed-media-intro", "genjutsu-intro"];
await verifyAV("video-entry", [
  ...pages.map((path) => "src/app/(launch)/" + path + "/page.tsx"),
  ...["video-entry.tsx", "video-entry.module.css", "swap-entry.tsx", "swap-entry.module.css"].map((path) => "src/components/video-entry/" + path),
  recording, "scripts/av-test-cards.mjs",
], [...pages, "blocked", "inputs", "voice", "look", "styles", "mode"], async ({ page, origin, snap, result, button }) => {
  await page.goto(origin + "/api/status");
  const { picture, video } = await cards(page);
  const visit = async (path) => {
    await page.goto(origin + "/" + path);
    await page.locator("main h1").first().waitFor();
    await snap(path);
    const h = await page.locator("main h1").first().boundingBox();
    result.headings[path] = [h.x, h.y, h.width, h.height].map(Math.round);
  };
  const link = (name) => page.getByRole("link", { name, exact: true }).first();
  result.headings = {};
  await visit("lipsync-studio");
  const modes = page.locator("main");
  const review = button("Review in studio");
  await review.click();
  await page.getByText("Select a portrait or clip and a voice recording.").waitFor();
  await snap("blocked");
  await modes.getByRole("button", { name: "Video", exact: true }).click();
  await page.getByLabel("Video file").setInputFiles(video);
  await modes.getByRole("button", { name: "Portrait", exact: true }).click();
  await page.getByLabel("Portrait file").setInputFiles(picture);
  await page.getByLabel("Voice recording", { exact: true }).setInputFiles({ name: "voice.wav", buffer: readFileSync(recording), mimeType: "audio/wav" });
  await snap("inputs");
  await review.click();
  await page.waitForURL(/\/lipsync\?/);
  result.inputs = Object.fromEntries(new URL(page.url()).searchParams);
  await button("Remove Portrait").waitFor();
  await button("Remove Voice").waitFor();
  await snap("voice");
  await visit("mixed-media-intro");
  await button("Next look").click();
  const choose = link("Use this look");
  result.preset = new URL(await choose.getAttribute("href"), origin).searchParams.get("preset");
  await choose.scrollIntoViewIfNeeded();
  await snap("look");
  await choose.click();
  await page.locator('[data-look="' + result.preset + '"][aria-pressed="true"]').waitFor();
  result.mixed = new URL(page.url()).pathname;
  await visit("genjutsu-intro");
  await link("Explore edit modes").click();
  const tabs = page.getByRole("group", { name: "Edit modes" });
  await tabs.getByRole("button", { name: "Restyle", exact: true }).click();
  result.count = await tabs.getByRole("button").count();
  await snap("styles");
  await link("Open restyle").click();
  await page.getByRole("tab", { name: /^Restyle/, selected: true }).waitFor();
  result.mode = new URL(page.url()).pathname;
  await snap("mode");
}, (r, width) => {
  assert.match(r.inputs.image, /^\/api\/files\//);
  assert.match(r.inputs.audio, /^\/api\/files\//);
  assert.equal(r.inputs.video, undefined);
  assert.match(r.preset, /^mixed-/);
  assert.equal(r.mixed, "/mixed-media");
  assert.equal(r.mode, "/genjutsu");
  assert.equal(r.count, 8);
  const expected = width === 390 ? [[40, 152, 310, 224], [16, 168, 358, 144], [61, 569, 269, 51]] :
    [[376, 152, 1024, 112], [320, 168, 800, 112], [468, 597, 504, 95]];
  for (const [i, path] of pages.entries()) {
    assert.deepEqual(r.headings[path], expected[i], path + " at " + width);
  }
});
