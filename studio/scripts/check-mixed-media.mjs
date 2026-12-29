// node scripts/check-mixed-media.mjs [--source PORT | --run DEMO_PORT]
// Only file input, trim, local settings and estimates. Rendering endpoints are blocked.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { verifyAV } from "./av-browser-proof.mjs";
const film = readFileSync("coverage/editor-export/film.mp4");
await verifyAV("mixed-media", [
  "src/components/mixed-media/mixed-studio.tsx", "src/components/mixed-media/settings.tsx",
  "src/components/av/video-selection.ts", "coverage/editor-export/film.mp4",
], ["empty", "error", "tuned", "restored", "guide"], async ({ page, origin, width, upload, button, snap, result }) => {
  await page.goto(origin + "/mixed-media");
  const preset = page.locator('[data-look="mixed-sketch"]');
  await button("Choose a video").waitFor();
  await snap("empty");
  await page.getByLabel("Search presets").fill("Sketch");
  await preset.click();
  await button(/^Advanced settings/i).click();
  const field = page.getByLabel("Ink colour (hex)", { exact: true });
  await field.fill("#xyz101");
  assert.equal(await field.getAttribute("aria-invalid"), "true");
  await snap("error");
  await field.fill("#275a93");
  await field.press("Enter");
  await button("Save in this browser").click();
  const video = page.locator("#mm-editor input[type=file]").first();
  result.source = await upload(video, { name: "Cards.mp4", mimeType: "video/mp4", buffer: film });
  const start = page.getByLabel("Start (seconds)", { exact: true });
  const end = page.getByLabel("End (seconds)", { exact: true });
  await page.waitForFunction(() => !document.querySelector('input[aria-label="Start (seconds)"]')?.disabled);
  await start.fill("0.3");
  await start.press("Enter");
  await end.fill("2.3");
  await end.press("Enter");
  const radio = (name) => page.getByRole("radio", { name, exact: true });
  await radio("Manual").click();
  const fps = page.getByRole("spinbutton", { name: "Frames per second" });
  await fps.fill("9");
  await fps.blur();
  await page.waitForURL((url) => url.searchParams.get("start") === "0.3" && url.searchParams.get("end") === "2.3");
  await snap("tuned");
  await radio("Smooth").click();
  await page.reload();
  await page.locator('[data-look="mixed-sketch"][aria-pressed="true"]').waitFor();
  await page.locator('[role="radio"][aria-checked="true"]').filter({ hasText: "Smooth" }).waitFor();
  const price = page.waitForResponse((r) => r.url() === origin + "/api/mixed-media/estimate" && r.ok() && r.request().postDataJSON()?.fps === 9);
  await radio("Per frame").click();
  result.fps = await fps.inputValue();
  const body = (await price).request().postDataJSON();
  result.estimate = { start: body.range.start, end: body.range.end, fps: body.fps, source: body.source.url };
  result.range = [await start.inputValue(), await end.inputValue()];
  if (!(await field.isVisible())) await button(/^Advanced settings/i).click();
  result.ink = await field.inputValue();
  await snap("restored");
  await page.getByRole("tab", { name: width === 390 ? "Guide" : "How it works" }).click();
  await button("Choose a preset").waitFor();
  await snap("guide");
  await page.getByRole("tab", { name: width === 390 ? "Presets" : "All presets" }).click();
  await page.locator('[data-look="mixed-sketch"][aria-pressed="true"]').waitFor();
  await start.waitFor();
  result.returned = [await start.inputValue(), await end.inputValue()];
}, (r) => {
  assert.match(r.source, /^\/api\/files\//);
  assert.equal(r.ink.toLowerCase(), "#275a93");
  assert.equal(r.fps, "9");
  assert.deepEqual(r.range, ["0.3", "2.3"]);
  assert.deepEqual(r.returned, r.range);
  assert.deepEqual(r.estimate, { start: 0.3, end: 2.3, fps: 9, source: r.source });
});
