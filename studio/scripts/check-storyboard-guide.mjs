// node scripts/check-storyboard-guide.mjs --run PORT or no flags for offline verification.
// Geometry measured in a signed-out first-party HTML/CSS view of the public guide.
// All text, illustration and controls in this app are original.
import assert from "node:assert/strict";
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { chromium } from "playwright-core";

const out = "coverage/storyboard-guide/";
const digest = (data) => createHash("sha256").update(data).digest("hex");
const report = out + "evidence.json";
const source = Object.fromEntries(["page.tsx", "storyboard.module.css"].map((name) =>
  [name, digest(readFileSync("src/app/(launch)/storyboard-generator/" + name))]));
const sizes = [[390, 844], [1440, 900]];
const reference = {
  390: [[0, 0, 390, 52], [16, 84, 358, 108], [89, 300, 212, 48]],
  1440: [[0, 0, 1440, 52], [293, 212, 854, 144], [607, 432, 226, 60]],
};
function verify(proof) {
  assert.deepEqual(proof.source, source);
  for (const [width, height] of sizes) {
    const r = proof[width];
    assert.deepEqual(r.errors, []);
    assert.deepEqual(r.geometry, reference[width]);
    assert.equal(r.tools, 9);
    assert.equal(r.opened, "/storyboard");
    assert.equal(r.details, 5);
    assert.equal(r.overflow, 0);
    const shot = readFileSync(out + width + ".png");
    assert.equal(shot.readUInt32BE(16), width);
    assert.equal(shot.readUInt32BE(20), height);
    assert.equal(digest(shot), r.screenshot);
  }
}

if (process.argv[2] === "--run") {
  assert.match(process.argv[3] ?? "", /^\d{1,5}$/);
  const origin = "http://127.0.0.1:" + process.argv[3];
  const proof = { source };
  mkdirSync(out, { recursive: true });
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  try {
    for (const [width, height] of sizes) {
      const ctx = await browser.newContext({ viewport: { width, height }, isMobile: width === 390, hasTouch: width === 390, serviceWorkers: "block" });
      await ctx.route("**/*", (route) => {
        const req = route.request(), target = new URL(req.url());
        if (target.origin === origin && (["GET", "HEAD"].includes(req.method()) ||
          (target.pathname === "/api/storyboards/estimate" && req.method() === "POST"))) return route.continue();
        return route.abort();
      });
      const page = await ctx.newPage(), errors = [];
      page.on("pageerror", (e) => errors.push(e.message));
      const res = await page.goto(origin + "/storyboard-generator", { timeout: 90000 });
      assert.equal(res.status(), 200);
      const start = page.getByRole("link", { name: "Plan a storyboard" }).first();
      await start.waitFor();
      const r = proof[width] = await page.evaluate(async () => {
        await document.fonts.ready;
        const rect = (el) => {
          const b = el.getBoundingClientRect();
          return [b.x, b.y, b.width, b.height].map(Math.round);
        };
        return {
          geometry: ["header", "main h1", "main a"].map((s) => rect(document.querySelector(s))),
          tools: new Set([...document.querySelectorAll("main article a")].map((a) => a.href)).size,
          details: document.querySelectorAll("main details").length,
          overflow: document.documentElement.scrollWidth - innerWidth,
        };
      });
      console.log(width, r.geometry);
      r.screenshot = digest(await page.screenshot({ path: out + width + ".png" }));
      await page.locator("main summary").first().click();
      await page.locator("main details[open] p").waitFor();
      await start.click();
      await page.getByLabel("Your story").waitFor({ timeout: 90000 });
      r.opened = new URL(page.url()).pathname;
      r.errors = errors;
      await ctx.close();
    }
    verify(proof);
    writeFileSync(report, JSON.stringify(proof, null, 2));
  } finally { await browser.close(); }
} else {
  assert.equal(process.argv.length, 2);
  verify(JSON.parse(readFileSync(report)));
}
console.log("Guide header, title, CTA, examples, disclosure and composer transition passed at 390 and 1440.");
