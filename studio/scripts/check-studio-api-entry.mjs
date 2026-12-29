// node scripts/check-studio-api-entry.mjs [--source PORT | --run DEMO_PORT]
// Uses the local, read-only catalog. No token is read, generated or entered.
import assert from "node:assert/strict";
import { digest, verifyAV } from "./av-browser-proof.mjs";

await verifyAV("studio-api-entry", [
  "src/app/(launch)/studio-api/page.tsx",
  ...["catalog.ts", "studio-api.tsx", "studio-api.module.css"].map((p) => "src/components/studio-api/" + p),
], ["home", "example", "blocked", "empty", "results", "guide"], async ({ page, origin, result, button, snap }) => {
  await page.goto(origin + "/studio-api");
  const title = page.locator("main h1");
  await title.waitFor();
  await snap("home");
  const box = await title.boundingBox();
  result.title = [box.x, box.y, box.width, box.height].map(Math.round);
  await page.getByRole("link", { name: "Try the catalog" }).click();
  const category = page.getByRole("combobox", { name: "Category" });
  const words = page.getByLabel("Search models", { exact: true });
  const code = page.locator("main pre code");
  const read = button("Read models");
  const found = page.getByRole("list", { name: "Model results" });
  await category.selectOption("audio");
  await words.fill("no match & no such model");
  await button("JavaScript").click();
  result.js = await code.innerText();
  await snap("example");
  await button("CLI").click();
  result.cli = await code.innerText();
  await button("HTTP").click();
  result.http = await code.innerText();
  const filter = origin + "/api/models?kind=audio&q=no+match+%26+no+such+model";
  // Only the permission-denied state is simulated. All successful responses come from the studio.
  await page.route(filter, (route) => route.fulfill({ status: 403, contentType: "text/plain", body: "" }), { times: 1 });
  await read.click();
  await page.getByText(/limits catalog access/).waitFor();
  await snap("blocked");
  const none = page.waitForResponse((r) => r.url() === filter && r.status() === 200);
  await read.click();
  result.none = (await (await none).json()).items.length;
  await page.getByText("0 models found", { exact: true }).waitFor();
  await snap("empty");
  result.kinds = {};
  for (const kind of ["audio", "video", "image"]) {
    await category.selectOption(kind);
    await words.fill("");
    const incoming = page.waitForResponse((r) => r.url() === origin + "/api/models?kind=" + kind && r.status() === 200);
    await read.click();
    const res = await incoming;
    const { items } = await res.json();
    assert.equal(res.request().method(), "GET");
    await found.waitFor();
    const ids = await found.locator("li code").allTextContents();
    result.kinds[kind] = {
      count: items.length, list: digest(JSON.stringify(ids)), actual: digest(JSON.stringify(items.map((m) => m.id))),
    };
  }
  await snap("results");
  await page.getByRole("link", { name: "View the guide" }).click();
  await page.getByRole("heading", { name: "Connect to your studio" }).scrollIntoViewIfNeeded();
  await snap("guide");
  await page.getByRole("link", { name: "App imports", exact: true }).click();
  await page.waitForURL(origin + "/plugins/blender");
  result.next = new URL(page.url()).pathname;
}, (r, width) => {
  assert.equal(r.title[1], width === 390 ? 519 : 542);
  assert.equal(r.title[3], width === 390 ? 56 : 72);
  assert(r.title[0] >= 0 && r.title[0] + r.title[2] <= width);
  assert(r.js.includes('fetch("/api/models?kind=audio&q=no+match+%26+no+such+model")'));
  assert(r.cli.includes("models --kind audio --search='no match & no such model' --json"));
  assert(r.http.startsWith("GET /api/models?kind=audio&q=no+match+%26+no+such+model HTTP/1.1"));
  assert.equal(r.none, 0);
  for (const k of ["image", "audio", "video"]) {
    assert(r.kinds[k].count > 0);
    assert.equal(r.kinds[k].actual, r.kinds[k].list);
  }
  assert.equal(r.next, "/plugins/blender");
});
