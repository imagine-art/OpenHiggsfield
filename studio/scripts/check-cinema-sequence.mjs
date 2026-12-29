// node scripts/check-cinema-sequence.mjs --run PORT (disposable local demo only)
// node scripts/check-cinema-sequence.mjs            (validate the last run offline)
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { strFromU8, unzipSync } from "fflate";
import { chromium } from "playwright-core";

const out = "coverage/cinema-sequence/";
const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");
const sources = () => Object.fromEntries(["sequence.ts", "sequence-export.ts", "shot-list.tsx", "workspace.tsx"]
  .map((file) => [file, digest(readFileSync("src/components/cinema/" + file))]));
const report = out + "evidence.json";
const widths = [[1440, 900], [390, 844]];

function verify(result) {
  assert.deepEqual(result.sources, sources(), "Cinema changed. Re-run on a disposable demo.");
  for (const [width] of widths) {
    const run = result[String(width)];
    assert.deepEqual(run.errors, []);
    for (const label of ["workspace", "list"]) {
      const image = readFileSync(out + width + "-" + label + ".png");
      assert.equal(image.readUInt32BE(16), width);
      assert.equal(digest(image), run[label]);
    }
    const zip = readFileSync(out + width + "-scene.zip");
    assert.equal(digest(zip), run.zip);
    const files = unzipSync(zip);
    const { shots, files: map } = JSON.parse(strFromU8(files["scene.json"]));
    assert.equal(shots.length, 2);
    assert.deepEqual(shots.map((s) => s.path), ["shots/001.png", "shots/002.png"]);
    assert.deepEqual(shots.map((s) => s.settings.camera), ["35mm-film", "modern"]);
    assert.deepEqual(shots.map((s) => s.settings.lighting.slug), ["window", "practicals"]);
    assert.deepEqual(shots.map((s) => s.draft.prompt), run.prompts);
    assert.deepEqual(shots.map((s) => s.takes.length), [1, 2]);
    assert.deepEqual(shots.map((s) => s.links[0].id), [run.character, run.character]);
    assert.deepEqual(shots.map((s) => s.selected), run.refs);
    assert.deepEqual(shots.map((s) => s.draft.refs.map((r) => r.ref)), run.refs.map((url) => [url]));
    assert.deepEqual(shots.map((s) => digest(files[s.path])), run.media);
    assert.equal(digest(files[map[shots[0].links[0].references[0]]]), run.actor);
    assert.deepEqual(run.clips.map((c) => c.assetId), run.refs);
    assert.deepEqual(run.clips.map((c) => c.start), [0, run.clips[0].length]);
    assert.deepEqual(run.clips.map((c) => c.length), shots.map((s) => s.draft.duration));
    assert.equal(run.projectChanged, false);
  }
}

async function review(browser, origin, width, height) {
  const mobile = width < 700;
  const context = await browser.newContext({
    viewport: { width, height }, isMobile: mobile, hasTouch: mobile, serviceWorkers: "block", reducedMotion: "reduce",
  });
  const result = { errors: [] };
  context.setDefaultTimeout(30000);
  await context.route("**/*", (route) => {
    const req = route.request(), url = new URL(req.url()), path = url.pathname;
    if (["blob:", "data:"].includes(url.protocol)) return route.continue();
    if (url.origin !== origin) return route.abort();
    if (["GET", "HEAD"].includes(req.method())) return route.continue();
    if (req.method() === "POST" && ["/api/cinema/projects", "/api/edits"].includes(path)) return route.continue();
    if (req.method() === "PATCH" && /^\/api\/cinema\/projects\/[\w-]+$/.test(path)) return route.continue();
    if (/generate|jobs|run|director/.test(path)) result.errors.push("Unexpected operation " + path);
    return route.abort();
  });
  const page = await context.newPage();
  page.on("pageerror", (error) => result.errors.push(error.message));
  const button = (name, scope = page) => scope.getByRole("button", { name, exact: typeof name === "string" });
  const projectName = "Lanterns " + Date.now().toString(36);
  async function capture(label) {
    await page.waitForTimeout(250);
    assert(await page.evaluate(() => document.body.scrollWidth <= innerWidth), "Page overflows");
    const bytes = await page.screenshot({ path: out + width + "-" + label + ".png" });
    result[label] = digest(bytes);
  }
  async function request(path, method = "GET", data, headers) {
    const response = await context.request.fetch(origin + path, { method, data, headers: { ...headers, Connection: "close" }, maxRedirects: 0 });
    assert(response.ok(), path + " " + response.status());
    return response.json();
  }
  async function fixture(label, color) {
    const data = await page.evaluate((color) => {
      const canvas = Object.assign(document.createElement("canvas"), { width: 320, height: 180 });
      const paint = canvas.getContext("2d");
      paint.fillStyle = "#122230";
      paint.fillRect(0, 0, 320, 180);
      paint.fillStyle = color;
      paint.beginPath();
      paint.arc(158, 86, 54, 0, Math.PI * 2);
      paint.fill();
      paint.fillRect(0, 102, 320, 78);
      return canvas.toDataURL().split(",")[1];
    }, color);
    const bytes = Buffer.from(data, "base64");
    const name = projectName.replace(" ", "-") + "-" + label + ".png";
    const asset = await request("/api/uploads", "POST", bytes, { "Content-Type": "image/png", "X-File-Name": name });
    return { ...asset, hash: digest(bytes) };
  }
  const prompt = page.getByRole("textbox", { name: "Prompt" });
  const list = page.getByRole("dialog", { name: /^Shot list/ });
  const row = (n) => list.getByRole("listitem", { name: "Shot " + n });
  const close = async () => { await button("Close", list).click(); await list.waitFor({ state: "hidden" }); };
  async function arrange(words, ref, camera, lighting) {
    await prompt.fill(words);
    await button("Add references").click();
    await button("Use " + ref.name).click();
    if (mobile) await button(/^Director/).click();
    await button("Camera settings").click();
    await page.getByRole("radio", { name: new RegExp("^" + camera) }).click();
    await page.keyboard.press("Escape");
    if (!await button("Lighting").isVisible()) await button(/^Director · \d+ more/).click();
    await button("Lighting").click();
    await page.getByRole("radio", { name: new RegExp("^" + lighting) }).click();
    await page.keyboard.press("Escape");
    if (mobile) {
      await page.keyboard.press("Escape");
      await page.getByRole("dialog", { name: "Director's Panel" }).waitFor({ state: "hidden" });
    }
    await button("Shot list").click();
    await button("Add current shot", list).click();
  }
  async function attach(n, asset) {
    await button("Add take", row(n)).click();
    await row(n).getByRole("searchbox").fill(asset.name);
    await button("Use " + asset.name + " as take", row(n)).click();
  }
  try {
    await page.goto(origin + "/api/status");
    const a = await fixture("amber", "#ee9a46"), b = await fixture("blue", "#2a9baa"), actor = await fixture("actor", "#ddd4ba");
    const character = await request("/api/elements", "POST", { name: "Mica " + Date.now().toString(36), kind: "character", references: [actor.url] });
    result.character = character.id;
    result.actor = actor.hash;
    result.media = [b.hash, a.hash];
    result.refs = [b.url, a.url];
    result.prompts = ["@" + character.handle + " crosses the lake", "@" + character.handle + " lights a lamp"];
    await page.goto(origin + "/cinema");
    await button("New project").first().click();
    await page.getByLabel("Project name").fill("");
    await button("Create project").click();
    await page.getByText("Give the project a name").waitFor();
    await page.getByLabel("Project name").fill(projectName);
    await button("Create project").click();
    await button("Shot list").waitFor();
    const project = page.url();
    await button("Shot list").click();
    await button("Add current shot", list).click();
    await list.getByRole("alert").waitFor();
    await close();
    await arrange(result.prompts[1], a, "Modern", "Practicals");
    await attach(1, b);
    await attach(1, a);
    await button("Take 1", row(1)).click();
    assert.equal(await button("Take 1", row(1)).getAttribute("aria-pressed"), "true");
    await button("Take 2", row(1)).click();
    await close();
    await button("Remove Image 1").click();
    await arrange(result.prompts[0], b, "35mm Film", "Window");
    await attach(2, b);
    await button("Move earlier", row(2)).click();
    await button("Remove shot", row(2)).click();
    await button("Undo", list).click();
    await close();
    await page.reload();
    await button("Shot list").click();
    result.projectChanged = project !== page.url();
    await button("Load", row(2)).click();
    await list.waitFor({ state: "hidden" });
    assert.equal(await prompt.inputValue(), result.prompts[1]);
    await button("Remove Image 1").waitFor();
    await capture("workspace");
    await button("Shot list").click();
    await button("Update", row(2)).click();
    await capture("list");
    const [zip] = await Promise.all([page.waitForEvent("download"), button("Scene ZIP").click()]);
    const file = out + width + "-scene.zip";
    await zip.saveAs(file);
    result.zip = digest(readFileSync(file));
    await button("Open in Editor").click();
    await page.waitForURL(/\/editor\?id=/);
    const id = new URL(page.url()).searchParams.get("id");
    assert(id);
    result.clips = (await request("/api/edits/" + encodeURIComponent(id))).doc.clips;
    return result;
  } catch (err) {
    console.error(result.errors, (await page.locator("body").ariaSnapshot()).slice(-1500));
    throw err;
  } finally { await context.close(); }
}

if (process.argv[2] === "--run") {
  const port = process.argv[3];
  assert.match(port ?? "", /^\d{1,5}$/);
  const origin = "http://127.0.0.1:" + port;
  assert.equal((await (await fetch(origin + "/api/status", { redirect: "error" })).json()).demoMode, "on");
  mkdirSync(out, { recursive: true });
  const result = { sources: sources() };
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  try {
    for (const [width, height] of widths) result[width] = await review(browser, origin, width, height);
    verify(result);
    writeFileSync(report, JSON.stringify(result, null, 2));
  } finally { await browser.close(); }
} else {
  assert.equal(process.argv.length, 2, "Use --run PORT for a new disposable demo check");
  verify(JSON.parse(readFileSync(report)));
}
console.log("Cinema shot settings, linked cast, take order, ZIP and Editor handoff passed at 390 and 1440.");
