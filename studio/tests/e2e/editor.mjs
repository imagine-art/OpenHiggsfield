// Adapted from OpenHiggsfield's editor controls test (Apache-2.0). See CREDITS.md.
import assert from "node:assert/strict";
import { DESKTOP, launch, openRoute } from "./_browser.mjs";

const browser = await launch();
try {
  const page = await browser.newPage(DESKTOP);
  await openRoute(page, new URL("/editor", process.argv[2] ?? "http://localhost:3000").href);
  const png = await page.evaluate(() => document.createElement("canvas").toDataURL().split(",")[1]);
  await page.locator('input[type=file][multiple]').setInputFiles(["first", "second"].map((name) => ({
    name: name + ".png", mimeType: "image/png", buffer: Buffer.from(png, "base64"),
  })));
  const join = page.getByLabel("Transition 1 · Cut");
  await join.press("Space");
  await page.getByLabel("Transition", { exact: true }).selectOption("push");
  await page.getByLabel("Overlap").evaluate((input) => {
    input.valueAsNumber = 1;
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await page.getByText("Done", { exact: true }).click();
  assert.equal(await page.locator(".clip-image").last().evaluate((clip) => clip.style.left), "120px");
  await page.getByLabel("Add caption").click();
  await page.getByLabel("Caption text").fill("A word");
  const start = page.getByLabel("Start (s)");
  await start.fill("2.05");
  await start.press("Enter");
  const cue = page.getByRole("button", { name: "A word" });
  assert.equal(await cue.evaluate((el) => el.style.left), "123px");
  await cue.press("Delete");
  assert.equal(await cue.count(), 0);
  await page.getByLabel("Undo").click();
  await cue.waitFor();
  assert.equal(await page.locator(".clip-title").count(), 0);
} finally {
  await browser.close();
}
