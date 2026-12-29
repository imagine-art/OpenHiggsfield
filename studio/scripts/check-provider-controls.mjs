// A disposable demo server on loopback only. The browser intercepts every write.
// Usage: CHROMIUM_PATH=/path/to/chrome node scripts/check-provider-controls.mjs [port]
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { chromium } from "playwright-core";

const port = process.argv[2] ?? "3000";
assert.match(port, /^\d+$/);
const origin = "http://127.0.0.1:" + port;
const status = await (await fetch(origin + "/api/status", { redirect: "error" })).json();
assert.equal(status.demoMode, "on", "Use the demo server with empty local data");
const profiles = [
  { provider: "fal", label: "fal.ai", usd: 0.07 },
  { provider: "replicate", label: "Replicate", usd: 0.09 },
  { provider: "imagineart", label: "ImagineArt", usd: 0.05 },
];
const out = "coverage/provider-controls";
const header = "x-fuobe-paid-review";
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
try {
  for (const [width, height] of [[390, 844], [1440, 900]]) {
    const page = await browser.newPage({ viewport: { width, height }, serviceWorkers: "block" });
    page.setDefaultTimeout(15000);
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    const sent = [];
    const receipts = new Map();
    const providerStatus = structuredClone(status);
    Object.assign(providerStatus, { demoMode: "off", engineMode: "cloud", cloudProvider: "auto" });
    for (const { provider } of profiles) providerStatus.providers[provider].configured = true;
    const toolPath = "/api/canvases/test/run";
    let toolReview;
    await page.route("**/*", async route => {
      const req = route.request();
      const url = new URL(req.url());
      if (url.origin !== origin) return route.abort();
      if (url.pathname === "/api/status") return route.fulfill({ json: providerStatus });
      if (req.method() === "GET" || req.method() === "HEAD") return route.continue();
      const approval = req.headers()[header];
      if (url.pathname === "/api/generations" && req.method() === "POST") {
        const { prefer, modelId, prompt } = req.postDataJSON();
        const profile = profiles.find(p => p.provider === prefer);
        if (!profile || !prompt) errors.push("Unpinned model or missing prompt");
        if (url.searchParams.get("preview") === "1") {
          if (approval !== "quote") errors.push("Missing quote request");
          const id = randomUUID();
          receipts.set(prefer, id);
          const usd = profile?.usd ?? null;
          return route.fulfill({ json: {
            modelId, modelName: "Test model", route: { provider: prefer }, providerId: prefer, outputs: 1, costUsd: usd,
            review: { id, lines: [{ provider: prefer, model: "Test model", jobs: 1, usd }] },
          } });
        }
        if (receipts.get(prefer) !== approval) errors.push("Wrong provider receipt");
        sent.push(prefer);
        return route.fulfill({ status: 409, json: { error: "This test stops before submitting." } });
      }
      if (url.pathname === toolPath) {
        if (!approval) {
          const review = { id: randomUUID(), lines: [
            { provider: "fal", jobs: 2, usd: 0.08, model: "Image model" },
            { provider: "imagineart", jobs: 1, usd: null, model: "Video model" },
          ] };
          toolReview = { id: review.id, body: req.postData() };
          return route.fulfill({ status: 409, headers: { [header]: "required" }, json: { review } });
        }
        if (approval !== toolReview?.id || req.postData() !== toolReview?.body) errors.push("Changed specialist request");
        sent.push("tool");
        return route.fulfill({ status: 201, json: { ok: true } });
      }
      return route.fulfill({ status: 403, json: { error: "Writes disabled in the demo." } });
    });
    try {
      const review = page.getByRole("dialog", { name: "Review paid run" });
      const button = name => review.getByRole("button", { name, exact: true });
      const capture = async id => {
        await page.evaluate(() => document.fonts.ready);
        await page.waitForTimeout(200);
        assert.equal(await review.evaluate(el => el.scrollWidth - el.clientWidth), 0);
        const box = await review.boundingBox();
        assert.ok(box.x >= 0 && box.y >= 0 && box.x + box.width <= width && box.y + box.height <= height);
        await page.screenshot({ path: out + "/" + width + "-" + id + ".png" });
      };
      await page.goto(origin + "/image?model=nano-banana-pro");
      await page.getByRole("textbox", { name: "Prompt" }).fill("A paper kite");
      const run = page.getByRole("button", { name: /^Generate/ }).first();
      await run.click();
      for (const { usd } of profiles) await review.getByText(new RegExp(String(usd))).waitFor();
      await capture("composer");
      await button("Cancel").click();
      await review.waitFor({ state: "hidden" });
      assert.deepEqual(sent, []);
      const expected = [];
      for (const { provider, label } of profiles) {
        await run.click();
        const response = page.waitForResponse(r => new URL(r.url()).pathname === "/api/generations" && r.status() === 409);
        await button("Run on " + label).click();
        await response;
        await review.waitFor({ state: "hidden" });
        expected.push(provider);
        assert.deepEqual(sent, expected);
      }
      // The real global review dialog, triggered by an intercepted tool's 409 response.
      const tool = () => page.evaluate(async url => (await fetch(url, { method: "POST", body: JSON.stringify({ targets: ["still", "video"] }) })).status, toolPath);
      const cancel = tool();
      await review.getByText("Price unknown", { exact: true }).waitFor();
      await capture("tool");
      await button("Cancel").click();
      assert.equal(await cancel, 409);
      assert.deepEqual(sent, expected);
      const approved = tool();
      await button("Run on 2 providers").click();
      assert.equal(await approved, 201);
      assert.deepEqual(sent, [...expected, "tool"]);
      assert.deepEqual(errors, []);
      console.log(width + "px: all three providers and a multi-provider run reviewed. Both cancellations sent nothing.");
    } finally {
      await page.close();
    }
  }
} finally {
  await browser.close();
}
