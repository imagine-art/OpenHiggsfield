// node scripts/check-cinema-blocking.mjs --run PORT (disposable loopback demo)
// node scripts/check-cinema-blocking.mjs            (verify last run offline)
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { chromium } from "playwright-core";
import sharp from "sharp";

const folder = "coverage/cinema-blocking/";
const report = folder + "evidence.json";
const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");
const widths = [[1440, 900], [390, 844]];
const sources = () => Object.fromEntries([
  "src/components/cinema/blockout-builder.tsx", "src/components/cinema/blockout-panel.tsx",
  "src/components/cinema/blockout-draft.ts", "src/components/cinema/blockout-engine.ts",
  "src/lib/blockout.ts", "src/components/cinema/workspace.tsx",
].map((file) => [file, digest(readFileSync(file))]));
const words = "A traveler passes the door";

async function verify(result) {
  assert.deepEqual(result.sources, sources(), "The builder changed. Re-run in the local demo.");
  for (const [width] of widths) {
    const run = result[width];
    assert.deepEqual(run.errors, []);
    assert.equal(run.prompt, words);
    assert.equal(run.changedPrompt, words + " in fog");
    assert.equal(run.position, 0.75);
    assert.equal(run.camera, 0.5);
    assert.equal(run.cameraKeys, 4);
    assert(run.played > 0.2 && run.kept);
    assert.equal(digest(readFileSync(folder + width + "-builder.png")), run.screen);
    const frames = [];
    for (const label of ["start", "move"]) {
      const bytes = readFileSync(folder + width + "-" + label + ".png");
      assert.equal(digest(bytes), run[label]);
      const pixels = await sharp(bytes).resize(96, 64, { fit: "fill" }).greyscale().raw().toBuffer();
      assert(Math.max(...pixels) - Math.min(...pixels) > 20, "Preview canvas looks blank");
      frames.push(pixels);
    }
    const changes = frames[0].reduce((n, x, i) => n + Number(Math.abs(x - frames[1][i]) > 10), 0);
    assert(changes > frames[0].length * 0.025, "The camera move did not change the preview");
  }
}

async function review(browser, origin, width, height) {
  const result = { errors: [] };
  const context = await browser.newContext({
    viewport: { width, height }, isMobile: width === 390, hasTouch: width === 390, serviceWorkers: "block", reducedMotion: "reduce",
  });
  context.setDefaultTimeout(45000);
  await context.route("**/*", (route) => {
    const req = route.request(), url = new URL(req.url());
    if (["blob:", "data:"].includes(url.protocol)) return route.continue();
    if (url.origin !== origin) return route.abort();
    if (["GET", "HEAD"].includes(req.method())) return route.continue();
    if (/generate|jobs|upload|director|run/.test(url.pathname)) result.errors.push(url.pathname);
    return route.abort();
  });
  const page = await context.newPage();
  page.on("pageerror", (e) => result.errors.push(e.message));
  const builder = page.getByRole("dialog", { name: "Blockout builder" });
  const panel = page.getByRole("dialog", { name: "Blockout to film" });
  const button = (name) => builder.getByRole("button", { name, exact: true });
  const tab = (name) => builder.getByRole("tab", { name, exact: true });
  const prompt = page.getByRole("textbox", { name: "Prompt" });
  const playhead = builder.getByRole("slider", { name: "Playhead" });
  const keys = builder.getByRole("list", { name: "Camera keys" }).getByRole("listitem");
  async function field(label, value) {
    const box = builder.getByRole("group", { name: label, exact: true }).getByLabel("x", { exact: true });
    await box.fill(value);
    await box.press("Tab");
  }
  async function open() {
    await panel.getByRole("button", { name: /Build it here/ }).click();
    await builder.waitFor({ timeout: 30000 });
    await page.waitForTimeout(700);
  }
  async function frame(label) {
    await page.waitForTimeout(400);
    const canvas = builder.locator("canvas").first();
    const rect = await canvas.boundingBox();
    assert(rect && rect.width > 120 && rect.height > 100);
    const clip = { x: rect.x + rect.width * 0.2, y: rect.y + rect.height * 0.2, width: rect.width * 0.6, height: rect.height * 0.6 };
    const bytes = await page.screenshot({ path: folder + width + "-" + label + ".png", clip });
    result[label] = digest(bytes);
  }
  try {
    const response = await context.request.post(origin + "/api/cinema/projects", {
      data: { name: "Camera rehearsal " + width }, maxRedirects: 0,
    });
    assert(response.ok());
    const project = await response.json();
    const url = origin + "/cinema/" + encodeURIComponent(project.id);
    const read = () => page.evaluate((id) => JSON.parse(localStorage.getItem("fuobe.cinema.draft." + id)), project.id);
    await page.goto(url);
    await prompt.fill(words);
    await page.waitForTimeout(500);
    await page.goto(url + "?blockout=1");
    await open();
    await tab("Build").click();
    await button("Box").click();
    await tab("Piece").click();
    await builder.getByRole("textbox", { name: "Name", exact: true }).fill("Lantern");
    await field("Position (m)", "0.75");
    await tab("Camera").click();
    assert.equal(await keys.count(), 3);
    await playhead.focus();
    await page.keyboard.press("Home");
    for (let i = 0; i < 30; i++) await page.keyboard.press("ArrowRight");
    await field("Camera (m)", "0.5");
    assert.equal(await keys.count(), 4);
    await button("Undo").click();
    assert.equal(await keys.count(), 3);
    await button("Redo").click();
    assert.equal(await keys.count(), 4);
    await builder.getByRole("radio", { name: "Shot", exact: true }).click();
    await frame("move");
    await playhead.focus();
    await page.keyboard.press("Home");
    await frame("start");
    await button("Play").click();
    await page.waitForFunction(() => Number(document.querySelector('[aria-label="Playhead"]')?.getAttribute("aria-valuenow")) > 0.2);
    await button("Pause").click();
    result.played = Number(await playhead.getAttribute("aria-valuenow"));
    result.screen = digest(await page.screenshot({ path: folder + width + "-builder.png" }));
    assert(await page.evaluate(() => document.body.scrollWidth <= innerWidth));
    await page.reload();
    await open();
    await tab("Camera").click();
    result.cameraKeys = await keys.count();
    const { prompt: saved, blockout } = await read();
    result.prompt = saved;
    result.position = blockout.scene.prims.find((p) => p.name === "Lantern")?.position[0];
    result.camera = blockout.scene.camera.find((k) => k.t > 1 && k.t < 1.5)?.position[0];
    await button("Close the builder").click();
    await panel.waitFor();
    await page.keyboard.press("Escape");
    await prompt.fill(words + " in fog");
    await page.waitForTimeout(550);
    await page.reload();
    await panel.waitFor();
    const last = await read();
    result.changedPrompt = last.prompt;
    result.kept = JSON.stringify(last.blockout.scene) === JSON.stringify(blockout.scene);
    return result;
  } catch (e) {
    console.error(result, (await page.locator("body").ariaSnapshot()).slice(-1100));
    throw e;
  } finally { await context.close(); }
}

if (process.argv[2] === "--run") {
  const port = process.argv[3];
  assert.match(port ?? "", /^\d{1,5}$/);
  const origin = "http://127.0.0.1:" + port;
  assert.equal((await (await fetch(origin + "/api/status", { redirect: "error" })).json()).demoMode, "on");
  mkdirSync(folder, { recursive: true });
  const result = { sources: sources() };
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
  try {
    for (const [width, height] of widths) result[width] = await review(browser, origin, width, height);
    await verify(result);
    writeFileSync(report, JSON.stringify(result, null, 2));
  } finally { await browser.close(); }
} else {
  assert.equal(process.argv.length, 2);
  await verify(JSON.parse(readFileSync(report)));
}
console.log("Cinema camera path, independent positions, saved prompt and moving preview passed at 390 and 1440.");
