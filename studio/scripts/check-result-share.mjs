// CHROMIUM_PATH=/path/to/chrome node scripts/check-result-share.mjs --disposable PORT
// A temporary test chart recorded as a local grade. No publication, external sharing, generated media or model calls.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdir } from "node:fs/promises";
import { chromium } from "playwright-core";
import { disposableStudio } from "./disposable-studio.mjs";
import { evidence, widths } from "./studio-route-evidence.mjs";

const out = "coverage/studio-result-share";
const proof = await evidence(out, (facts, width) => {
  assert.deepEqual(facts.errors, []);
  assert.deepEqual(facts.scenes, ["hidden", "lightbox", "included", "rotated", "updated", "revoked", "gone"]);
  assert.ok(facts.private && facts.image && facts.download && facts.visible && facts.newFile && facts.focus && facts.home);
  assert.deepEqual(facts.codes, [404, 404, 404, 404]);
  return facts.scenes.map(s => width + "-" + s);
});
const { origin, local } = await disposableStudio();
const id = s => { assert.match(s, /^[\w-]{4,80}$/); return s; };
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ["--disable-background-networking"] });
try {
  for (const [width, height] of widths) {
    const page = await browser.newPage({ viewport: { width, height }, hasTouch: width === 390, reducedMotion: "reduce", serviceWorkers: "block" });
    page.setDefaultTimeout(10000);
    const tag = randomUUID().slice(0, 8);
    const prompt = "Cobalt " + tag;
    const title = "Light study " + tag;
    const facts = { scenes: [], codes: [], errors: [] };
    const visit = path => page.goto(origin + path, { waitUntil: "domcontentloaded" });
    const gone = page.getByRole("heading", { name: /link isn['’]t available/ });
    const picture = page.locator("button[data-picture]");
    const capture = async name => {
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(180);
      await page.screenshot({ path: out + "/" + width + "-" + name + ".png", animations: "disabled" });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width, name);
      facts.scenes.push(name);
      console.log(width, name);
    };
    page.on("pageerror", err => facts.errors.push(err.name));
    await page.route("**/*", route => {
      const req = route.request(), url = new URL(req.url());
      if (url.origin !== origin) return route.abort();
      if (["HEAD", "GET"].includes(req.method())) return route.continue();
      if (/chat|assist|generations|shares|uploads/.test(url.pathname)) facts.errors.push("Unexpected write");
      return route.fulfill({ status: 403, json: { error: "No writes" } });
    });
    const status = async path => {
      assert.ok(path.startsWith("/s/"));
      const result = await fetch(origin + path, { redirect: "error" });
      await result.arrayBuffer();
      return result.status;
    };
    let asset, result, link;
    try {
      const pixels = await page.evaluate(tag => {
        const canvas = document.createElement("canvas");
        canvas.width = 480;
        canvas.height = 270;
        const ctx = canvas.getContext("2d");
        ["#182439", "#163d81", "#316290", "#91bec4", "#f5e4b3", "#dae0e3"].forEach((color, i) => {
          ctx.fillStyle = color;
          ctx.fillRect(i * 80, 0, 80, 270);
        });
        ctx.fillStyle = "white";
        ctx.font = "16px monospace";
        ctx.fillText("LOCAL QA " + tag, 18, 242);
        return canvas.toDataURL("image/png").split(",")[1];
      }, tag);
      const upload = await fetch(origin + "/api/uploads", { method: "POST", redirect: "error", headers: { origin, "x-file-name": "review-" + tag + ".png", "content-type": "image/png" }, body: Buffer.from(pixels, "base64") });
      assert.equal(upload.status, 201);
      const record = await upload.json();
      asset = id(record.id);
      const grade = await local("/api/generations/local", "POST", {
        feature: "color-grade", modelId: "local-color-grade", op: "grade", inputs: {}, prompt,
        output: { url: record.url, contentType: "image/png", kind: "image" },
      });
      result = id(grade.id);
      const first = await local("/api/shares", "POST", { kind: "result", targetId: result, title, expiresInDays: 1, showPrompts: false });
      link = id(first.share.id);
      assert.ok(first.path.startsWith("/s/"));
      await visit(first.path);
      await page.getByRole("heading", { name: title }).waitFor();
      await picture.locator("img").evaluate(el => el.decode());
      facts.private = !(await page.content()).includes(prompt) && await page.locator('meta[name="robots"]').evaluateAll(nodes => nodes.some(n => n.content.includes("noindex")));
      const firstSrc = await picture.locator("img").getAttribute("src");
      facts.image = firstSrc?.startsWith(first.path + "/f/") && await picture.locator("img").evaluate(el => el.naturalWidth === 480 && el.naturalHeight === 270);
      await capture("hidden");
      await picture.focus();
      await page.keyboard.press("Enter");
      const viewer = page.getByRole("dialog");
      await viewer.waitFor();
      await capture("lightbox");
      await page.keyboard.press("Escape");
      await viewer.waitFor({ state: "hidden" });
      facts.focus = await picture.evaluate(el => el === document.activeElement);
      const href = await page.getByRole("link", { name: /^Download / }).first().getAttribute("href");
      assert.ok(href.startsWith(first.path + "/f/"));
      const file = await fetch(origin + href, { redirect: "error" });
      const png = Buffer.from(await file.arrayBuffer());
      facts.download = file.ok && png.subarray(0, 8).toString("hex") === "89504e470d0a1a0a" && png.readUInt32BE(16) === 480 && file.headers.get("content-disposition")?.includes("attachment");
      await local("/api/shares/" + link, "PATCH", { showPrompts: true });
      await page.reload({ waitUntil: "domcontentloaded" });
      await page.getByText(prompt, { exact: true }).first().waitFor();
      facts.visible = await page.locator("blockquote").textContent() === prompt;
      await capture("included");
      const rotated = await local("/api/shares/" + link, "PATCH", { title: "Revised " + title, showPrompts: false, newLink: true });
      link = id(rotated.share.id);
      assert.ok(rotated.path?.startsWith("/s/") && rotated.path !== first.path);
      facts.codes.push((await visit(first.path)).status(), await status(firstSrc));
      await gone.waitFor();
      await capture("rotated");
      await visit(rotated.path);
      await page.getByRole("heading", { name: "Revised " + title }).waitFor();
      await picture.locator("img").evaluate(el => el.decode());
      const nextSrc = await picture.locator("img").getAttribute("src");
      facts.newFile = nextSrc.startsWith(rotated.path + "/f/") && !(await page.content()).includes(prompt);
      await capture("updated");
      await local("/api/shares/" + link, "DELETE");
      link = null;
      facts.codes.push((await visit(rotated.path)).status(), await status(nextSrc));
      await gone.waitFor();
      await capture("revoked");
      await visit("/s/gone");
      await gone.waitFor();
      facts.home = !!await page.locator('a[href="/"]').count();
      await capture("gone");
      await proof.record(width, facts);
    } catch (error) {
      console.error(facts);
      await page.screenshot({ path: ".git/share-result-debug.png" }).catch(() => {});
      throw error;
    } finally {
      await page.close();
      if (link) await local("/api/shares/" + link, "DELETE");
      if (result) await local("/api/generations/" + result + "?forever=1", "DELETE");
      if (asset) {
        const response = await fetch(origin + "/api/assets/" + asset, { method: "DELETE", headers: { origin }, redirect: "error" });
        assert.ok([204, 404].includes(response.status));
      }
    }
  }
} finally { await browser.close(); }
await proof.save();
