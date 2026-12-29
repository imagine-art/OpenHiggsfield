import assert from "node:assert/strict";
import { review } from "./marketing-review.mjs";

const shots = [
  "studio", "products-error", "results-error", "draft", "restored", "click", "kit-error", "missing",
  "scene-one", "scene-two", "photo-one", "photo-two", "ad-one", "ad-two", "script", "script-restored",
];
const sceneIds = ["mk.perfume-moss", "mk.bag-packshot"];
const videoIds = ["c2a.eau-de-verre", "c2a.marlow-bag"];

async function test({ page, shot, go, button, radio, suite, outage, starter }) {
  const home = "/marketing";
  const click = home + "/click-to-ad";
  const prompt = page.getByRole("textbox", { name: "Prompt", exact: true });
  const tab = (name) => page.getByRole("tab", { name, exact: true });
  const phrase = "Show the bottle from above against a deep green field.";
  await outage("/api/products", () => go(home), "Saved products could not be loaded", "products-error");
  await prompt.waitFor();
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  await shot("studio");
  await outage("/api/marketing/runs", () => tab("My generations").click(), "Results could not be loaded", "results-error");
  await tab("Templates").click();
  await radio("Video mode").click();
  await prompt.fill(phrase);
  const settings = page.getByRole("button", { name: /^Settings: / }).first();
  await settings.click();
  await page.getByRole("radiogroup", { name: "Aspect ratio" }).getByRole("radio", { name: "1:1", exact: true }).click();
  const duration = page.getByRole("slider", { name: "Length in seconds" });
  await duration.press("Home");
  await duration.press("ArrowRight");
  assert.equal(await duration.inputValue(), "6");
  await shot("draft");
  await page.keyboard.press("Escape");
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForFunction((v) => [...document.querySelectorAll("textarea")].some((el) => el.value === v), phrase);
  assert.equal(await radio("Video mode").getAttribute("aria-checked"), "true");
  assert.match(await settings.getAttribute("aria-label"), /1:1.*6s/);
  await shot("restored");
  await suite("Click to Ad").click();
  await page.waitForURL((url) => url.pathname === click);
  await page.getByLabel("Brand name on the end card").fill("Citrus Press");
  await page.getByLabel("Product name on the end card").fill("Daybreak");
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  await shot("click");
  const missing = "/api/products/removed_item";
  await outage(missing, () => go(click + "?product=removed_item"), "This product could not be opened", "kit-error");
  const returnLink = page.getByRole("link", { name: "Choose another product" });
  await returnLink.waitFor();
  await shot("missing");
  await returnLink.click();
  await page.waitForURL((url) => url.pathname === click && !url.searchParams.has("product"));
  await returnLink.waitFor({ state: "hidden" });

  const products = [];
  for (let i = 0; i < 2; i++) {
    const suffix = i ? "two" : "one";
    const { product, dest } = await starter("marketing", sceneIds[i], "scene-" + suffix);
    products.push(product);
    assert.equal(dest.searchParams.get("template"), i ? "ps-studio-white" : "ps-moss-stone");
    const image = page.locator("[data-slot-key='product'] img").first();
    await image.waitFor();
    await button("Clear template").waitFor();
    assert.equal(await prompt.inputValue(), "", "A handoff picked up a different draft");
    assert.equal(await image.getAttribute("src"), product.images[0]);
    await shot("photo-" + suffix);
  }
  const script = page.getByLabel("Script instructions");
  const direction = "Keep the opening focused on the cap.";
  const select = (p) => page.locator("button[aria-pressed]").filter({ hasText: p.name }).first();
  for (let i = 0; i < 2; i++) {
    const { product } = await starter("click-to-ad", videoIds[i], i ? "ad-two" : "ad-one");
    assert.equal(product.id, products[i].id);
    await page.getByRole("heading", { name: "Your product kit" }).waitFor();
    assert.equal(await select(product).getAttribute("aria-pressed"), "true");
    await radio("Product only").click();
    await radio("High").click();
    await radio("Custom script").click();
    assert.equal(await script.inputValue(), "");
    if (!i) {
      await script.fill(direction);
      await shot("script");
      await page.reload({ waitUntil: "domcontentloaded" });
      await script.waitFor();
      assert.equal(await script.inputValue(), direction);
      await script.scrollIntoViewIfNeeded();
      await shot("script-restored");
      await select(products[1]).click();
      await radio("Custom script").click();
      assert.equal(await script.inputValue(), "", "Instructions carried over between products");
      await select(product).click();
      assert.equal(await script.inputValue(), direction);
    }
  }
  return { editor: true, duration: 6, restored: true, distinctScripts: true, starterReuse: true };
}

await review({
  name: "marketing-editor", screens: shots, test,
  check(row) {
    assert.deepEqual(row.writes, [...sceneIds, ...videoIds]);
    assert.deepEqual(row.interrupted, ["/api/products", "/api/marketing/runs", "/api/products/removed_item"]);
    assert.ok(row.editor && row.duration === 6 && row.restored && row.distinctScripts && row.starterReuse);
  },
});
