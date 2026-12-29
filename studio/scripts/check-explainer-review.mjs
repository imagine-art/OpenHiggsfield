// node scripts/check-explainer-review.mjs --run PORT on an isolated demo with all providers disabled.
// The offline scene writer stops at review. Rendering and external requests are blocked.
import assert from "node:assert/strict";
import { verifyAV } from "./av-browser-proof.mjs";

const topic = "Why does a lamp make a shadow grow as it moves closer? Stand a card on a table. Place a large screen behind it. Move the lamp closer to the card and compare the edge of the shadow.";
const drawing = "Brass reading lamp shining toward a paper circle, seen from the side.";
await verifyAV("explainer-review", [
  "src/components/explainer/explainer-studio.tsx", "src/components/faceless/script-review.tsx",
  "src/components/faceless/episode-view.tsx", "src/app/api/explainer/route.ts",
  "src/app/(studio)/explainer/[id]/page.tsx",
], ["topic", "review", "saved", "reopened"], async ({ page, ctx, origin, result, snap, button }) => {
  await page.goto(origin + "/explainer");
  await page.getByLabel("What would you like to explain?").fill(topic);
  await button("More settings").click();
  const review = page.getByRole("switch", { name: /Review the script first/ });
  if (!(await review.isChecked())) await review.click();
  assert(await review.isChecked());
  await snap("topic");
  await page.keyboard.press("Escape");
  const created = page.waitForResponse((res) => res.url() === origin + "/api/explainer" && res.request().method() === "POST");
  await button("Generate").click();
  const response = await created;
  assert.equal(response.status(), 201);
  const { id } = await response.json();
  assert.match(id, /^[\w-]+$/);
  result.review = response.request().postDataJSON().review;
  await page.waitForURL(origin + "/explainer/" + id);
  const images = page.getByPlaceholder("What the picture shows");
  await images.first().waitFor();
  const route = origin + "/api/faceless/episodes/" + id;
  const getEpisode = async () => {
    const res = await ctx.request.get(route, { maxRedirects: 0 });
    assert.equal(res.status(), 200);
    return (await res.json()).episode;
  };
  const before = await getEpisode();
  result.offline = before.script.offline;
  result.topic = before.topic;
  result.blocks = before.script.blocks.length;
  result.kind = before.kind;
  await snap("review");
  const update = page.waitForResponse((res) => res.url() === route && res.request().method() === "PATCH" && res.ok());
  await images.first().fill(drawing);
  await update;
  await page.getByText("Saved", { exact: true }).first().waitFor();
  await snap("saved");
  await page.reload();
  await images.first().waitFor();
  result.picture = await images.first().inputValue();
  const saved = await getEpisode();
  result.status = saved.status;
  result.transcriptPreserved = saved.script.blocks.map((b) => b.narration).join("") === before.script.blocks.map((b) => b.narration).join("");
  await snap("reopened");
}, (result) => {
  assert.equal(result.review, true);
  assert.equal(result.offline, true);
  assert.equal(result.kind, "explainer");
  assert.equal(result.topic, topic);
  assert(result.blocks > 0 && result.transcriptPreserved);
  assert.equal(result.status, "review");
  assert.equal(result.picture, drawing);
});
