// node scripts/check-cinema-history.mjs --run PORT (disposable demo)
// node scripts/check-cinema-history.mjs --source PORT (disposable source edition)
// node scripts/check-cinema-history.mjs (validate recorded evidence)
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { chromium } from "playwright-core";

const out = "coverage/take-history/";
const report = out + "evidence.json";
const widths = [[1440, 900], [390, 844]];
const digest = (data) => createHash("sha256").update(data).digest("hex");
const sources = () => Object.fromEntries(["library-view.tsx", "library/take-details.tsx", "library/take-history.ts", "studio/video-compare.tsx"]
  .map((file) => [file, digest(readFileSync("src/components/" + file))]));

function verify(proof) {
  assert.deepEqual(proof.sources, sources());
  for (const [width] of widths) {
    const result = proof[width];
    assert.deepEqual(result.errors, []);
    for (const label of ["compare", "details"]) {
      const screen = readFileSync(out + width + "-" + label + ".png");
      assert.equal(screen.readUInt32BE(16), width);
      assert.equal(digest(screen), result[label]);
    }
    const record = JSON.parse(readFileSync(out + width + "-inputs.json"));
    assert.equal(record.id, result.generation);
    assert.equal(record.sent.model, "local-color-grade");
    assert.equal(record.sent.grade.exposure, 0.5);
    assert.equal(record.sent.prompt, result.prompt);
    assert.deepEqual(record.sent.files, [{ slot: "video", index: 0, url: result.original }]);
    assert.equal(result.bytes, result.recovered);
    assert.deepEqual(result.editor, [result.chosen]);
    assert(result.liked);
    assert.deepEqual(result.versions, [result.chosen, result.alternative]);
    assert(result.times.every((s) => s > 0.05));
    assert(Math.abs(result.times[1] - result.times[0]) < 0.3, "Video comparison lost sync");
    assert.equal(result.split, 51);
  }
}

// Original test cards, made in Chrome. Use the same local save route as the color grading tool.
// No generator, provider or model endpoint participates.
async function createMovie(page, exposure) {
  const text = await page.evaluate(async (exposure) => {
    const width = 320, height = 180, fps = 12;
    const canvas = Object.assign(document.createElement("canvas"), { width, height });
    const g = canvas.getContext("2d");
    const target = new window.Mp4Muxer.ArrayBufferTarget();
    const muxer = new window.Mp4Muxer.Muxer({ target, fastStart: "in-memory", video: { codec: "avc", width, height, frameRate: fps } });
    let failure;
    const encoder = new VideoEncoder({
      output: (chunk, metadata) => muxer.addVideoChunk(chunk, metadata),
      error: (error) => { failure = error; },
    });
    encoder.configure({ codec: "avc1.42001f", width, height, framerate: fps, bitrate: 400000, avc: { format: "avc" } });
    const shade = (colors) => "rgb(" + colors.map((n) => Math.round(n * 2 ** exposure)).join(",") + ")";
    for (let i = 0; i < 48; i++) {
      g.fillStyle = shade([27, 72, 120]);
      g.fillRect(0, 0, width, height);
      g.fillStyle = shade([170, 107, 33]);
      g.fillRect(0, 130, width, 50);
      g.beginPath();
      g.arc(45 + i * 5, 90, 27, 0, Math.PI * 2);
      g.fill();
      const frame = new VideoFrame(canvas, { timestamp: Math.round(i * 1e6 / fps), duration: Math.round(1e6 / fps) });
      encoder.encode(frame, { keyFrame: i % fps === 0 });
      frame.close();
    }
    await encoder.flush();
    if (failure) throw failure;
    encoder.close();
    muxer.finalize();
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(new Blob([target.buffer], { type: "video/mp4" }));
    });
  }, exposure);
  return Buffer.from(text.split(",")[1], "base64");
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
    if (req.method() === "POST" && url.pathname === "/api/generations/bulk") {
      const change = req.postDataJSON();
      if (change.action === "favorite" && change.ids.length === 1 && change.ids[0] === result.generation) return route.continue();
    }
    if (req.method() === "POST" && url.pathname === "/api/edits") return route.continue();
    if (req.method() === "PATCH" && /^\/api\/edits\/[\w-]+$/.test(url.pathname)) return route.continue();
    if (/generate|jobs|generation/.test(url.pathname)) result.errors.push(url.pathname);
    return route.abort();
  });
  const page = await context.newPage();
  page.on("pageerror", (error) => result.errors.push(error.message));
  const button = (name, scope = page) => scope.getByRole("button", { name, exact: true });
  async function snap(label) {
    await page.waitForTimeout(250);
    assert(await page.evaluate(() => document.body.scrollWidth <= innerWidth));
    result[label] = digest(await page.screenshot({ path: out + width + "-" + label + ".png" }));
  }
  async function request(path, data, headers = {}) {
    const response = await context.request.fetch(origin + path, { method: data ? "POST" : "GET", data,
      headers: { ...headers, Connection: "close" }, maxRedirects: 0 });
    assert(response.ok(), path + " returned " + response.status());
    return response.json();
  }
  const name = "Amber tide " + Date.now().toString(36);
  const upload = async (bytes, tag) => (await request("/api/uploads", bytes, {
    "Content-Type": "video/mp4", "X-File-Name": encodeURIComponent(name + "-" + tag + ".mp4"),
  })).url;
  try {
    await page.goto(origin + "/api/status");
    await page.addScriptTag({ path: createRequire(import.meta.url).resolve("mp4-muxer") });
    const raw = await createMovie(page, 0);
    result.original = await upload(raw, "source");
    result.bytes = digest(raw);
    const takes = [];
    for (const exposure of [-0.5, 0.5]) {
      const url = await upload(await createMovie(page, exposure), String(exposure));
      const title = name + " " + (exposure < 0 ? "Night" : "Dawn");
      const g = await request("/api/generations/local", {
        feature: "grade", modelId: "local-color-grade", op: "grade", title, prompt: title + " exposure " + exposure,
        inputs: { video: result.original }, params: { extra: { grade: { exposure } } },
        output: { url, kind: "video", contentType: "video/mp4" },
      });
      takes.push({ title, url, id: g.id });
    }
    const [night, dawn] = takes;
    result.generation = dawn.id;
    result.prompt = dawn.title + " exposure 0.5";
    result.chosen = dawn.url;
    result.alternative = night.url;
    await page.goto(origin + "/library?tab=videos");
    const select = (t) => page.getByRole("checkbox", { name: "Select " + t.title, exact: true });
    await select(dawn).waitFor();
    await button("Select").click();
    await select(night).click();
    await select(dawn).click();
    await button("Compare").click();
    const compare = page.getByRole("dialog", { name: "Compare" });
    const handle = compare.getByRole("slider", { name: "Compare both takes" });
    await handle.press("ArrowRight");
    result.split = Number(await handle.inputValue());
    await button("Play both", compare).click();
    await page.waitForFunction(() => {
      const clips = [...document.querySelectorAll('[role="dialog"] video')];
      return clips.length === 2 && clips.every((c) => c.currentTime > 0.2);
    });
    await button("Pause", compare).click();
    result.versions = await compare.locator("video").evaluateAll((vs) => vs.map((v) => new URL(v.src).pathname));
    result.times = await compare.locator("video").evaluateAll((vs) => vs.map((v) => v.currentTime));
    await snap("compare");
    await button("Close", compare).click();
    await select(night).click();
    const liked = page.waitForResponse((r) => r.url() === origin + "/api/generations/bulk" && r.ok());
    if (width === 390) {
      await button("Like, pin or review").click();
      await page.getByRole("menuitem", { name: "Like", exact: true }).click();
    } else await button("Like").click();
    await liked;
    result.liked = (await request("/api/generations/" + dawn.id)).favorite;
    await button("Take inputs").click();
    const dialog = page.getByRole("dialog", { name: "Take inputs" });
    await dialog.getByText(result.prompt).waitFor();
    await snap("details");
    const [download] = await Promise.all([page.waitForEvent("download"), dialog.getByRole("link", { name: /\.mp4$/ }).click()]);
    result.recovered = digest(readFileSync(await download.path()));
    const [json] = await Promise.all([page.waitForEvent("download"), button("Save settings", dialog).click()]);
    await json.saveAs(out + width + "-inputs.json");
    await dialog.getByRole("link", { name: "Open in Editor" }).click();
    await page.waitForURL(/\/editor\?id=/, { timeout: 120000 });
    const id = new URL(page.url()).searchParams.get("id");
    await page.getByText("Saved", { exact: true }).first().waitFor();
    result.editor = (await request("/api/edits/" + encodeURIComponent(id))).doc.clips.map((clip) => clip.assetId);
    return result;
  } catch (error) {
    console.error(result, (await page.locator("body").ariaSnapshot()).slice(-1800));
    throw error;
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
  mkdirSync(out, { recursive: true });
  const proof = { sources: sources() };
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  try {
    for (const [width, height] of widths) proof[width] = await review(browser, origin, width, height);
    verify(proof);
    writeFileSync(report, JSON.stringify(proof, null, 2));
  } finally { await browser.close(); }
} else {
  assert.equal(process.argv.length, 2);
  verify(JSON.parse(readFileSync(report)));
}
console.log("Library take recovery, favorites, video comparisons and Editor transfer passed at 390 and 1440.");
