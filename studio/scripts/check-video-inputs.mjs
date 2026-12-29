// node scripts/check-video-inputs.mjs video-edit|extend [--source PORT | --run DEMO_PORT]
// Uses the Editor test reel as both the input and byte-level control. Never invokes a model.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { digest, verifyAV } from "./av-browser-proof.mjs";

const [feature] = process.argv.splice(2, 1);
assert(["extend", "video-edit"].includes(feature));
const edit = feature === "video-edit";
const promptText = edit ? "Keep the shapes and make the sky amber" : "The horizon expands into an amber sky";
const film = readFileSync("coverage/editor-export/film.mp4");
await verifyAV("studio-" + feature, [
  "src/app/(studio)/" + feature + "/page.tsx", "src/components/studio/attachments.ts", "src/components/studio/media-slot.tsx",
  "coverage/editor-export/film.mp4",
], ["empty", "failed", "preview", "reopened", "removed"], async ({ origin, ctx, page, result, button, snap, engineMode }) => {
  await page.goto(origin + "/" + feature);
  const pick = button("Video (required): upload");
  await pick.waitFor();
  if (engineMode === "both") await page.getByRole("radio", { name: "Open source", exact: true }).first().click();
  const model = button(edit ? /^Model: Mixed Media\./ : /^Model: Wan 2\.2 Fun VACE Extend\./);
  result.model = await model.getAttribute("aria-label");
  await snap("empty");

  // Move focus to the prompt during the upload. The failed tile must still offer a retry.
  const prompt = page.getByRole("textbox", { name: "Prompt", exact: true });
  await page.route(origin + "/api/uploads", async (route) => {
    await button("Cancel the upload: Video").waitFor();
    await prompt.fill(promptText);
    await route.fulfill({ status: 503, json: { error: "Storage interrupted" } });
  }, { times: 1 });
  const [picker] = await Promise.all([page.waitForEvent("filechooser"), pick.click()]);
  await picker.setFiles({ name: "Calibration.mp4", mimeType: "video/mp4", buffer: film });
  const retry = button("Try again: Video");
  await retry.waitFor();
  await prompt.blur();
  await snap("failed");
  const [response] = await Promise.all([page.waitForResponse((r) => r.url() === origin + "/api/uploads" && r.ok()), retry.click()]);
  result.input = (await response.json()).url;
  assert.match(result.input, /^\/api\/files\//);
  const stored = await ctx.request.get(origin + result.input, { maxRedirects: 0 });
  result.hash = digest(await stored.body());
  await button("Remove Video").waitFor();
  await button(/^View Video/).click();
  const preview = page.getByRole("dialog").locator("video").first();
  await preview.waitFor();
  await page.waitForFunction(() => [...document.querySelectorAll('[role="dialog"] video')].some((v) => v.duration > 0 && v.videoWidth > 0));
  result.playback = await preview.evaluate(async (v) => {
    v.muted = true;
    await v.play();
    await new Promise((resolve) => v.addEventListener("timeupdate", resolve, { once: true }));
    v.pause();
    return [v.videoWidth, v.videoHeight, v.currentTime > 0];
  });
  await snap("preview");
  await page.keyboard.press("Escape");
  await preview.waitFor({ state: "hidden" });
  await page.reload();
  await button("Remove Video").waitFor();
  result.restored = await model.getAttribute("aria-label");
  result.prompt = await prompt.evaluate((e) => e.value ?? e.textContent);
  await snap("reopened");
  await button("Remove Video").click();
  await pick.waitFor();
  await snap("removed");
  await page.reload();
  await pick.waitFor();
  result.removed = !(await button("Remove Video").isVisible());
}, (r) => {
  assert.match(r.model, /^Model: .+\. Change model$/);
  assert.equal(r.restored, r.model);
  assert.equal(r.hash, digest(film));
  assert.equal(r.prompt, promptText);
  assert.deepEqual(r.playback, [1920, 1080, true]);
  assert(r.removed);
});
