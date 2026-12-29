// node scripts/check-short-form.mjs [--source PORT | --run DEMO_PORT]
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { verifyAV } from "./av-browser-proof.mjs";
import { cards } from "./av-test-cards.mjs";

const pages = ["explainer-intro", "faceless-studio", "faceless-studio-intro", "script-to-video", "shorts-studio", "shorts-studio-intro"];
const note = "A voyage between remote mountain weather stations";
const story = "Every morning the station sends a weather balloon up through the clouds.";
await verifyAV("short-form", [
  ...pages.map((p) => "src/app/(launch)/" + p + "/page.tsx"),
  ...["short-form.tsx", "brief.tsx", "short-form.module.css"].map((p) => "src/components/short-form/" + p),
], [...pages, "channel", "draft", "clip", "invalid", "conflict"], async ({ origin, page, snap, result, button, upload }) => {
  const visit = async (path) => {
    await page.goto(origin + "/" + path);
    const h = page.locator("main h1").first();
    await h.waitFor();
    await page.evaluate(() => document.fonts.ready);
    const box = await h.boundingBox();
    result.geometry[path] = [box.x, box.y, box.width, box.height].map(Math.round);
    await snap(path);
  };
  result.geometry = {};
  await visit("explainer-intro");
  await button("Illustration 5").click();
  assert.equal(await button("Illustration 5").getAttribute("aria-pressed"), "true");
  await page.getByRole("link", { name: "Start a film" }).click();
  await page.getByLabel("What would you like to explain?").waitFor();
  await visit("faceless-studio-intro");
  await button("Next illustration").click();
  assert.equal(await button("History").getAttribute("aria-pressed"), "true");
  await page.getByLabel("Channel idea").fill(note);
  await button("Continue").click();
  await page.waitForFunction((note) => document.querySelector("main textarea")?.value === note, note);
  await page.getByRole("radio", { name: "History", checked: true }).waitFor();
  result.channel = new URL(page.url()).pathname;
  await snap("channel");
  await visit("faceless-studio");
  await page.getByLabel("Channel idea").fill(story);
  await button("Continue").click();
  await button("Replace draft").waitFor();
  await snap("conflict");
  await page.getByRole("link", { name: "Open it", exact: true }).click();
  await page.waitForFunction((note) => document.querySelector("main textarea")?.value === note, note);
  await visit("script-to-video");
  await page.getByRole("link", { name: "Bring a script" }).click();
  await page.getByLabel("Script", { exact: true }).fill(story);
  const [file] = await Promise.all([page.waitForEvent("download"), button("Save exact script as text").click()]);
  result.text = readFileSync(await file.path(), "utf8");
  await button("Continue").click();
  await page.getByLabel("What would you like to explain?").waitFor();
  await page.waitForFunction((story) => document.querySelector("main textarea")?.value === story, story);
  result.explainer = new URL(page.url()).pathname;
  await snap("draft");
  await visit("shorts-studio-intro");
  await page.getByRole("link", { name: "Browse looks" }).click();
  const looks = page.locator('main a[href^="/shorts?preset="]');
  result.total = await looks.count();
  await button("Craft").click();
  result.filtered = await looks.count();
  const id = new URL(await looks.first().getAttribute("href"), origin).searchParams.get("preset");
  await looks.first().click();
  await page.locator('[data-look="' + id + '"][aria-pressed="true"]').waitFor();
  result.preset = id;
  await visit("shorts-studio");
  const input = page.locator('main input[type=file]').first();
  await input.setInputFiles({ name: "test.txt", mimeType: "text/plain", buffer: Buffer.from("Not video") });
  await page.getByText(/Choose an MP4/).waitFor();
  await snap("invalid");
  const { video } = await cards(page);
  result.upload = await upload(input, video);
  await button("Remove the clip").waitFor();
  result.clip = new URL(page.url()).searchParams.get("video");
  await snap("clip");
}, (r, width) => {
  assert.equal(r.text, story);
  assert.equal(r.channel, "/faceless");
  assert.equal(r.explainer, "/explainer");
  assert(r.total > 10 && r.filtered > 0 && r.filtered < r.total);
  assert.match(r.preset, /^shorts-/);
  assert.match(r.upload, /^\/api\/files\//);
  assert.equal(r.clip, r.upload);
  for (const path of pages) {
    const [x, y, w, h] = r.geometry[path];
    assert(x >= 0 && x + w <= width + 1 && y >= 52 && h > 0, path);
  }
});
