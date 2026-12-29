// Run against an isolated studio on loopback. No external network, account or provider jobs.
// node scripts/check-canvas-pixel.mjs --run PORT --models DIR --runtime DIR
// --ui PORT stops after consent and validation. No arguments verifies saved evidence offline.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "playwright-core";
import sharp from "sharp";
import { paletteFile, spriteModel, steps, vocabFile } from "../src/lib/pixel-art.ts";
import { RUNTIME } from "../src/components/audio-tools/voice/model-runtime.js";

const [mode, port, flag, directory, runtimeFlag, runtime, ...extra] = process.argv.slice(2);
const output = name => join(process.env.CANVAS_EVIDENCE || "coverage/canvas-pixel", name);
const digest = bytes => createHash("sha256").update(bytes).digest("hex");
const specs = [spriteModel.files.wasm, paletteFile, vocabFile, RUNTIME.lib, RUNTIME.wasm];
const caption = "Green cactus in a red clay pot";
const model = "AnticPan/mini-pixel-art L-P1";
const seed = 42;
const title = "Stay sharp";
const origin = "http://127.0.0.1:" + port;

async function verify() {
  const proof = JSON.parse(await readFile(output("result.json"), "utf8"));
  const png = await readFile(output("sprite.png"));
  const movie = await readFile(output("film.mp4"));
  assert.equal(proof.mode, "browser-wasm");
  assert.equal(proof.model, model);
  assert.equal(proof.caption, caption);
  assert.equal(proof.seed, seed);
  assert.equal(proof.title, title);
  assert.equal(proof.steps, steps);
  assert.deepEqual(proof.files, specs.map(s => s.sha256));
  assert.equal(proof.image, digest(png));
  assert.equal(proof.library, proof.image);
  assert.equal(proof.video, digest(movie));
  assert.equal(proof.product, proof.sprite);
  assert.ok(proof.sprite.startsWith("/api/files/") && proof.film.startsWith("/api/files/"));
  assert.ok(proof.seconds > 0 && proof.stopAndRetry && proof.reopened && proof.consentChecked);
  assert.equal(proof.providerJobs, 0);
  const { info, data } = await sharp(png).raw().toBuffer({ resolveWithObject: true });
  assert.equal(info.width, 16);
  assert.equal(info.height, 16);
  assert.equal(info.channels, 4);
  const colors = new Set();
  for (let p = 0; p < data.length; p += 4) colors.add(data.readUInt32BE(p));
  assert.ok(colors.has(0) && colors.size >= 6, "Expected a transparent multicolor sprite");
  assert.ok(Math.abs(proof.duration - 4) < 0.2 && proof.width === 1080 && proof.height === 1080);
  assert.ok(movie.length > 10000);
  assert.equal(movie.subarray(4, 8).toString(), "ftyp");
  for (const name of ["template", "consent", "local", "rendering", "reopened", "phone", "phone-sprite", "phone-film"]) {
    assert.ok((await stat(output(name + ".png"))).size > 1000);
  }
  console.log(JSON.stringify(proof));
}

async function get(path, file = false) {
  assert.ok(path.startsWith("/api/"));
  const response = await fetch(origin + path, { redirect: "error" });
  assert.ok(response.ok, path + " returned " + response.status);
  return file ? Buffer.from(await response.arrayBuffer()) : response.json();
}

async function check() {
  assert.ok(/^\d+$/.test(port) && Number(port) > 0 && Number(port) < 65536);
  assert.ok((mode === "--ui" && !flag) || (mode === "--run" && flag === "--models" && directory && runtimeFlag === "--runtime" && runtime && !extra.length));
  const status = await get("/api/status");
  assert.equal(status.demoMode, "off", "Use a non-demo studio");
  assert.ok(!status.pool && !status.remote && !status.ownerGpu && !status.viewer, "Use an isolated local owner installation.");
  const paths = mode === "--run" ? specs.map((s, i) => join(i < 3 ? directory : runtime, s.url.split("/").at(-1))) : [];
  const files = [];
  for (const path of paths) files.push(digest(await readFile(path)));
  if (paths.length) assert.deepEqual(files, specs.map(s => s.sha256));
  await mkdir(output(""), { recursive: true });
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ["--disable-background-networking"] });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1024 }, serviceWorkers: "block", acceptDownloads: true });
  const button = name => page.getByRole("button", { name, exact: true });
  const link = name => page.getByRole("link", { name, exact: true });
  const errors = [];
  const pngUploads = [];
  let providerJobs = 0;
  const shot = async name => {
    await page.evaluate(() => document.fonts.ready);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "Horizontal overflow");
    await page.screenshot({ path: output(name + ".png"), animations: "disabled" });
  };
  const download = async name => {
    const [d] = await Promise.all([page.waitForEvent("download"), link(name).click()]);
    return readFile(await d.path());
  };
  page.setDefaultTimeout(60000);
  page.on("pageerror", e => errors.push(e.message));
  await page.context().route("**/*", async route => {
    const req = route.request();
    const url = new URL(req.url());
    if (url.origin !== origin) {
      if (specs.some(s => s.url === req.url())) errors.push("Unexpected model download");
      return route.abort();
    }
    if (req.method() === "POST") {
      if (url.pathname === "/api/generations") {
        providerJobs++;
        return route.abort();
      }
      if (/^\/api\/canvases\/[^/]+\/run$/.test(url.pathname)) {
        const nodes = req.postDataJSON().pages.flatMap(p => p.graph.nodes);
        if (nodes.map(n => n.type).sort().join() !== "kinetic,output,pixel,prompt,prompt" || nodes.some(n => n.data.modelId)) {
          errors.push("Unexpected node in a local run");
          return route.abort();
        }
      }
      if (url.pathname === "/api/uploads" && req.headers()["x-file-name"] === "sprite-42.png") pngUploads.push(req.headers()["x-file-name"]);
    }
    return route.continue();
  });
  try {
    await page.goto(origin + "/canvas/start/pixel-film");
    await button("Use template").waitFor();
    await page.getByText(/Mini Pixel Art/).first().waitFor();
    await shot("template");
    const [made] = await Promise.all([
      page.waitForResponse(r => r.url() === origin + "/api/canvases" && r.request().method() === "POST"),
      button("Use template").click(),
    ]);
    assert.equal(made.status(), 201);
    const board = await made.json();
    const path = "/api/canvases/" + encodeURIComponent(board.id);
    const graph = board.pages[0].graph;
    assert.equal(graph.nodes.find(n => n.id === "prompt").data.text, caption);
    assert.equal(graph.nodes.find(n => n.id === "title").data.text, title);
    assert.equal(graph.edges.length, 4);
    await page.waitForURL(origin + "/canvas/" + board.id);
    const sprite = page.getByTestId("canvas-node-sprite");
    const film = page.locator('[data-kinetic-node-run="titles"]');
    const runAll = async () => {
      const [response] = await Promise.all([
        page.waitForResponse(r => r.url() === origin + path + "/run" && r.request().method() === "POST"),
        button("Run all").click(),
      ]);
      const result = await response.json();
      assert.ok(response.ok(), result.error);
      assert.deepEqual(result.ran, []);
      assert.deepEqual(result.items, []);
      assert.equal(result.costUsd, 0);
    };
    await film.waitFor();
    await runAll();
    const dialog = page.getByRole("dialog", { name: "Get Pixel art ready" });
    await dialog.waitFor();
    assert.match(await dialog.innerText(), /62\.5 MB/);
    await shot("consent");
    await dialog.getByRole("button", { name: "Cancel" }).click();
    await button("Run all").waitFor();
    assert.equal(await page.locator("[data-canvas-sprite]").count(), 0);
    assert.equal(pngUploads.length, 0);
    await film.click();
    await page.getByText(/The connected image is missing/).first().waitFor();
    assert.equal(await film.innerText(), "Retry");
    const seedInput = sprite.getByLabel("Seed", { exact: true });
    assert.equal(await seedInput.inputValue(), String(seed));
    await seedInput.fill("4294967296");
    await button("Draw sprite").click();
    await sprite.getByText(/whole seed/).waitFor();
    await seedInput.fill(String(seed));
    await sprite.locator("summary").click();
    assert.deepEqual(errors, []);
    if (mode === "--ui") {
      await shot("advanced");
      return;
    }
    await sprite.getByLabel("Local pixel art files").setInputFiles(paths);
    await sprite.getByText("All five files local").waitFor();
    await shot("local");
    await sprite.locator("summary").click();
    const start = Date.now();
    await runAll();
    await page.locator("[data-sprite-progress]").waitFor();
    const progress = page.locator("[data-kinetic-progress]").filter({ hasText: "Rendering clip" });
    await progress.waitFor({ timeout: 150000 });
    await shot("rendering");
    await button("Stop all").click();
    await button("Run all").waitFor();
    assert.equal((await get(path)).canvas.runs.titles, undefined);
    const png = await download("Download PNG");
    assert.deepEqual(pngUploads, ["sprite-42.png"]);
    await writeFile(output("sprite.png"), png);
    await runAll();
    await link("Download video").waitFor({ timeout: 180000 });
    const seconds = (Date.now() - start) / 1000;
    await page.reload();
    await link("Download video").waitFor();
    await link("Download PNG").waitFor();
    await shot("reopened");
    const { canvas, generations } = await get(path);
    const stored = canvas.pages[0].graph.nodes.find(n => n.type === "pixel").data;
    assert.equal(stored.pixelSignature, JSON.stringify(["L-P1", seed, caption]));
    const library = digest(await get(stored.url, true));
    assert.equal(library, digest(png));
    const madeFilm = generations.find(g => g.id === canvas.runs.titles.ids[0]);
    assert.equal(madeFilm.status, "succeeded");
    assert.equal(madeFilm.modelId, "local-motion");
    const recipe = madeFilm.request.params.extra.motion;
    assert.equal(recipe.media.product, stored.url);
    assert.equal(recipe.fields.headline, title);
    const bytes = await download("Download video");
    await writeFile(output("film.mp4"), bytes);
    const media = await page.evaluate(async url => {
      const video = document.createElement("video");
      await new Promise((resolve, reject) => {
        video.onloadeddata = resolve;
        video.onerror = () => reject(new Error("Unplayable saved movie"));
        video.src = url;
      });
      return { duration: video.duration, width: video.videoWidth, height: video.videoHeight };
    }, madeFilm.outputs[0].url);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForFunction(() => {
      const nodes = [...document.querySelectorAll(".react-flow__node")];
      return nodes.length === 5 && nodes.every(n => {
        const r = n.getBoundingClientRect();
        return r.width > 0 && r.left >= 0 && r.right <= innerWidth && r.top > 0 && r.bottom <= innerHeight;
      });
    });
    await shot("phone");
    await page.getByRole("tab", { name: "Nodes" }).click();
    const card = page.getByTestId("canvas-card-sprite");
    await card.locator("[data-canvas-sprite]").waitFor();
    await card.scrollIntoViewIfNeeded();
    await shot("phone-sprite");
    const out = page.getByTestId("canvas-card-out");
    await out.getByRole("link", { name: "Download video" }).waitFor();
    await out.scrollIntoViewIfNeeded();
    await shot("phone-film");
    assert.deepEqual(errors, []);
    assert.deepEqual(pngUploads, ["sprite-42.png"], "Retry should reuse the sprite");
    const proof = {
      mode: "browser-wasm", board: board.id, model, caption, seed, title, steps, files, seconds, providerJobs,
      sprite: stored.url, product: recipe.media.product, film: madeFilm.outputs[0].url, image: digest(png), library,
      video: digest(bytes), bytes: bytes.length, ...media, reopened: true, stopAndRetry: true, consentChecked: true,
    };
    await writeFile(output("result.json"), JSON.stringify(proof, null, 2) + "\n");
  } catch (e) {
    await page.screenshot({ path: output("failure.png") }).catch(() => {});
    console.error(errors, (await page.locator("body").innerText().catch(() => "")).slice(-1200));
    throw e;
  } finally {
    await browser.close();
  }
}

if (mode) await check();
if (mode !== "--ui") await verify();
