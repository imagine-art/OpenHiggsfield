import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { chromium } from "playwright-core";

export { assert };
const digest = (data) => createHash("sha256").update(data).digest("hex");
const sizes = [[1440, 900], [390, 844]];

export async function runRecovery(tool, files, states, exercise, check) {
  const out = "coverage/" + tool + "-recovery/";
  const report = out + "evidence.json";
  const path = tool === "editor" ? "/api/edits" : "/api/layers";
  const record = (width, state) => out + width + "-" + state + ".png";
  const sources = Object.fromEntries(files.map((file) => [file,
    digest(readFileSync("src/components/" + tool + "/" + file))]));
  function verify(proof) {
    assert.deepEqual(proof.sources, sources);
    for (const [width, height] of sizes) {
      const result = proof[width];
      assert.deepEqual(result.errors, []);
      for (const state of states) {
        const bytes = readFileSync(record(width, state));
        assert.equal(bytes.readUInt32BE(16), width);
        assert.equal(bytes.readUInt32BE(20), height);
        assert.equal(digest(bytes), result.screens[state]);
      }
      check(result);
    }
    console.log(tool, "recovery and persistence passed at 390 and 1440.");
  }
  if (process.argv.length === 2) return verify(JSON.parse(readFileSync(report)));
  const [, , mode, port] = process.argv;
  assert(["--source", "--run"].includes(mode));
  assert.match(port || "", /^\d{1,5}$/);
  const origin = "http://127.0.0.1:" + port;
  const status = await (await fetch(origin + "/api/status", { redirect: "error" })).json();
  if (mode === "--source") {
    assert.equal(status.demoMode, "off");
    const art = await fetch(origin + "/previews/templates/starters/cinema.desert-couture.jpg", { redirect: "error" });
    assert.equal(art.status, 200);
    assert.match(art.headers.get("content-type"), /^image\/svg\+xml/);
  } else assert.equal(status.demoMode, "on");
  mkdirSync(out, { recursive: true });
  const proof = { sources };
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  try {
    for (const [width, height] of sizes) {
      const result = proof[width] = { errors: [], screens: {} };
      const context = await browser.newContext({ viewport: { width, height }, isMobile: width === 390,
        hasTouch: width === 390, serviceWorkers: "block", reducedMotion: "reduce" });
      context.setDefaultTimeout(22000);
      context.setDefaultNavigationTimeout(90000);
      await context.route("**/*", (route) => {
        const request = route.request(), url = new URL(request.url()), method = request.method();
        if (["data:", "blob:"].includes(url.protocol)) return route.continue();
        if (url.origin !== origin) return route.abort();
        if (["GET", "HEAD"].includes(method)) return route.continue();
        if (method === "POST" && ["/api/uploads", path].includes(url.pathname)) return route.continue();
        if (method === "PATCH" && /^\/api\/(edits|layers)\/[\w-]+$/.test(url.pathname)) return route.continue();
        if (url.pathname.startsWith("/api/")) result.errors.push(method + " " + url.pathname);
        return route.abort();
      });
      const page = await context.newPage();
      page.on("pageerror", (error) => result.errors.push(error.message));
      const button = (name) => page.getByRole("button", { name, exact: true }).first();
      const store = async (url, data) => {
        assert(/^\/api\/(edits|layers)\/[\w-]+$/.test(url));
        const res = await context.request.fetch(origin + url, {
          method: data ? "PATCH" : "GET", data, headers: { origin }, maxRedirects: 0,
        });
        assert(res.ok(), url + " " + res.status());
        return res.json();
      };
      const snap = async (label) => {
        await page.evaluate(async () => {
          await document.fonts.ready;
          await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
        });
        assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), label + " overflow");
        result.screens[label] = digest(await page.screenshot({ path: record(width, label), animations: "disabled" }));
      };
      const png = await page.evaluate(() => {
        const canvas = Object.assign(document.createElement("canvas"), { width: 640, height: 360 });
        const g = canvas.getContext("2d");
        g.fillStyle = "#24475d";
        g.fillRect(0, 0, 640, 360);
        g.fillStyle = "#fdc459";
        g.beginPath();
        g.arc(425, 225, 90, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = "#3b938e";
        g.fillRect(0, 224, 640, 136);
        return canvas.toDataURL().split(",")[1];
      });
      const card = { name: "River " + Date.now().toString(36) + ".png", mimeType: "image/png", buffer: Buffer.from(png, "base64") };
      await exercise({ page, button, card, store, result, snap, origin, width });
      check(result);
      await context.close();
    }
    verify(proof);
    writeFileSync(report, JSON.stringify(proof, null, 2));
  } finally { await browser.close(); }
}
