// node scripts/check-explainer.mjs [--source PORT | --run DEMO_PORT]
// Uses one original document and the studio's own estimate. No episode creation or narration.
import assert from "node:assert/strict";
import { verifyAV } from "./av-browser-proof.mjs";
const note = "Explain how a shadow changes as a lamp moves closer";
const privateText = "The light starts 2 metres from a paper disc and moves toward it.";
await verifyAV("explainer", [
  "src/components/explainer/explainer-studio.tsx", "src/components/explainer/draft.ts",
  "src/app/(studio)/explainer/[id]/page.tsx", "src/app/(studio)/explainer/start/[id]/page.tsx",
], ["empty", "source", "invalid", "ready", "restored", "starter", "prefilled", "missing"], async ({ origin, page, result, button, snap }) => {
  await page.goto(origin + "/explainer");
  const topic = page.getByLabel("What would you like to explain?");
  await topic.waitFor();
  await snap("empty");
  await topic.fill(note);
  await page.locator('main input[type=file][accept*=".txt"]').first().setInputFiles({
    name: "lamp.txt", mimeType: "text/plain", buffer: Buffer.from(privateText),
  });
  const remove = button("Remove lamp.txt");
  await remove.waitFor();
  await page.getByText(/Reattach your sources/).waitFor();
  await snap("source");
  const vertical = page.getByRole("radio", { name: "Vertical" });
  await vertical.click();
  await page.getByRole("combobox", { name: "Duration" }).click();
  await page.getByRole("option", { name: "Manual" }).click();
  const seconds = page.getByLabel(/^Seconds /);
  await seconds.fill("7");
  assert.equal(await seconds.getAttribute("aria-invalid"), "true");
  await button("Generate").click();
  await page.getByText(/Choose Auto or enter 15 to 600 seconds/).waitFor();
  await snap("invalid");
  await seconds.fill("39");
  const subtitles = page.getByRole("switch", { name: "Subtitles" });
  if (await subtitles.isChecked()) await subtitles.click();
  await button("More settings").click();
  const frames = page.getByRole("radio", { name: "Frame by frame", exact: true });
  await frames.click();
  const review = page.getByRole("switch", { name: /Review the script first/ });
  await review.click();
  await snap("ready");
  await page.keyboard.press("Escape");
  const estimate = page.waitForResponse((r) => r.url() === origin + "/api/faceless/estimate" && r.ok() &&
    r.request().postDataJSON()?.settings?.animation === "frames" && r.request().postDataJSON()?.settings?.length === 39);
  await page.reload();
  const { kind, settings } = (await estimate).request().postDataJSON();
  result.request = { kind, animation: settings.animation, aspect: settings.aspect, subtitles: settings.subtitles, length: settings.length };
  result.topic = await topic.inputValue();
  result.seconds = await seconds.inputValue();
  result.vertical = await vertical.isChecked();
  result.subtitles = await subtitles.isChecked();
  result.sourceGone = !(await remove.count()) && await page.evaluate((text) =>
    !JSON.stringify(sessionStorage).includes(text) && !JSON.stringify(localStorage).includes(text), privateText);
  await button("More settings").click();
  result.review = await review.isChecked();
  result.frames = await frames.isChecked();
  await snap("restored");
  await page.goto(origin + "/explainer/start/ex.couture-400-hours");
  const use = page.getByRole("link", { name: "Use template" });
  await use.waitFor();
  await snap("starter");
  await use.click();
  await page.waitForFunction(() => document.querySelector("main textarea")?.value.includes("400 hours"));
  result.starter = {
    topic: await topic.inputValue(), horizontal: await page.getByRole("radio", { name: "Horizontal" }).isChecked(),
    duration: await page.getByRole("combobox", { name: "Duration" }).innerText(),
  };
  await snap("prefilled");
  await page.goto(origin + "/explainer/absent-" + Date.now());
  await page.getByText("This page isn’t here", { exact: true }).waitFor();
  await snap("missing");
}, (r) => {
  assert.deepEqual(r.request, { kind: "explainer", animation: "frames", aspect: "9:16", subtitles: false, length: 39 });
  assert.equal(r.topic, note);
  assert.equal(r.seconds, "39");
  assert(r.vertical && !r.subtitles && r.sourceGone && r.review && r.frames);
  assert.match(r.starter.topic, /400 hours/);
  assert(r.starter.horizontal);
  assert.match(r.starter.duration, /1 minute/);
});
