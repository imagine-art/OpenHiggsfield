// Against an isolated, disposable owner studio only. Creates a pixel board and a blank board
// per width. Blocks all external connections and all model submissions.
// node scripts/check-canvas-views.mjs --run PORT (no arguments checks saved evidence)
import assert from "node:assert/strict";
import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "playwright-core";

const [mode, port, ...extra] = process.argv.slice(2);
const output = name => join(process.env.CANVAS_EVIDENCE || "coverage/canvas-views", name);
const origin = "http://127.0.0.1:" + port;
const widths = [1440, 390];
const projects = ["pixel-film", "motion-postcard", "compare-image", "product-angles", "lookbook", "table-film", "script-film", "clips-film"];
const views = ["boards", "guide", "project", "templates", "search", "start", "editor", "reopened", "found", "blank", "missing-draft", "missing-saved"];

async function verify() {
  const proof = JSON.parse(await readFile(output("views.json"), "utf8"));
  for (const width of widths) {
    const check = proof[width];
    assert.deepEqual(check.templates, projects);
    assert.equal(check.faq, 5);
    assert.equal(check.jobs, 0);
    assert.equal(check.reopened, check.title);
    assert.equal(check.title, "Sunrise " + width);
    assert.equal(check.edges, 4);
    assert.equal(check.missingDraft, true);
    assert.equal(check.missingSaved, true);
    assert.equal(check.navigation.width, width === 390 ? 358 : 1184);
    assert.ok(Math.abs(check.navigation.top - (width === 390 ? 386 : 402)) < 12);
    assert.ok(Math.abs(check.guide.top - (width === 390 ? 100 : 164)) < 12);
    assert.equal(check.guide.fontSize, width === 390 ? 32 : 48);
    for (const name of views) assert.ok((await stat(output(width + "-" + name + ".png"))).size > 1000);
  }
  console.log(JSON.stringify(proof));
}

async function exercise(browser, width) {
  const phone = width === 390;
  const page = await browser.newPage({ viewport: { width, height: phone ? 844 : 960 }, serviceWorkers: "block" });
  page.setDefaultTimeout(18000);
  const errors = [];
  let jobs = 0;
  const outputShot = name => output(width + "-" + name + ".png");
  const shot = async name => {
    await page.evaluate(() => document.fonts.ready);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "Horizontal overflow on " + name);
    await page.screenshot({ path: outputShot(name), animations: "disabled" });
  };
  const measure = locator => locator.evaluate(el => {
    const box = el.getBoundingClientRect();
    return { width: Math.round(box.width), height: Math.round(box.height), top: Math.round(box.top), left: Math.round(box.left), fontSize: parseFloat(getComputedStyle(el).fontSize) };
  });
  const button = name => page.getByRole("button", { name, exact: true });
  const link = name => page.getByRole("link", { name, exact: true });
  const heading = name => page.getByRole("heading", { name, exact: true });
  const goto = path => page.goto(origin + path, { waitUntil: "domcontentloaded", timeout: 60000 });
  const creating = () => page.waitForResponse(r => r.url() === origin + "/api/canvases" && r.request().method() === "POST");
  const nav = page.getByRole("navigation", { name: "Canvas views" });
  page.on("pageerror", err => errors.push(err.message));
  await page.context().route("**/*", route => {
    const req = route.request();
    const url = new URL(req.url());
    if (url.origin !== origin) return route.abort();
    if (req.method() === "POST" && (url.pathname.includes("/run") || url.pathname.includes("/generations"))) {
      jobs++;
      return route.abort();
    }
    return route.continue();
  });
  try {
    await goto("/canvas");
    await button("New canvas").waitFor();
    await nav.waitFor();
    await page.waitForTimeout(350);
    const navigation = await measure(nav);
    const banner = await measure(heading("Canvas"));
    await shot("boards");
    await nav.getByRole("link", { name: "Guide" }).click();
    await page.waitForURL(origin + "/canvas-intro");
    await link("Open Canvas").waitFor();
    await page.evaluate(() => document.fonts.ready);
    const guide = await measure(page.locator("#canvas-guide"));
    await shot("guide");
    const templates = [];
    const selector = page.getByRole("group", { name: "Project examples" }).getByRole("button");
    assert.equal(await selector.count(), projects.length);
    for (let i = 0; i < projects.length; i++) {
      await selector.nth(i).click();
      const sample = page.locator("[data-canvas-example]");
      assert.equal(await sample.getAttribute("data-canvas-example"), projects[i]);
      assert.equal(await sample.getByRole("link").getAttribute("href"), "/canvas/start/" + projects[i]);
      templates.push(projects[i]);
      if (i === 0) {
        await sample.scrollIntoViewIfNeeded();
        await shot("project");
      }
    }
    const questions = page.locator('section[aria-labelledby="canvas-questions"] details');
    const faq = await questions.count();
    for (const q of await questions.all()) {
      await q.locator("summary").click();
      await q.locator("p").waitFor();
      await q.locator("summary").click();
    }
    await link("Open Canvas").click();
    await nav.getByRole("link", { name: "Templates", exact: true }).click();
    await page.waitForURL(origin + "/canvas?tab=templates");
    await heading("Effect films").waitFor();
    await page.waitForTimeout(350);
    await shot("templates");
    await nav.getByRole("button", { name: "Find a board or template" }).click();
    const search = page.getByLabel("Search templates", { exact: true });
    await search.fill("not-a-project-239412");
    await page.getByText(/No matching templates/).waitFor();
    await search.fill("Pixel art film");
    const selected = page.locator('#templates article a[href="/canvas/start/pixel-film"]');
    await selected.waitFor();
    assert.equal(await page.locator("#templates article").count(), 1);
    await shot("search");
    await selected.click();
    await page.waitForURL(origin + "/canvas/start/pixel-film");
    await heading("Pixel art film").waitFor();
    await button("Use template").waitFor();
    await shot("start");
    const [made] = await Promise.all([creating(), button("Use template").click()]);
    assert.equal(made.status(), 201);
    const { id } = await made.json();
    await page.waitForURL(origin + "/canvas/" + id);
    await button("Run all").waitFor();
    await page.waitForTimeout(500);
    await shot("editor");
    const openInputs = async () => {
      if (phone) await page.getByRole("tab", { name: "Nodes" }).click();
      const field = page.getByTestId((phone ? "canvas-card-" : "canvas-node-") + "title").getByLabel("Text of Title");
      await field.waitFor();
      return field;
    };
    const title = "Sunrise " + width;
    const field = await openInputs();
    const saved = page.waitForResponse(r => r.url() === origin + "/api/canvases/" + id && r.request().method() === "PATCH" && r.request().postData()?.includes(title));
    await field.fill(title);
    assert.ok((await saved).ok());
    await page.reload({ waitUntil: "domcontentloaded" });
    await button("Run all").waitFor();
    const restored = await openInputs();
    const reopened = await restored.inputValue();
    assert.equal(reopened, title);
    await restored.scrollIntoViewIfNeeded();
    await shot("reopened");
    const board = await (await page.request.get(origin + "/api/canvases/" + id)).json();
    const graph = board.canvas.pages[0].graph;
    assert.equal(graph.nodes.find(n => n.id === "title").data.text, title);
    assert.equal(graph.edges.length, 4);
    await link("All canvases").click();
    await button("New canvas").waitFor();
    await nav.getByRole("button", { name: "Find a board or template" }).click();
    const filter = page.getByLabel("Search canvases", { exact: true });
    await filter.fill("no-board-239412");
    await page.getByText(/No canvas called/).waitFor();
    await filter.fill(board.canvas.name);
    await page.locator('article a[href="/canvas/' + id + '"]').waitFor();
    await shot("found");
    await filter.press("Escape");
    await nav.getByRole("button", { name: "Find a board or template" }).waitFor();
    const [blank] = await Promise.all([creating(), goto("/canvas/try/blank")]);
    const blankBoard = await blank.json();
    assert.equal(blank.status(), 201);
    await page.waitForURL(origin + "/canvas/" + blankBoard.id);
    await page.getByLabel("Canvas name").waitFor();
    assert.equal(blankBoard.pages[0].graph.nodes.length, 0);
    await shot("blank");
    await goto("/canvas/draft/unavailable-review-board");
    await page.getByText(/This board isn’t in this browser/).waitFor();
    await shot("missing-draft");
    await goto("/canvas/saved/unavailable-review-board");
    await page.getByText(/This canvas isn’t here/).waitFor();
    await shot("missing-saved");
    assert.deepEqual(errors, []);
    return { navigation, banner, guide, templates, faq, jobs, title, reopened, edges: graph.edges.length, missingDraft: true, missingSaved: true };
  } catch (err) {
    await page.screenshot({ path: outputShot("failure") }).catch(() => {});
    console.error(errors, page.url(), (await page.locator("body").innerText().catch(() => "")).slice(-940));
    throw err;
  } finally {
    await page.close();
  }
}

if (mode) {
  assert.ok(mode === "--run" && /^\d+$/.test(port) && Number(port) > 0 && Number(port) < 65536 && !extra.length);
  const status = await (await fetch(origin + "/api/status", { redirect: "error" })).json();
  assert.ok(!status.pool && !status.remote && !status.ownerGpu && !status.viewer, "Use an isolated local owner installation.");
  await mkdir(output(""), { recursive: true });
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ["--disable-background-networking"] });
  try {
    const evidence = {};
    for (const width of widths) evidence[width] = await exercise(browser, width);
    await writeFile(output("views.json"), JSON.stringify(evidence, null, 2) + "\n");
  } finally {
    await browser.close();
  }
}
await verify();
