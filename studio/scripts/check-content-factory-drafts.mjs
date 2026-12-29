import assert from "node:assert/strict";
import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "playwright-core";

const [command, port, ...extra] = process.argv.slice(2);
const origin = "http://127.0.0.1:" + port;
const widths = [1440, 390];
const output = (file) => join(process.env.FACTORY_REVIEW || "coverage/content-factory-review", file);
const screens = [
  "home", "list-error", "invalid", "preset", "starter-1", "starter-2", "starter-3",
  "settings", "first-refresh", "editing", "write-error", "saved", "read-error", "restored", "detail-error", "detail", "returned", "missing",
];
const templates = [
  ["cf.underwater-fashion-week", "What if Paris fashion week was held underwater?"],
  ["cf.narcissus", "Narcissus retold as a modern supermodel"],
  ["cf.perfume-atelier", "A tiny perfume atelier inside a crystal bottle"],
];
const base = "/content-factory";
const series = "/api/content-factory/series";
const hook = "A brass lever swings and the miniature workshop wakes up.";
const prompt = "One day in a miniature clockmaker’s workshop.";
const validId = (s) => typeof s === "string" && /^[a-z0-9_-]{5,64}$/i.test(s);
const storedDraft = (id) => ({
  prompt, length: 120, episodes: 2, aspect: "16:9", genre: "history", animation: "frame-by-frame",
  review: true, presetId: "tiny-worlds", ...(id ? { seriesId: id } : {}),
});

async function exercise(browser, width) {
  const page = await browser.newPage({
    viewport: { width, height: width === 390 ? 844 : 960 }, serviceWorkers: "block", reducedMotion: "reduce",
  });
  const errors = [];
  const recovered = [];
  let block = "", creating = false, failedSave = false, saved = false, created = "";
  page.setDefaultTimeout(13000);
  page.on("pageerror", (e) => errors.push(e.message));
  await page.context().route("**/*", async (route) => {
    const req = route.request(), url = new URL(req.url()), path = url.pathname;
    if (url.origin !== origin) return route.abort();
    if (block && path === block && req.method() === "GET") return route.abort();
    if (["GET", "HEAD"].includes(req.method())) return route.continue();
    if (req.method() === "POST" && path === "/api/content-factory/estimate") return route.continue();
    if (creating && !created && req.method() === "POST" && path === series) {
      const form = req.postDataJSON();
      if (form.reference?.kind === "preset" && form.reference.presetId === "tiny-worlds" && form.engine === "open" && form.prompt === prompt) {
        creating = false;
        const response = await route.fetch({ maxRedirects: 0 });
        if (response.status() === 201) {
          const view = await response.json();
          if (validId(view.id) && !view.made && view.reference?.presetId === "tiny-worlds" && view.prompt === prompt) created = view.id;
        }
        return route.fulfill({ response });
      }
    }
    if (created && !saved && path === series + "/" + created && req.method() === "PATCH" && req.postDataJSON()?.brief?.hook === hook) {
      if (!failedSave) {
        failedSave = true;
        return route.abort();
      }
      saved = true;
      return route.continue();
    }
    if (/^\/api\/(content-factory|jobs|uploads|generations|starters|providers)/.test(path)) errors.push("Unexpected write " + path);
    return route.abort();
  });

  const shot = async (name) => {
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(320);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "Horizontal scroll on " + name);
    await page.screenshot({ path: output(width + "-" + name + ".png") });
  };
  const go = async (path) => {
    const r = await page.goto(origin + path, { waitUntil: "domcontentloaded" });
    assert.equal(r.status(), 200, path);
  };
  const reload = () => page.reload({ waitUntil: "domcontentloaded" });
  const button = (name) => page.getByRole("button", { name, exact: true });
  const outage = async (path, navigate, message, capture) => {
    block = path;
    await navigate();
    const card = page.getByRole("alert").filter({ hasText: message }).first();
    await card.scrollIntoViewIfNeeded();
    await shot(capture);
    block = "";
    await card.getByRole("button", { name: "Try again" }).click();
    await card.waitFor({ state: "hidden" });
    recovered.push(capture);
  };
  const field = page.getByRole("textbox", { name: /^Make a video about/ });
  const review = page.getByRole("switch", { name: "Review each script before it renders" });
  const combo = (name) => page.getByRole("combobox", { name, exact: true });
  const choose = async (name, option) => {
    await combo(name).click();
    await page.getByRole("option", { name: option }).click();
  };
  const checkDraft = async (id) => {
    await page.waitForFunction((text) => [...document.querySelectorAll("textarea")].some((e) => e.value === text), prompt);
    await review.waitFor();
    assert.equal(await field.inputValue(), prompt);
    assert.match(await combo("Length of each episode").innerText(), /2 min/);
    assert.match(await combo("Shape").innerText(), /16:9/);
    assert.match(await combo("Genre").innerText(), /History/);
    assert.match(await combo("Animation style").innerText(), /Frame by frame/);
    assert.equal(await review.getAttribute("aria-checked"), "true");
    assert.match(await page.getByRole("group", { name: "Episodes" }).innerText(), /2 episodes/);
    const data = await page.evaluate(() => JSON.parse(sessionStorage.getItem("fuobe:kept:content-factory") || "null"));
    assert.deepEqual(data, storedDraft(id));
  };

  try {
    await outage(series, () => go(base), "Your series could not be loaded", "list-error");
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
    await field.waitFor();
    await shot("home");
    const link = button("Link to a TikTok or Instagram post");
    await link.click();
    const invalid = page.getByLabel(/Link to a TikTok, Instagram reel/);
    await invalid.fill("http://localhost/example.mp4");
    await button("Use").click();
    await page.getByRole("alert").filter({ hasText: /Paste a public link/ }).waitFor();
    await shot("invalid");
    await link.click();
    await page.locator("#presets").scrollIntoViewIfNeeded();
    await shot("preset");
    for (const [index, [id, idea]] of templates.entries()) {
      await go(base + "/start/" + id);
      const use = page.getByRole("link", { name: "Use template", exact: true });
      await use.waitFor();
      await shot("starter-" + (index + 1));
      await use.click();
      await page.waitForURL((url) => url.pathname === base && !url.searchParams.has("starter"));
      await page.waitForFunction((text) => [...document.querySelectorAll("textarea")].some((e) => e.value === text), idea);
      assert.equal(await field.inputValue(), idea);
    }
    await field.fill(prompt);
    await choose("Length of each episode", /^2 min/);
    await choose("Shape", /Horizontal 16:9/);
    if (!await review.isVisible()) await page.getByRole("button", { name: /^Advanced/ }).click();
    await choose("Genre", /^History/);
    await choose("Animation style", /^Frame by frame/);
    await button("More episodes").click();
    await review.click();
    await shot("settings");
    await checkDraft(null);
    await reload();
    await checkDraft(null);
    await review.scrollIntoViewIfNeeded();
    await shot("first-refresh");
    const brief = page.getByRole("region", { name: "Style brief" });
    const action = (name) => brief.getByRole("button", { name, exact: true });
    if (await action("Show").isVisible()) await action("Show").click();
    await action("Edit").click();
    const hookInput = brief.getByLabel(/Hook \(first/);
    await hookInput.fill(hook);
    await shot("editing");
    creating = true;
    await Promise.all([
      page.waitForRequest((r) => r.method() === "PATCH" && new URL(r.url()).pathname === series + "/" + created),
      action("Save brief").click(),
    ]);
    await page.waitForTimeout(310);
    assert.ok(failedSave && validId(created));
    assert.equal(await hookInput.inputValue(), hook);
    await shot("write-error");
    const [response] = await Promise.all([
      page.waitForResponse((r) => r.request().method() === "PATCH" && new URL(r.url()).pathname === series + "/" + created),
      action("Save brief").click(),
    ]);
    assert.equal(response.status(), 200);
    assert.equal((await response.json()).brief.hook, hook);
    const savedHook = brief.getByText(hook, { exact: false });
    await savedHook.waitFor();
    await shot("saved");
    const detailPath = series + "/" + created;
    await outage(detailPath, reload, "Saved brief could not be loaded", "read-error");
    await savedHook.waitFor();
    await checkDraft(created);
    await shot("restored");
    await page.getByRole("link", { name: "Open saved brief" }).click();
    await page.waitForURL((url) => url.pathname === base + "/" + created);
    await page.getByRole("heading", { name: "Saved series brief" }).waitFor();
    // The detail route can reuse the tab’s fresh data. A reload forces the separate server read.
    await outage(detailPath, reload, "This series could not be loaded", "detail-error");
    await page.getByRole("heading", { name: "Saved series brief" }).waitFor();
    await savedHook.waitFor();
    await shot("detail");
    await page.getByRole("link", { name: "Open Content Factory" }).click();
    await savedHook.waitFor();
    await checkDraft(created);
    await shot("returned");
    const missing = await page.goto(origin + base + "/missing-series-qa", { waitUntil: "domcontentloaded" });
    assert.equal(missing.status(), 404);
    const back = page.getByRole("link", { name: "Back to Content Factory" });
    await back.waitFor();
    await shot("missing");
    await back.click();
    await checkDraft(created);
    assert.deepEqual(errors, []);
    return { recovered, templates: templates.map(([id]) => id), failedSave, saved, restored: true, missing: true, blockedLocalLink: true };
  } catch (error) {
    console.error(page.url(), errors, (await page.locator("body").innerText().catch(() => "")).slice(0, 740));
    await page.screenshot({ path: output(width + "-diagnostic.png") }).catch(() => {});
    throw error;
  } finally {
    if (created) {
      const url = origin + series + "/" + created;
      const current = await (await page.request.get(url, { maxRedirects: 0 })).json();
      assert.ok(!current.made && current.id === created && current.reference?.presetId === "tiny-worlds" && current.prompt === prompt);
      const res = await page.request.delete(url + "?draft=1", { maxRedirects: 0 });
      assert.equal(res.status(), 204);
    }
    await page.close();
  }
}

if (command) {
  assert.ok(command === "--run" && /^\d+$/.test(port) && Number(port) > 0 && Number(port) < 65536 && !extra.length);
  const status = await (await fetch(origin + "/api/status", { redirect: "error" })).json();
  assert.ok(!status.pool && !status.remote && !status.ownerGpu && !status.viewer, "Use a disposable owner copy.");
  await mkdir(output(""), { recursive: true });
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ["--disable-background-networking"] });
  try {
    const results = {};
    for (const width of widths) results[width] = await exercise(browser, width);
    await writeFile(output("checks.json"), JSON.stringify(results, null, 2) + "\n");
  } finally {
    await browser.close();
  }
}
const result = JSON.parse(await readFile(output("checks.json"), "utf8"));
for (const width of widths) {
  const row = result[width];
  assert.deepEqual(row.recovered, ["list-error", "read-error", "detail-error"]);
  assert.deepEqual(row.templates, templates.map(([id]) => id));
  assert.ok(row.saved && row.failedSave && row.restored && row.missing && row.blockedLocalLink);
  for (const shot of screens) assert.ok((await stat(output(width + "-" + shot + ".png"))).size > 10000);
}
console.log(JSON.stringify(result));
