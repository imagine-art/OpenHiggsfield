// node scripts/check-virality.mjs [--source PORT | --run DEMO_PORT]
// The browser analyses a local film. The harness blocks every non-read request.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { verifyAV } from "./av-browser-proof.mjs";

await verifyAV("virality", [
  "src/components/virality/virality-studio.tsx", "src/components/virality/measure.ts",
  "src/components/virality/report.ts", "src/lib/av/virality.ts",
], ["empty", "error", "measured", "restored", "forgotten"], async ({ page, origin, result, button, snap }) => {
  await page.goto(origin + "/virality");
  const input = page.locator('main input[type=file][accept^="video"]').first();
  await button("Upload a video").waitFor();
  await snap("empty");
  await input.setInputFiles({ name: "broken.mp4", mimeType: "video/mp4", buffer: Buffer.from("broken") });
  await button("Remove the video").waitFor();
  await button("Check the hook").click();
  await page.getByText("Couldn't analyse this video", { exact: true }).waitFor();
  await snap("error");
  await button("Remove the video").click();
  await input.setInputFiles("coverage/editor-export/film.mp4");
  await button("Remove the video").waitFor();
  await button("Check the hook").click();
  const download = button("Download report");
  await download.waitFor();
  await page.getByRole("list", { name: "Summary" }).waitFor();
  await snap("measured");
  const read = async () => {
    const [file] = await Promise.all([page.waitForEvent("download"), download.click()]);
    assert.equal(file.suggestedFilename(), "hook-report.json");
    return JSON.parse(readFileSync(await file.path(), "utf-8"));
  };
  result.report = await read();
  await page.reload();
  await page.getByText("Previous check", { exact: true }).waitFor();
  await button("Upload a video").waitFor();
  result.reopened = await read();
  await snap("restored");
  await button("Forget report").click();
  await download.waitFor({ state: "detached" });
  await page.reload();
  await button("Upload a video").waitFor();
  result.forgotten = !(await download.count()) && await page.evaluate(() => !sessionStorage.getItem("fuobe:kept:hook-report"));
  await snap("forgotten");
}, ({ report, reopened, forgotten }) => {
  assert(forgotten);
  assert.deepEqual(report, reopened);
  assert.doesNotMatch(JSON.stringify(report), /blob:|data:|film\.mp4|\/api\/files/);
  assert(report.seconds >= 2.4 && report.seconds < 2.8);
  const ids = ["motion", "change", "faces", "text", "sound", "contrast", "format"];
  assert.deepEqual(report.signals.map((row) => row.id).sort(), ids.sort());
  const detail = (id) => report.signals.find((s) => s.id === id).detail;
  assert.match(detail("sound"), /dBFS/);
  assert.match(detail("contrast"), /%/);
  assert.match(detail("format"), /1920/);
});
