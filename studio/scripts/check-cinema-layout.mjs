// node scripts/check-cinema-layout.mjs --run PORT (disposable loopback demo)
// node scripts/check-cinema-layout.mjs --source PORT (disposable media-free source edition)
// node scripts/check-cinema-layout.mjs            (validate recorded geometry and images)
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { chromium } from "playwright-core";

const folder = "coverage/cinema-layout/";
const widths = [[1440, 900], [390, 844]];
const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");
const sources = () => Object.fromEntries(["cinema/projects-view.tsx", "cinema/project-opener.tsx", "cinema/workspace.tsx", "empty-state.tsx"]
  .map((file) => [file, digest(readFileSync("src/components/" + file))]));
// Public CSS layout measurements, not the site's content. See docs/full-studio/cinema.md.
const geometry = {
  1440: { rail: 240, front: [699, 118, 277, 156], left: [560, 140, 200, 112], right: [915, 140, 200, 112], heading: [319, 36] },
  390: { rail: 57, front: [161, 105, 124, 70], left: [98, 114, 90, 50], right: [258, 114, 90, 50], heading: [217, 27] },
};
const report = folder + "evidence.json";

function verify(result) {
  assert.deepEqual(result.sources, sources(), "Cinema files changed. Repeat the demo test.");
  for (const [width] of widths) {
    const run = result[width];
    assert.deepEqual(run.errors, []);
    for (const name of ["home", "template", "reopened", "missing", "retry"]) {
      const bytes = readFileSync(folder + width + "-" + name + ".png");
      assert.equal(digest(bytes), run[name]);
      assert.equal(bytes.readUInt32BE(16), width);
    }
    assert.equal(run.layout.rail, geometry[width].rail);
    for (const key of ["front", "left", "right", "heading"]) {
      const expected = geometry[width][key], actual = run.layout[key];
      assert.equal(actual.length, expected.length);
      assert(actual.every((measure, i) => measure === expected[i]), width + " " + key + " " + actual + " vs " + expected);
    }
    assert(run.restored && run.recovered && run.advanced);
  }
}

async function review(browser, origin, width, height) {
  let empty = true, failed = false;
  const context = await browser.newContext({
    viewport: { width, height }, isMobile: width === 390, hasTouch: width === 390, serviceWorkers: "block", reducedMotion: "reduce",
  });
  context.setDefaultTimeout(45000);
  const result = { errors: [] };
  await context.route("**/*", (route) => {
    const req = route.request(), url = new URL(req.url());
    if (["blob:", "data:"].includes(url.protocol)) return route.continue();
    if (url.origin !== origin) return route.abort();
    if (["GET", "HEAD"].includes(req.method())) {
      // Reproduce an empty list and a temporary read failure without deleting real demo projects.
      if (url.pathname === "/api/cinema/projects") {
        if (failed) return route.fulfill({ status: 503, json: { error: "Test interruption" } });
        if (empty) return route.fulfill({ json: { items: [] } });
      }
      return route.continue();
    }
    if (req.method() === "POST" && /^\/api\/starters\/cinema\.[\w-]+$/.test(url.pathname)) return route.continue();
    if (req.method() === "PATCH" && /^\/api\/cinema\/projects\/[\w-]+$/.test(url.pathname)) return route.continue();
    if (/generate|jobs|director|run/.test(url.pathname)) result.errors.push(url.pathname);
    return route.abort();
  });
  const page = await context.newPage();
  page.on("pageerror", (e) => result.errors.push(e.message));
  const button = (name) => page.getByRole("button", { name, exact: true });
  async function snap(label) {
    await page.waitForTimeout(200);
    assert(await page.evaluate(() => document.body.scrollWidth <= innerWidth), label + " sideways scroll");
    if (process.argv[2] === "--source") {
      const broken = await page.evaluate(async () => {
        const candidates = [...document.querySelectorAll("main img")].filter((img) => {
          const box = img.getBoundingClientRect();
          return box.width && box.height && box.top < innerHeight && box.bottom > 0;
        });
        await Promise.allSettled(candidates.map((img) => img.decode()));
        return candidates.filter((img) => !img.naturalWidth).map((img) => img.getAttribute("src"));
      });
      assert.deepEqual(broken, [], "Visible artwork did not load on " + label + " at " + width);
    }
    result[label] = digest(await page.screenshot({ path: folder + width + "-" + label + ".png" }));
  }
  const size = async (locator) => {
    const rect = await locator.boundingBox();
    assert(rect, "Control not visible");
    return [rect.x, rect.y, rect.width, rect.height].map(Math.round);
  };
  const title = page.getByRole("heading", { name: "Cinema", exact: true });
  const posters = page.getByRole("region", { name: "Start a film" });
  const center = posters.getByRole("link", { name: /^Preview/ }).first();
  const rail = page.getByRole("complementary", { name: "Cinema projects" });
  try {
    await page.goto(origin + "/cinema");
    await button("Next film").waitFor();
    await posters.waitFor();
    await snap("home");
    const heading = await size(title);
    result.layout = { rail: (await size(rail))[2], heading: [heading[1], heading[3]], front: await size(center),
      left: await size(button("Previous film")), right: await size(button("Next film")) };
    if (width > 700) {
      await button("Collapse project rail").click();
      assert.equal((await size(rail))[2], 64);
      await button("Expand project rail").click();
    }
    const initial = await center.getAttribute("href");
    await button("Next film").click();
    result.advanced = initial !== await center.getAttribute("href");
    await button("Previous film").click();
    assert.equal(initial, await center.getAttribute("href"));
    empty = false;
    await center.click();
    await page.waitForURL(origin + initial, { timeout: 120000 });
    await button("Use template").waitFor();
    await snap("template");
    await button("Use template").click();
    await page.waitForURL(/\/cinema\/[\w-]+$/, { timeout: 120000 });
    const project = page.url();
    const prompt = page.getByRole("textbox", { name: "Prompt" });
    await prompt.waitFor();
    assert((await prompt.inputValue()).trim().length > 0);
    const newText = "Two lanterns in the evening mist " + width;
    await prompt.fill(newText);
    await page.waitForTimeout(550);
    await page.reload();
    await prompt.waitFor();
    result.restored = newText === await prompt.inputValue();
    await snap("reopened");
    const missing = await page.goto(origin + "/cinema/absent-" + Date.now());
    assert.equal(missing.status(), 404);
    await page.getByRole("heading", { name: /isn.t here/i }).waitFor();
    await page.locator('main a[href="/cinema"]').first().waitFor();
    await snap("missing");
    failed = true;
    await page.goto(origin + "/cinema");
    await button("Try again").waitFor();
    await snap("retry");
    failed = false;
    await button("Try again").click();
    await rail.locator('a[href="' + new URL(project).pathname + '"]').waitFor();
    result.recovered = !await button("Try again").isVisible();
    return result;
  } catch (err) {
    console.error(result, (await page.locator("body").ariaSnapshot()).slice(0, 900));
    throw err;
  } finally { await context.close(); }
}

if (["--run", "--source"].includes(process.argv[2])) {
  const port = process.argv[3];
  assert.match(port ?? "", /^\d{1,5}$/);
  const origin = "http://127.0.0.1:" + port;
  const status = await (await fetch(origin + "/api/status", { redirect: "error" })).json();
  if (process.argv[2] === "--source") {
    assert.equal(status.demoMode, "off");
    const art = await fetch(origin + "/previews/templates/starters/cinema.desert-couture.jpg", { redirect: "error" });
    assert.equal(art.status, 200);
    assert.match(art.headers.get("content-type"), /^image\/svg\+xml/);
  } else assert.equal(status.demoMode, "on");
  mkdirSync(folder, { recursive: true });
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  const result = { sources: sources() };
  try {
    for (const [width, height] of widths) result[width] = await review(browser, origin, width, height);
    verify(result);
    writeFileSync(report, JSON.stringify(result, null, 2));
  } finally { await browser.close(); }
} else {
  assert.equal(process.argv.length, 2);
  verify(JSON.parse(readFileSync(report)));
}
console.log("Cinema project chooser, template, reopen and recovery passed at 390 and 1440.");
