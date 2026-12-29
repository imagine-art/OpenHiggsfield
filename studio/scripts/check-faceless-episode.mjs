// node scripts/check-faceless-episode.mjs --run PORT (isolated demo with no configured providers)
// Without flags, recheck the saved browser evidence offline. Stops at script review.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { chromium } from "playwright-core";

const folder = "coverage/faceless-episode/";
const report = folder + "evidence.json";
const sizes = [[390, 844], [1440, 900]];
const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");
const sources = Object.fromEntries(["faceless-home", "channel-view", "episode-wizard", "episode-view", "script-review", "settings-form"].map((file) =>
  [file, digest(readFileSync("src/components/faceless/" + file + ".tsx"))]));
const look = (settings) => digest(JSON.stringify(
  ["engine", "styleId", "styleRefs", "elements", "voice", "aspect", "subtitles", "music", "animation", "length", "brief"]
    .map((key) => settings[key])));
const script = [
  "A green boat leaves the harbor just as the sky begins to brighten. A child waves from the edge of the pier.",
  "Beyond the dunes the little boat drifts in the lee of a tall lighthouse. Its brass bell catches the morning sun.",
  "At midday the tide turns. Two gulls follow the boat home, waiting for the old wooden gate to open.",
].join("\n\n");
const picture = "A green rowboat passes a red lighthouse, viewed from above.";

function verify(proof) {
  assert.deepEqual(proof.sources, sources);
  for (const [width, height] of sizes) {
    const r = proof[width];
    assert.deepEqual(r.errors, []);
    for (const label of ["starter", "home", "topic", "script", "review", "channel", "next", "missing"]) {
      const b = readFileSync(folder + width + "-" + label + ".png");
      assert.equal(b.readUInt32BE(16), width);
      assert.equal(b.readUInt32BE(20), height);
      assert.equal(digest(b), r.screens[label]);
    }
    assert.equal(r.offline, true);
    assert.equal(r.status, "review");
    assert.equal(r.picture, picture);
    assert(r.before.length >= 3);
    assert.deepEqual(r.after, [r.before[1], r.before[0], ...r.before.slice(2)]);
    assert.equal(r.savedChannel, r.channel);
    assert.equal(r.newEpisodeStyle, r.channelStyle);
    assert.deepEqual(r.cast, [r.prop]);
    assert.equal(r.nextSelected, "true");
  }
}

async function exercise(browser, origin, width, height) {
  const context = await browser.newContext({
    viewport: { width, height }, isMobile: width === 390, hasTouch: width === 390,
    serviceWorkers: "block", reducedMotion: "reduce",
  });
  context.setDefaultTimeout(26000);
  const r = { errors: [], screens: {} };
  await context.route("**/*", (route) => {
    const req = route.request(), url = new URL(req.url());
    if (["blob:", "data:"].includes(url.protocol)) return route.continue();
    if (url.origin !== origin) return route.abort();
    if (["GET", "HEAD"].includes(req.method())) return route.continue();
    if (req.method() === "POST" && /^\/api\/faceless\/(topics|estimate|channels|episodes)$/.test(url.pathname)) return route.continue();
    if (req.method() === "PATCH" && /^\/api\/faceless\/episodes\/[\w-]+$/.test(url.pathname)) return route.continue();
    if (url.pathname.startsWith("/api/")) r.errors.push(url.pathname);
    return route.abort();
  });
  const page = await context.newPage();
  page.on("pageerror", (e) => r.errors.push(e.message));
  const button = (name) => page.getByRole("button", { name, exact: true }).first();
  const snap = async (label) => {
    await page.evaluate(async () => {
      await document.fonts.ready;
      await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
    });
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), label + " overflow");
    r.screens[label] = digest(await page.screenshot({ path: folder + width + "-" + label + ".png", animations: "disabled" }));
  };
  const get = async (url) => {
    assert.match(url, /^\/api\/faceless\/(channels|episodes)\/[\w-]+$/);
    const res = await context.request.get(origin + url, { maxRedirects: 0 });
    assert.equal(res.status(), 200);
    return res.json();
  };
  try {
    // Original object description. No person, identity photo or consent prompt.
    const created = await context.request.post(origin + "/api/elements", {
      data: { name: "Bell" + Date.now().toString(36), kind: "prop", description: "A brass bell with a green cord", references: [] },
      headers: { origin }, maxRedirects: 0,
    });
    assert.equal(created.status(), 201);
    r.prop = (await created.json()).handle;
    assert(r.prop);
    const prop = button("@" + r.prop);
    await page.goto(origin + "/faceless/start/faceless.boat-hotels");
    await page.locator("h1").first().waitFor();
    await snap("starter");
    await page.goto(origin + "/faceless");
    const idea = page.getByLabel("Channel idea", { exact: true });
    const title = "Sea stories on a tidal coast " + Date.now().toString(36);
    await idea.fill(title);
    await page.reload();
    await page.waitForFunction((title) => [...document.querySelectorAll("textarea")].some((el) => el.value === title), title);
    await snap("home");
    await button("Next").click();
    await page.waitForURL((url) => /^\/faceless\/[\w-]+\/new$/.test(url.pathname));
    r.channel = new URL(page.url()).pathname.split("/")[2];
    await page.getByLabel("Or write your own").fill("A day on the river");
    await snap("topic");
    await button("Next").click();
    await page.getByRole("radio", { name: "Use my script" }).click();
    await page.getByLabel("Your script", { exact: true }).fill(script);
    await prop.click();
    assert.equal(await prop.getAttribute("aria-pressed"), "true");
    await snap("script");
    await button("Split into scenes").click();
    await page.waitForURL((url) => url.pathname.startsWith("/faceless/" + r.channel + "/") && !url.pathname.endsWith("/new"));
    const episodePath = new URL(page.url()).pathname;
    const id = episodePath.split("/").pop();
    const api = "/api/faceless/episodes/" + id;
    const images = page.getByPlaceholder("What the picture shows");
    await images.nth(2).waitFor();
    const before = (await get(api)).episode;
    r.offline = before.script.offline;
    r.before = before.script.blocks.map((b) => b.narration);
    const changed = page.waitForResponse((res) => res.url() === origin + api && res.request().method() === "PATCH" && res.ok());
    await images.nth(1).fill(picture);
    await button("Move scene 2 up").click();
    await changed;
    await page.getByText("Saved", { exact: true }).first().waitFor();
    await page.reload();
    await images.first().waitFor();
    r.picture = await images.first().inputValue();
    const saved = (await get(api)).episode;
    r.savedChannel = saved.channelId;
    r.status = saved.status;
    r.after = saved.script.blocks.map((b) => b.narration);
    r.newEpisodeStyle = look(saved.settings);
    await snap("review");
    await page.goto(origin + "/faceless/" + r.channel);
    await page.locator('a[href="' + episodePath + '"]').first().waitFor();
    const channel = (await get("/api/faceless/channels/" + r.channel)).channel;
    r.channelStyle = look(channel.settings);
    r.cast = channel.settings.elements;
    await snap("channel");
    await page.goto(origin + "/faceless/" + r.channel + "/new");
    await page.getByLabel("Or write your own").fill("A second visit to the lighthouse");
    await button("Next").click();
    await prop.waitFor();
    await prop.scrollIntoViewIfNeeded();
    r.nextSelected = await prop.getAttribute("aria-pressed");
    await snap("next");
    await page.goto(origin + episodePath.slice(0, -4) + "gone");
    await page.getByText("This page isn’t here", { exact: true }).waitFor();
    await snap("missing");
    return r;
  } catch (err) {
    console.error((await page.locator("body").ariaSnapshot()).slice(0, 1750), r.errors);
    throw err;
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
    for (const [width, height] of sizes) proof[width] = await exercise(browser, origin, width, height);
    verify(proof);
    writeFileSync(report, JSON.stringify(proof, null, 2));
  } finally { await browser.close(); }
} else {
  assert.equal(process.argv.length, 2);
  verify(JSON.parse(readFileSync(report)));
}
console.log("Faceless offline script, scene edits, channel continuity, navigation and recovery passed at 390 and 1440.");
