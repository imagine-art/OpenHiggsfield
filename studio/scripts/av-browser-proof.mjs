// Shared read/upload-only checks. Never forward a generation, model request or provider handoff.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { chromium } from "playwright-core";

export const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");
const sizes = [[390, 844], [1440, 900]];

export async function verifyAV(name, files, screens, exercise, verify) {
  const folder = "coverage/" + name + "/";
  const report = folder + "evidence.json";
  const sources = Object.fromEntries(files.map((file) => [file, digest(readFileSync(file))]));
  function validate(proof) {
    assert.deepEqual(proof.sources, sources);
    for (const [width, height] of sizes) {
      const result = proof[width];
      assert.deepEqual(result.errors, []);
      for (const state of screens) {
        const shot = readFileSync(folder + width + "-" + state + ".png");
        assert.equal(shot.readUInt32BE(16), width);
        assert.equal(shot.readUInt32BE(20), height);
        assert.equal(digest(shot), result.screens[state]);
      }
      verify(result, width);
    }
    console.log(name, "passed at 390 and 1440. No generation endpoints were used.");
  }
  if (process.argv.length === 2) return validate(JSON.parse(readFileSync(report)));
  const [, , mode, port] = process.argv;
  assert(["--source", "--run"].includes(mode));
  assert.match(port ?? "", /^\d{1,5}$/);
  const origin = "http://127.0.0.1:" + port;
  const status = await (await fetch(origin + "/api/status", { redirect: "error" })).json();
  assert.equal(status.demoMode, mode === "--source" ? "off" : "on");
  if (name === "explainer-review") {
    assert.equal(mode, "--run");
    assert(status.providers?.mock?.configured);
    // "local" is the browser-only colour tool. It has no submission path.
    assert(Object.entries(status.providers).every(([id, p]) => ["mock", "local"].includes(id) || !p.configured));
    assert.equal(status.llm?.local, null);
    assert.equal(status.llm?.claude, false);
    assert(!status.llm?.free?.live && !status.llm?.detected?.some((s) => s.up));
  }
  if (mode === "--source") {
    const art = await fetch(origin + "/previews/templates/starters/cinema.desert-couture.jpg", { redirect: "error" });
    assert.match(art.headers.get("content-type"), /^image\/svg\+xml/);
  }
  const proof = { sources };
  mkdirSync(folder, { recursive: true });
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  try {
    for (const [width, height] of sizes) {
      const result = proof[width] = { errors: [], screens: {} };
      const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: width === 390,
        isMobile: width === 390, serviceWorkers: "block", reducedMotion: "reduce" });
      ctx.setDefaultTimeout(15000);
      ctx.setDefaultNavigationTimeout(45000);
      await ctx.route("**/*", (route) => {
        const request = route.request(), url = new URL(request.url());
        if (["data:", "blob:"].includes(url.protocol)) return route.continue();
        if (url.origin !== origin) return route.abort();
        if (["GET", "HEAD"].includes(request.method())) return route.continue();
        if (name === "explainer-review") {
          if (request.method() === "POST" && url.pathname === "/api/faceless/estimate") return route.continue();
          if (request.method() === "POST" && url.pathname === "/api/explainer") {
            const input = request.postDataJSON();
            if (input.review === true && input.sources?.length === 0) return route.continue();
          }
          if (request.method() === "PATCH" && /^\/api\/faceless\/episodes\/[\w-]+$/.test(url.pathname)) return route.continue();
          result.errors.push(url.pathname);
          return route.abort();
        }
        if (["virality", "studio-api-entry", "plugin-entry"].includes(name)) {
          result.errors.push(url.pathname);
          return route.abort();
        }
        if ((name === "explainer" || name === "short-form") && request.method() === "POST" && url.pathname === "/api/faceless/estimate") return route.continue();
        if (request.method() === "POST" && ["/api/uploads", "/api/media/probe", "/api/edits", "/api/shorts/estimate", "/api/mixed-media/estimate"].includes(url.pathname)) return route.continue();
        if (name === "katana" && request.method() === "POST" && url.pathname === "/api/katana" && url.search === "?preview=1") return route.continue();
        if (name === "cel-video" && request.method() === "POST" && url.pathname === "/api/shorts/presets") return route.continue();
        if (name === "genjutsu" && request.method() === "POST" && url.pathname === "/api/genjutsu/estimate") return route.continue();
        if (request.method() === "PATCH" && /^\/api\/edits\/[\w-]+$/.test(url.pathname)) return route.continue();
        if (url.pathname.startsWith("/api/")) result.errors.push(url.pathname);
        return route.abort();
      });
      const page = await ctx.newPage();
      page.on("pageerror", (e) => result.errors.push(e.message));
      const button = (name) => page.getByRole("button", { name, exact: typeof name === "string" }).first();
      const snap = async (state) => {
        await page.evaluate(async () => {
          await document.fonts.ready;
          await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        });
        assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "Overflow " + state);
        result.screens[state] = digest(await page.screenshot({ path: folder + width + "-" + state + ".png", animations: "disabled" }));
      };
      const upload = async (locator, file) => {
        const [response] = await Promise.all([
          page.waitForResponse((r) => r.url() === origin + "/api/uploads" && r.ok()), locator.setInputFiles(file),
        ]);
        const url = (await response.json()).url;
        assert.match(url, /^\/api\/files\//);
        const stored = await ctx.request.get(origin + url, { maxRedirects: 0 });
        assert.equal(digest(await stored.body()), digest(file.buffer));
        return url;
      };
      try {
        await exercise({ origin, ctx, page, result, width, button, snap, upload, engineMode: status.engineMode });
        verify(result, width);
      } catch (err) {
        const route = new URL(page.url());
        if (route.origin === origin && !route.pathname.startsWith("/api/")) {
          console.error(result.errors, (await page.locator("body").ariaSnapshot()).slice(-1900));
        }
        throw err;
      } finally { await ctx.close(); }
    }
    validate(proof);
    writeFileSync(report, JSON.stringify(proof, null, 2));
  } finally { await browser.close(); }
}
