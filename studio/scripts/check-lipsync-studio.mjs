// node scripts/check-lipsync-studio.mjs [--source PORT | --run DEMO_PORT]
// Uses the saved test voice from check-local-speech. No new inference.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { verifyAV } from "./av-browser-proof.mjs";

await verifyAV("lipsync-studio", [
  "src/app/(studio)/lipsync/page.tsx", "src/components/studio/media-slot.tsx", "src/components/studio/attachments.ts",
  "src/components/audio-tools/clean-voice-switch.tsx",
  "coverage/local-speech/voice.wav", "coverage/editor-export/film.mp4",
], ["empty", "failed", "portrait", "video", "reopened"], async ({ page, button, result, snap, origin, upload }) => {
  await page.goto(origin + "/lipsync");
  await button("Portrait: upload").waitFor();
  await button(/Generate.*Add a portrait or a video/i).waitFor();
  await snap("empty");
  const input = (type) => page.locator('input[type=file][accept^="' + type + '"]').first();
  const png = await page.evaluate(() => {
    const canvas = Object.assign(document.createElement("canvas"), { width: 640, height: 640 });
    const g = canvas.getContext("2d");
    g.fillStyle = "#053b4d";
    g.fillRect(0, 0, 640, 640);
    g.fillStyle = "#efac5c";
    g.beginPath();
    g.roundRect(110, 110, 420, 420, 130);
    g.fill();
    g.fillStyle = "#103948";
    for (const x of [225, 415]) {
      g.beginPath();
      g.arc(x, 270, 31, 0, Math.PI * 2);
      g.fill();
    }
    g.lineWidth = 26;
    g.strokeStyle = g.fillStyle;
    g.beginPath();
    g.arc(320, 337, 80, 0.28, Math.PI - 0.28);
    g.stroke();
    return canvas.toDataURL().split(",")[1];
  });
  const original = { name: "Pebble.png", mimeType: "image/png", buffer: Buffer.from(png, "base64") };
  const voice = { name: "Narration.wav", mimeType: "audio/wav", buffer: readFileSync("coverage/local-speech/voice.wav") };
  const video = { name: "Cards.mp4", mimeType: "video/mp4", buffer: readFileSync("coverage/editor-export/film.mp4") };
  await page.route(origin + "/api/uploads", async (route) => {
    await button("Cancel the upload: Portrait").waitFor();
    await route.fulfill({ status: 503, json: { error: "Save interrupted. Add the picture again." } });
  }, { times: 1 });
  const [picker] = await Promise.all([page.waitForEvent("filechooser"), button("Portrait: upload").click()]);
  await picker.setFiles(original);
  await button("Try again: Portrait").waitFor();
  await snap("failed");
  const [retry] = await Promise.all([page.waitForResponse((r) => r.url() === origin + "/api/uploads" && r.ok()),
    button("Try again: Portrait").click()]);
  result.portrait = (await retry.json()).url;
  result.voice = await upload(input("audio"), voice);
  await button("Remove Voice").waitFor();
  await button("Remove Portrait").waitFor();
  await page.getByRole("switch", { name: /Reduce noise and echo on upload/ }).waitFor();
  await page.getByRole("switch", { name: /Clean the voice first/ }).waitFor();
  const prompt = page.getByRole("textbox", { name: "Prompt", exact: true });
  const note = "Gentle tilt toward the microphone";
  await prompt.fill(note);
  await prompt.blur();
  await snap("portrait");
  await button("Remove Portrait").click();
  await button("Portrait: upload").waitFor();
  result.video = await upload(input("video"), video);
  await button("Remove Video").waitFor();
  await button("Remove Voice").waitFor();
  await button(/Model: InfiniteTalk/).click();
  await page.getByText("LatentSync 1.6", { exact: true }).first().click();
  await button(/Model: LatentSync/).waitFor();
  await snap("video");
  await page.reload();
  await button("Remove Video").waitFor();
  await button("Remove Voice").waitFor();
  await button(/Model: LatentSync/).waitFor();
  result.model = await button(/Model: LatentSync/).getAttribute("aria-label");
  result.prompt = await prompt.evaluate((el) => el.value ?? el.textContent);
  await snap("reopened");
  result.removed = await button("Portrait: upload").isVisible();
}, (r) => {
  for (const ref of [r.voice, r.portrait, r.video]) assert.match(ref, /^\/api\/files\//);
  assert(r.removed);
  assert.match(r.model, /LatentSync 1\.6/);
  assert.equal(r.prompt, "Gentle tilt toward the microphone");
});
