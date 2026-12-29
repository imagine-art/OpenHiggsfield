// node scripts/check-katana.mjs [--source PORT | --run DEMO_PORT]
// Uses a known two-shot reel. The only allowed Katana POST is ?preview=1.
import assert from "node:assert/strict";
import { verifyAV } from "./av-browser-proof.mjs";
import { cards } from "./av-test-cards.mjs";

const directions = "Keep the disc ochre across both shots";
await verifyAV("katana", [
  "src/components/katana/katana-studio.tsx", "src/components/katana/draft.ts", "src/lib/av/katana.ts", "scripts/av-test-cards.mjs",
], ["empty", "blocked", "split", "restored", "removed"], async ({ page, origin, result, snap, upload, button }) => {
  await page.goto(origin + "/api/status");
  const { video, picture } = await cards(page);
  await page.goto(origin + "/katana");
  await button("Upload a video").waitFor();
  await snap("empty");
  await button("Recreate").click();
  await page.getByText("Add the reference edit", { exact: true }).first().waitFor();
  await snap("blocked");
  const input = (kind) => page.locator('main input[type=file][accept^="' + kind + '"]').first();
  result.source = await upload(input("video"), video);
  const fixed = page.getByRole("radio", { name: "Every few seconds" });
  const scenes = page.getByRole("radio", { name: "At scene cuts" });
  await fixed.waitFor();
  const size = page.getByRole("slider", { name: "Segment length" });
  await size.press("ArrowLeft");
  await scenes.click();
  await page.getByText("1 cut found in your browser", { exact: true }).waitFor();
  await page.getByText("1 cut found", { exact: true }).waitFor({ state: "hidden" });
  await page.waitForFunction(() => document.querySelector("main video")?.readyState >= 2);
  await snap("split");
  result.picture = await upload(input("image"), picture);
  await button("Remove Photo").waitFor();
  const text = page.locator("#katana-instructions");
  const advanced = button(/^Advanced/);
  if (!(await text.isVisible())) await advanced.click();
  await text.fill(directions);
  const sound = page.getByRole("switch", { name: /Keep the reference/ });
  const withSoundOff = (r) => r.url() === origin + "/api/katana?preview=1" && r.ok() && r.request().postDataJSON()?.keepAudio === false;
  const previous = page.waitForResponse(withSoundOff);
  await sound.click();
  await text.blur();
  await (await previous).finished();
  const estimate = page.waitForResponse(withSoundOff);
  await page.reload();
  await button("Remove Photo").waitFor();
  await page.getByText("1 cut found in your browser", { exact: true }).waitFor();
  if (!(await text.isVisible())) await advanced.click();
  const response = await estimate;
  const body = response.request().postDataJSON();
  result.request = { shots: body.segments.map((s) => [s.start, s.end]), directions: body.instructions,
    reference: body.reference, photos: body.photos, keepAudio: body.keepAudio };
  result.response = (await response.json()).segments.length;
  result.directions = await text.inputValue();
  result.audio = await sound.getAttribute("aria-checked");
  await sound.scrollIntoViewIfNeeded();
  const selected = page.locator("#katana-model");
  result.model = await selected.innerText();
  result.fits = await selected.evaluate((el) =>
    [el, ...el.querySelectorAll("span")].every((n) => n.scrollWidth <= n.clientWidth + 1));
  await page.waitForFunction(() => document.querySelector("main video")?.readyState >= 2);
  await snap("restored");
  await fixed.click();
  result.length = await size.getAttribute("aria-valuenow");
  await button("Remove the video").click();
  await page.reload();
  await button("Upload a video").waitFor();
  await button("Remove Photo").waitFor();
  result.removed = !(await scenes.isVisible());
  await snap("removed");
}, (r) => {
  assert.match(r.source, /^\/api\/files\//);
  assert.match(r.picture, /^\/api\/files\//);
  assert.equal(r.request.reference, r.source);
  assert.deepEqual(r.request.photos, [r.picture]);
  assert.equal(r.directions, directions);
  assert.equal(r.request.directions, directions);
  assert.equal(r.audio, "false");
  assert(r.model && r.fits);
  assert.equal(r.request.keepAudio, false);
  assert.equal(r.response, 2);
  assert.equal(r.request.shots.length, 2);
  const [[start, cut], [resume, end]] = r.request.shots;
  assert.equal(start, 0);
  assert(Math.abs(cut - 4) < 0.09);
  assert.equal(resume, cut);
  assert(Math.abs(end - 8) < 0.09);
  assert.equal(r.length, "4.5");
  assert(r.removed);
});
