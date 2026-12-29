// One isolated local board. No model jobs or outside connections.
// node scripts/check-canvas-navigation.mjs --run PORT
import assert from "node:assert/strict";
import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "playwright-core";

const [mode, port, ...extra] = process.argv.slice(2);
const dir = process.env.CANVAS_EVIDENCE || "coverage/canvas-navigation";
const expected = { jumpAcrossPages: true, mapToggle: true, zoom: [25, 200, 50], desktop: 1440, phone: 390 };
if (!mode) {
  const { id, ...result } = JSON.parse(await readFile(join(dir, "result.json"), "utf8"));
  assert.ok(id);
  assert.deepEqual(result, expected);
  for (const width of [1440, 390]) {
    for (const screen of ["search", "match"]) assert.ok((await stat(join(dir, width + "-" + screen + ".png"))).size > 1000);
  }
  console.log(JSON.stringify(result));
  process.exit(0);
}
assert.ok(mode === "--run" && /^\d+$/.test(port) && Number(port) > 0 && Number(port) < 65536 && !extra.length);
const origin = "http://127.0.0.1:" + port;
const status = await (await fetch(origin + "/api/status", { redirect: "error" })).json();
assert.ok(!status.pool && !status.remote && !status.ownerGpu && !status.viewer);
await mkdir(dir, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ["--disable-background-networking"] });
const page = await browser.newPage({ viewport: { width: 1440, height: 960 }, serviceWorkers: "block" });
const errors = [];
page.setDefaultTimeout(18000);
page.on("pageerror", err => errors.push(err.message));
await page.context().route("**/*", route => {
  const req = route.request();
  const url = new URL(req.url());
  if (url.origin !== origin) return route.abort();
  if (req.method() === "POST" && (url.pathname.includes("/run") || url.pathname.includes("/generations"))) {
    errors.push("Unexpected model job");
    return route.abort();
  }
  return route.continue();
});

const button = name => page.getByRole("button", { name, exact: true });
const shot = name => page.screenshot({ path: join(dir, name + ".png"), animations: "disabled" });
async function search(width, query, id) {
  await button("Find on canvas").click();
  const field = page.getByPlaceholder("Find a step, prompt or comment");
  await field.fill("nothing-here-239412");
  await page.getByText(/No matches/).first().waitFor();
  await field.fill(query);
  await page.getByRole("option").filter({ hasText: query }).waitFor();
  await shot(width + "-search");
  await field.press("Enter");
  await field.waitFor({ state: "hidden" });
  await page.waitForFunction(id => {
    const el = document.querySelector(".react-flow__node.selected[data-id='" + id + "']");
    if (!el) return false;
    const box = el.getBoundingClientRect();
    return box.x > 0 && box.y > 0 && box.width > 200 && box.right <= innerWidth && box.bottom <= innerHeight;
  }, id);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await shot(width + "-match");
}
async function zoom(value) {
  await page.getByLabel("Board zoom", { exact: true }).selectOption(String(value));
  await page.waitForFunction(value => {
    const el = document.querySelector(".react-flow__viewport");
    return Math.abs(new DOMMatrix(getComputedStyle(el).transform).a * 100 - value) < 1;
  }, value);
}
try {
  await page.goto(origin + "/canvas/start/pixel-film", { timeout: 60000 });
  const [created] = await Promise.all([
    page.waitForResponse(r => r.url() === origin + "/api/canvases" && r.request().method() === "POST"),
    button("Use template").click(),
  ]);
  assert.equal(created.status(), 201);
  const { id } = await created.json();
  await page.waitForURL(origin + "/canvas/" + id);
  await button("Run all").waitFor();
  await page.waitForTimeout(400);
  await button("Mini map").click();
  await page.locator(".react-flow__minimap").waitFor({ state: "hidden" });
  await button("Mini map").click();
  await page.locator(".react-flow__minimap").waitFor();
  await zoom(25);
  await zoom(200);
  await button("Add a page").click();
  await page.getByRole("tab", { name: "Page 2", selected: true }).waitFor();
  await search(1440, "cactus", "prompt");
  await page.getByRole("tab", { name: "Page 1", selected: true }).waitFor();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("tab", { name: "Board" }).waitFor();
  await page.waitForTimeout(400);
  await zoom(50);
  await search(390, "sharp", "title");
  assert.deepEqual(errors, []);
  const proof = { id, jumpAcrossPages: true, mapToggle: true, zoom: [25, 200, 50], desktop: 1440, phone: 390 };
  await writeFile(join(dir, "result.json"), JSON.stringify(proof, null, 2) + "\n");
  console.log(JSON.stringify(proof));
} catch (err) {
  await shot("failure").catch(() => {});
  console.error(errors, (await page.locator("body").innerText().catch(() => "")).slice(-850));
  throw err;
} finally {
  await browser.close();
}
