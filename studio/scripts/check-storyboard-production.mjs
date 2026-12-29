// node scripts/check-storyboard-production.mjs --run PORT (disposable demo, zero configured providers)
// node scripts/check-storyboard-production.mjs (validate last evidence offline)
// All generated frames in this check are simulations. The upload, state changes, reloads and Editor handoff are real.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { chromium } from "playwright-core";

const folder = "coverage/storyboard-production/";
const report = folder + "evidence.json";
const sizes = [[390, 844], [1440, 900]];
const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");
const sources = Object.fromEntries([
  "components/storyboard-view.tsx", "lib/storyboard-draft.ts", "lib/storyboard-takes.ts",
  "server/storyboard.ts", "app/api/storyboards/[id]/retakes/route.ts", "app/api/storyboards/[id]/film/route.ts",
].map((path) => [path, digest(readFileSync("src/" + path))]));

function verify(proof) {
  assert.deepEqual(proof.sources, sources);
  for (const [width, height] of sizes) {
    const r = proof[width];
    assert.deepEqual(r.errors, []);
    for (const label of ["starter", "error", "draft", "takes", "restored", "edit"]) {
      const b = readFileSync(folder + width + "-" + label + ".png");
      assert.equal(b.readUInt32BE(16), width);
      assert.equal(b.readUInt32BE(20), height);
      assert.equal(digest(b), r.screens[label]);
    }
    assert.deepEqual(r.providers, Array(5).fill("mock"));
    assert.equal(r.frames.length, 4);
    assert.equal(r.expanded[0], r.frames[1]);
    assert.equal(r.expanded[1], r.frames[0]);
    assert.deepEqual(r.refs, [[r.upload], [r.upload]]);
    assert.equal(r.takes.length, 2);
    assert.equal(new Set(r.takes).size, 2);
    assert.equal(r.previous, r.ids[0]);
    assert.equal(r.original, r.ids[1]);
    assert.equal(r.reopenedTake, r.takes[0]);
    assert.deepEqual(r.selected, [r.takes[1], r.ids[0], r.ids[3]]);
    assert.deepEqual(r.timeline, r.urls);
    assert.equal(r.timeline.length, 3);
  }
}

async function test(browser, origin, width, height) {
  const context = await browser.newContext({
    viewport: { width, height }, hasTouch: width === 390, isMobile: width === 390, reducedMotion: "reduce", serviceWorkers: "block",
  });
  context.setDefaultTimeout(30000);
  const r = { errors: [], screens: {} };
  await context.route("**/*", (route) => {
    const req = route.request(), url = new URL(req.url());
    if (["blob:", "data:"].includes(url.protocol)) return route.continue();
    if (url.origin !== origin) return route.abort();
    if (["GET", "HEAD"].includes(req.method())) return route.continue();
    if (req.method() === "POST" && /^\/api\/(uploads|storyboards(?:\/estimate|\/[\w-]+\/retakes)?|edits)$/.test(url.pathname)) return route.continue();
    if (req.method() === "PATCH" && /^\/api\/edits\/[\w-]+$/.test(url.pathname)) return route.continue();
    if (url.pathname.startsWith("/api/")) r.errors.push(url.pathname);
    return route.abort();
  });
  const page = await context.newPage();
  page.on("pageerror", (e) => r.errors.push(e.message));
  const btn = (name, scope = page) => scope.getByRole("button", { name, exact: true }).first();
  const snap = async (label) => {
    await page.evaluate(async () => {
      await document.fonts.ready;
      await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
    });
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "overflow: " + label);
    r.screens[label] = digest(await page.screenshot({ path: folder + width + "-" + label + ".png", animations: "disabled" }));
  };
  const saved = async (id) => {
    assert.match(id, /^[\w-]+$/);
    const response = await context.request.get(origin + "/api/generations/" + id, { maxRedirects: 0 });
    assert(response.ok(), String(response.status()));
    const record = await response.json();
    return record.generation ?? record;
  };
  try {
    await page.goto(origin + "/storyboard/start/storyboard.heist");
    await page.locator("h1").first().waitFor();
    await snap("starter");
    await page.goto(origin + "/storyboard");
    const title = "A brass bell over the salt marsh " + Date.now().toString(36);
    const story = page.getByLabel("Your story");
    await story.fill(title);
    await btn("Plan frames locally").click();
    const scenes = page.locator('textarea[aria-label^="Frame "]');
    r.expanded = await scenes.evaluateAll((els) => els.map((e) => e.value));
    await btn("Move scene 1 later").click();
    const png = await page.evaluate(() => {
      const c = Object.assign(document.createElement("canvas"), { width: 384, height: 384 });
      const g = c.getContext("2d");
      g.fillStyle = "#1f3750";
      g.fillRect(0, 0, 384, 384);
      g.fillStyle = "#dea34a";
      g.beginPath();
      g.arc(175, 165, 100, Math.PI, Math.PI * 2);
      g.fill();
      g.fillRect(75, 160, 200, 90);
      g.fillRect(58, 250, 234, 25);
      return c.toDataURL().split(",")[1];
    });
    const [upload] = await Promise.all([page.waitForResponse((res) => res.url() === origin + "/api/uploads" && res.ok()),
      page.locator('input[type="file"][accept*="image"]').first().setInputFiles({
        name: "Bell.png", mimeType: "image/png", buffer: Buffer.from(png, "base64"),
      })]);
    r.upload = (await upload.json()).url;
    await page.locator('img[src="' + r.upload + '"]').first().waitFor();
    await page.reload();
    await page.locator('img[src="' + r.upload + '"]').first().waitFor();
    await snap("draft");
    const submit = btn("Generate storyboard");
    await page.route(origin + "/api/storyboards", (route) =>
      route.fulfill({ status: 503, json: { error: "A temporary delay. Try again." } }), { times: 1 });
    await submit.click();
    await page.getByText("A temporary delay. Try again.", { exact: false }).first().waitFor();
    await snap("error");
    const [created] = await Promise.all([page.waitForResponse((res) => res.url() === origin + "/api/storyboards"), submit.click()]);
    assert(created.ok(), await created.text().then((t) => created.ok() ? "" : t.slice(0, 170)));
    const plan = await created.json();
    r.frames = plan.scenes;
    r.ids = plan.items.map((g) => g.id);
    r.providers = plan.items.map((g) => g.provider);
    r.refs = [plan.items[1].request.inputs.images];
    const board = page.locator("section").filter({ has: page.locator("h3", { hasText: title }) }).last();
    await btn("Open frame 4", board).waitFor({ timeout: 100000 });
    const [retake] = await Promise.all([
      page.waitForResponse((res) => res.url() === origin + "/api/storyboards/" + plan.batchId + "/retakes"),
      btn("Retake frame 2", board).click(),
    ]);
    const { frameId, previousId } = retake.request().postDataJSON();
    r.original = frameId;
    r.previous = previousId;
    assert.equal(retake.status(), 201);
    const replacement = (await retake.json()).items;
    assert.equal(replacement.length, 1);
    r.providers.push(replacement[0].provider);
    r.refs.push(replacement[0].request.inputs.images);
    r.takes = [frameId, replacement[0].id];
    const choice = board.getByLabel("Take for frame 2");
    await choice.waitFor();
    await btn("Open frame 2", board).waitFor({ timeout: 90000 });
    await choice.selectOption(frameId);
    await board.scrollIntoViewIfNeeded();
    await snap("takes");
    await page.reload();
    await choice.waitFor();
    await page.waitForFunction((id) => [...document.querySelectorAll('select[aria-label="Take for frame 2"]')].some((s) => s.value === id), frameId);
    r.reopenedTake = await choice.inputValue();
    await choice.selectOption(r.takes[1]);
    await btn("Move frame 2 earlier", board).click();
    await board.getByLabel("Include frame 3").uncheck();
    await btn("Editor (3)", board).waitFor();
    await page.reload();
    await btn("Editor (3)", board).waitFor();
    assert.equal(await board.getByLabel("Include frame 3").isChecked(), false);
    await board.scrollIntoViewIfNeeded();
    await snap("restored");
    r.selected = [await board.getByLabel("Take for frame 1").inputValue(), r.ids[0], r.ids[3]];
    r.urls = [];
    for (const id of r.selected) r.urls.push((await saved(id)).outputs[0].url);
    await btn("Editor (3)", board).click();
    await page.waitForURL(/\/editor\?id=/);
    const key = new URL(page.url()).searchParams.get("id");
    const edit = await context.request.get(origin + "/api/edits/" + encodeURIComponent(key), { maxRedirects: 0 });
    assert.equal(edit.status(), 200);
    r.timeline = (await edit.json()).doc.clips.map((c) => c.assetId);
    await page.locator(".clip-image").nth(2).waitFor();
    await snap("edit");
    return r;
  } catch (error) {
    console.error((await page.locator("body").ariaSnapshot()).slice(0, 1600), r.errors);
    throw error;
  } finally { await context.close(); }
}

if (process.argv[2] === "--run") {
  assert.match(process.argv[3] || "", /^\d{1,5}$/);
  const origin = "http://127.0.0.1:" + process.argv[3];
  const status = await (await fetch(origin + "/api/status", { redirect: "error" })).json();
  assert.equal(status.demoMode, "on");
  assert.deepEqual(Object.keys(status.providers).filter((p) => status.providers[p].configured && !["mock", "local"].includes(p)), []);
  mkdirSync(folder, { recursive: true });
  const proof = { sources };
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  try {
    for (const [width, height] of sizes) proof[width] = await test(browser, origin, width, height);
    verify(proof);
    writeFileSync(report, JSON.stringify(proof, null, 2));
  } finally { await browser.close(); }
} else {
  assert.equal(process.argv.length, 2);
  verify(JSON.parse(readFileSync(report)));
}
console.log("Storyboard simulation passed. Draft, single-frame retake and Editor selection verified at 390 and 1440.");
