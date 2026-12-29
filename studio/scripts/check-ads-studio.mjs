import assert from "node:assert/strict";
import { review } from "./marketing-review.mjs";

const screens = [
  "ads", "brands-error", "template-one", "template-two", "products", "counts", "details", "kit-error",
  "empty", "ads-error", "campaign", "multiplier", "clip", "rewrite", "restored", "versions-error",
];
const templates = ["ads.maison-verre", "ads.studio-marlow"];

async function test({ page, shot, go, button, suite, outage, starter, uploadClip }) {
  await outage("/api/brands", () => go("/ads"), "Saved brands could not be loaded", "brands-error");
  await page.getByRole("heading", { name: "Make product ads" }).waitFor();
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  await shot("ads");
  const first = await starter("ads", templates[0], "template-one");
  const base = first.dest.pathname;
  assert.equal(base, "/ads/" + first.brand.id);
  const step = (name) => page.getByRole("navigation", { name: "Steps" }).getByRole("button", { name, exact: true });
  const field = (name) => page.getByLabel("Ads for " + name, { exact: true });
  const count = field(first.product.name);
  await count.waitFor();
  await shot("products");
  assert.equal(await count.inputValue(), "4");
  await button("More ads for " + first.product.name).click();
  assert.equal(await count.inputValue(), "5");
  await shot("counts");
  await step("Brand kit").click();
  await page.waitForURL((u) => u.searchParams.get("step") === "kit");
  await page.reload({ waitUntil: "domcontentloaded" });
  await button("Continue to products").waitFor();
  assert.equal(await step("Brand kit").getAttribute("aria-current"), "step");
  await shot("details");
  await page.goBack();
  await page.waitForURL((u) => u.pathname === base && u.searchParams.get("step") === "new");
  await page.waitForFunction((label) => [...document.querySelectorAll("input")].some((el) => el.getAttribute("aria-label") === label && el.value === "5"), "Ads for " + first.product.name);
  await outage("/api/brands/" + first.brand.id, () => go(base + "?step=kit"), "Brand details could not be loaded", "kit-error");
  await button("Continue to products").click();
  await count.waitFor();
  await outage("/api/ads/creatives", () => go(base + "?step=ads"), "Ads could not be loaded", "ads-error");
  await page.getByText("No ads yet", { exact: true }).waitFor();
  await shot("empty");
  await button("Create ads").click();
  await count.waitFor();
  await page.getByRole("link", { name: "Review a campaign" }).click();
  await page.waitForURL((u) => u.pathname === "/marketing/campaign" && u.searchParams.get("brand") === first.brand.id);
  await page.locator("[data-campaign]").waitFor();
  await shot("campaign");
  const second = await starter("ads", templates[1], "template-two");
  assert.notEqual(second.brand.id, first.brand.id);
  await field(second.product.name).waitFor();
  assert.equal(await field(second.product.name).inputValue(), "4", "The first brand’s edits changed this brand");
  await suite("Ad Multiplier").click();
  await page.waitForURL((u) => u.pathname === "/ads/multiplier");
  const prompt = page.locator("#mult-prompt");
  await prompt.waitFor();
  await shot("multiplier");
  await prompt.fill("Bring the product in from the left.");
  const input = page.locator("section[aria-label='Reference ad'] input[type=file]");
  const clip = await uploadClip(input);
  const watch = () => page.waitForFunction((src) => [...document.querySelectorAll("video")].some((el) =>
    el.src.includes(src) && el.readyState >= 1 && el.duration >= 4 && el.duration <= 6), clip);
  await watch();
  await shot("clip");
  const change = (name) => page.getByRole("switch", { name, exact: true });
  await change("Change hook").click();
  await change("Change CTA").click();
  const intro = page.getByLabel(/New opening line/);
  const cta = page.getByLabel(/New call to action/);
  await intro.fill("Meet the evening light.");
  await cta.fill("Explore the collection.");
  await button("More versions").click();
  await shot("rewrite");
  await page.reload({ waitUntil: "domcontentloaded" });
  await watch();
  await intro.waitFor();
  assert.equal(await intro.inputValue(), "Meet the evening light.");
  assert.equal(await cta.inputValue(), "Explore the collection.");
  await button("Generate 2 versions").waitFor();
  await intro.scrollIntoViewIfNeeded();
  await shot("restored");
  await change("Change hook").click();
  await change("Change CTA").click();
  assert.equal(await prompt.inputValue(), "Bring the product in from the left.");
  await button("Replace").click();
  await button("Upload video").waitFor();
  await outage("/api/marketing/runs", () => go("/ads/multiplier"), "Results could not be loaded", "versions-error");
  await button("Upload video").waitFor();
  return { savedCount: 5, secondCount: 4, clipRestored: true, changedText: true, back: true, campaign: true };
}

await review({
  name: "ads-editor", screens, test,
  check(row) {
    assert.deepEqual(row.writes, templates);
    assert.ok(row.savedCount === 5 && row.secondCount === 4 && row.clipRestored && row.changedText && row.back && row.campaign);
    assert.equal(row.interrupted.length, 4);
    for (const path of ["/api/brands", "/api/ads/creatives", "/api/marketing/runs"]) assert.ok(row.interrupted.includes(path));
    assert.equal(row.interrupted.filter((path) => /^\/api\/brands\/[a-z0-9_-]+$/i.test(path)).length, 1);
  },
});
