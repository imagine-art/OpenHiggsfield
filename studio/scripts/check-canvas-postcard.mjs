// Use a disposable local owner installation. By default only demo mode is allowed.
// To run one real Z-Image Turbo job, use a locally connected ComfyUI and pass --real.
// CHROMIUM_PATH=/path/to/chrome node scripts/check-canvas-postcard.mjs [port] [--real]
import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "playwright-core";

const [, , port = "3000", mode, ...extra] = process.argv;
assert.ok(/^\d+$/.test(port) && (!mode || mode === "--real") && !extra.length, "Expected a loopback port and optionally --real.");
const real = mode === "--real";
const origin = "http://127.0.0.1:" + port;
const evidence = process.env.CANVAS_EVIDENCE;
if (evidence) await mkdir(evidence, { recursive: true });

async function get(path) {
  const res = await fetch(origin + path, { redirect: "error" });
  assert.ok(res.ok, path + " returned " + res.status);
  return res.json();
}

const model = "oss-z-image-turbo";
const status = await get("/api/status");
assert.equal(status.demoMode, real ? "off" : "on", "Check demo mode. Model runs require an explicit --real.");
assert.ok(["open", "both"].includes(status.engineMode), "Enable Open source models.");
assert.ok(!status.pool && !status.remote && !status.ownerGpu && !status.viewer, "Use an isolated local owner installation.");
if (real) assert.ok(status.providers.comfyui.configured, "Connect the local ComfyUI server first.");
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
const page = await browser.newPage({ viewport: { width: 1440, height: 1024 }, acceptDownloads: true });
const button = name => page.getByRole("button", { name, exact: true });
const screenshot = async name => {
  if (evidence) await page.screenshot({ path: join(evidence, name + ".png") });
};
const errors = [];
const modelRuns = [];
page.setDefaultTimeout(60000);
page.on("pageerror", err => errors.push(err.message));
await page.route("**/*", async route => {
  const req = route.request();
  const url = new URL(req.url());
  if (url.origin !== origin) return route.abort();
  if (req.method() === "POST" && url.pathname === "/api/generations") return route.abort();
  if (req.method() === "POST" && /^\/api\/canvases\/[^/]+\/run$/.test(url.pathname)) {
    const nodes = req.postDataJSON().pages.flatMap(p => p.graph.nodes);
    const models = nodes.filter(n => n.data.modelId).map(n => n.data.modelId);
    if (nodes.length !== 5 || models.length !== 1 || models[0] !== model || modelRuns.length) {
      errors.push("Refusing an unexpected model or repeated job.");
      return route.abort();
    }
    modelRuns.push(model);
  }
  return route.continue();
});
try {
  await page.goto(origin + "/canvas/start/motion-postcard");
  await button("Use template").waitFor();
  await page.getByText(/Z-Image Turbo/).first().waitFor();
  await screenshot("template");
  const [made] = await Promise.all([
    page.waitForResponse(r => r.url() === origin + "/api/canvases" && r.request().method() === "POST"),
    button("Use template").click(),
  ]);
  assert.equal(made.status(), 201, "Board was not created");
  const board = await made.json();
  const path = "/api/canvases/" + encodeURIComponent(board.id);
  const graph = board.pages[0].graph;
  assert.deepEqual(graph.nodes.filter(n => n.data.modelId).map(n => n.data.modelId), [model]);
  assert.equal(graph.edges.length, 4);
  await page.waitForURL(origin + "/canvas/" + board.id);
  await button("Run all").waitFor();
  const render = page.locator('[data-kinetic-node-run="titles"]');
  await render.waitFor();
  await screenshot("board");
  // Starting the dependent node too early must explain the missing input, never export a blank scene.
  await render.click();
  await page.getByText(/The connected image is missing/).first().waitFor();
  assert.equal(await render.innerText(), "Retry");
  const start = Date.now();
  const [submitted] = await Promise.all([
    page.waitForResponse(r => r.url() === origin + path + "/run" && r.request().method() === "POST"),
    button("Run all").click(),
  ]);
  const run = await submitted.json();
  assert.ok(submitted.ok(), run.error ?? "Run all failed");
  assert.deepEqual(run.ran, ["still"]);
  assert.equal(run.items[0].provider, real ? "comfyui" : "mock");
  console.log("Started", model, "on", run.items[0].provider, origin + "/canvas/" + board.id);
  await button("Stop all").waitFor();
  await page.locator("[data-kinetic-progress]").waitFor();
  await screenshot("running");
  if (!real) {
    // Stop the browser render once the model has finished. Retry only that step.
    await page.locator("[data-kinetic-progress]").filter({ hasText: "Rendering clip" }).waitFor();
    await button("Stop all").click();
    await button("Run all").waitFor();
    assert.equal((await get(path)).canvas.runs.titles, undefined);
    await render.click();
  }
  const download = page.getByRole("link", { name: "Download video", exact: true });
  const until = Date.now() + (real ? 12 * 60 : 2 * 60) * 1000;
  while (!(await download.isVisible())) {
    const state = await get(path);
    const failed = state.generations.find(g => g.status === "failed" || g.status === "canceled");
    if (failed) throw new Error(failed.error || failed.status);
    const issue = await page.locator('.react-flow__node [role="alert"]').first().textContent({ timeout: 100 }).catch(() => null);
    if (issue) throw new Error(issue);
    assert.ok(Date.now() < until, "Timed out waiting for the film");
    await page.waitForTimeout(900);
  }
  const seconds = (Date.now() - start) / 1000;
  await screenshot("result");
  await page.reload();
  await download.waitFor();
  const { canvas, generations } = await get(path);
  const picture = generations.find(g => g.id === canvas.runs.still.ids[0]);
  const film = generations.find(g => g.id === canvas.runs.titles.ids[0]);
  assert.equal(picture.status, "succeeded");
  assert.equal(picture.modelId, model);
  assert.equal(picture.provider, real ? "comfyui" : "mock");
  assert.equal(picture.outputs[0].kind, "image");
  assert.equal(film.status, "succeeded");
  assert.equal(film.modelId, "local-motion");
  const recipe = film.request.params.extra.motion;
  assert.equal(recipe.media.product, picture.outputs[0].url);
  assert.equal(recipe.fields.headline, "Lisbon");
  const [file] = await Promise.all([page.waitForEvent("download"), download.click()]);
  const bytes = await readFile(await file.path());
  assert.ok(bytes.length > 10000, "Empty download");
  assert.equal(bytes.subarray(4, 8).toString(), "ftyp", "Expected MP4 in Chrome");
  const media = await page.evaluate(async url => {
    const video = document.createElement("video");
    await new Promise((resolve, reject) => {
      video.onloadeddata = resolve;
      video.onerror = () => reject(new Error("Downloaded film is not playable"));
      video.src = url;
    });
    return { duration: video.duration, width: video.videoWidth, height: video.videoHeight };
  }, film.outputs[0].url);
  assert.ok(Math.abs(media.duration - 4) < 0.2 && media.width === media.height && media.width > 0);
  await screenshot("reopened");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForFunction(() => {
    const nodes = [...document.querySelectorAll(".react-flow__node")];
    return nodes.length === 5 && nodes.every(n => {
      const r = n.getBoundingClientRect();
      return r.width > 0 && r.left >= 0 && r.right <= innerWidth && r.top > 0 && r.bottom <= innerHeight;
    });
  }, null, { timeout: 8000 });
  await screenshot("phone");
  await page.getByRole("tab", { name: "Nodes" }).click();
  await page.getByTestId("canvas-card-titles").locator("[data-kinetic-node-run]").waitFor();
  await page.getByTestId("canvas-card-out").getByRole("link", { name: "Download video" }).waitFor();
  await screenshot("phone-nodes");
  if (!real) {
    // Change the title only. Switching from Nodes to Board during the render must not abort it.
    await page.getByTestId("canvas-card-title").getByLabel("Text of Title").fill("Lisbon at dawn");
    const saved = page.waitForResponse(r => r.url() === origin + path + "/runs/titles" && r.request().method() === "PUT");
    await render.click();
    await page.locator("[data-kinetic-progress]").waitFor();
    await page.getByRole("tab", { name: "Board" }).click();
    assert.ok((await saved).ok());
    const revised = await get(path);
    assert.equal(revised.canvas.runs.still.ids[0], picture.id);
    const next = revised.generations.find(g => g.id === revised.canvas.runs.titles.ids[0]);
    assert.equal(next.request.params.extra.motion.fields.headline, "Lisbon at dawn");
  }
  assert.deepEqual(errors, []);
  assert.deepEqual(modelRuns, [model]);
  const proof = {
    board: board.id, provider: picture.provider, model, seconds, picture: picture.outputs[0].url, film: film.outputs[0].url,
    bytes: bytes.length, ...media, reopened: true, stopAndRetry: !real,
  };
  console.log(JSON.stringify(proof));
  if (evidence) await writeFile(join(evidence, "result.json"), JSON.stringify(proof, null, 2) + "\n");
} catch (err) {
  await screenshot("failure").catch(() => {});
  console.error(errors, (await page.locator("body").innerText().catch(() => "")).slice(-900));
  throw err;
} finally {
  await browser.close();
}
