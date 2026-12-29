// node scripts/check-genjutsu.mjs [--source PORT | --run DEMO_PORT]
// The motion reference is an abstract moving card. Only the cost estimate is requested.
import assert from "node:assert/strict";
import { verifyAV } from "./av-browser-proof.mjs";
import { cards } from "./av-test-cards.mjs";
const note = "Keep the moving disc centered";
const tabs = ["Motion transfer", "Character swap", "Object swap", "Restyle", "Insert", "From picture", "Finish", "Reshoot"];

await verifyAV("genjutsu", [
  "src/components/genjutsu/genjutsu-studio.tsx", "src/lib/genjutsu-form.ts", "scripts/av-test-cards.mjs",
], ["empty", "blocked", "ready", "restored", "removed"], async ({ origin, page, result, snap, button, upload }) => {
  await page.goto(origin + "/api/status");
  const { video, picture } = await cards(page);
  await page.goto(origin + "/genjutsu");
  const nav = page.getByRole("tablist", { name: "Video swap modes" });
  await button("Choose a video").waitFor();
  result.tabs = [];
  for (const label of [...tabs.slice(1), tabs[0]]) {
    const tab = nav.getByRole("tab", { name: new RegExp("^" + label) });
    await tab.click();
    await nav.getByRole("tab", { name: new RegExp("^" + label), selected: true }).waitFor();
    result.tabs.push(label);
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  }
  await snap("empty");
  result.video = await upload(page.locator("#gj-clip-drop input[type=file]").first(), video);
  await button("Remove the clip").waitFor();
  const start = page.getByLabel("Start (seconds)", { exact: true });
  const end = page.getByLabel("End (seconds)", { exact: true });
  await end.waitFor();
  await end.fill("5");
  await end.press("Enter");
  await start.fill("1");
  await start.press("Enter");
  const prompt = page.locator("#gj-prompt");
  await prompt.fill(note);
  await prompt.blur();
  const generate = page.locator("#gj-generate");
  await generate.scrollIntoViewIfNeeded();
  result.blocked = await generate.isDisabled();
  await snap("blocked");
  const photo = page.locator('#gj-clip-drop input[type=file][accept^="image"]').first();
  result.photo = await upload(photo, picture);
  await button("Remove Reference").waitFor();
  result.ready = await generate.isEnabled();
  await snap("ready");
  const preview = page.waitForResponse((r) => r.url() === origin + "/api/genjutsu/estimate" && r.ok() && r.request().postDataJSON()?.references?.includes(result.photo));
  await page.reload();
  await button("Remove Reference").waitFor();
  await button("Remove the clip").waitFor();
  const body = (await preview).request().postDataJSON();
  result.request = { mode: body.mode, source: body.source.url, refs: body.references, range: body.range, prompt: body.prompt };
  result.restored = [await start.inputValue(), await end.inputValue(), await prompt.inputValue()];
  await snap("restored");
  await button("Remove Reference").click();
  await button("Remove the clip").click();
  await page.reload();
  await button("Choose a video").waitFor();
  await snap("removed");
}, (r) => {
  assert.deepEqual(r.tabs, [...tabs.slice(1), tabs[0]]);
  assert.match(r.photo, /^\/api\/files\//);
  assert.match(r.video, /^\/api\/files\//);
  assert(r.blocked && r.ready);
  assert.deepEqual(r.restored, ["1.0", "5.0", note]);
  assert.deepEqual(r.request, { mode: "motion", source: r.video, refs: [r.photo], range: { start: 1, end: 5 }, prompt: note });
});
