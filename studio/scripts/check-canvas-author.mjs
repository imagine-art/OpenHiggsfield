// A disposable local owner installation only. Creates two boards and never runs a model.
// CHROMIUM_PATH=/path/to/chrome node scripts/check-canvas-author.mjs [port]
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "playwright-core";

const port = process.argv[2] ?? "3000";
assert.match(port, /^\d+$/);
const origin = "http://127.0.0.1:" + port;
const evidence = process.env.CANVAS_EVIDENCE;
if (evidence) await mkdir(evidence, { recursive: true });
const errors = [];
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
page.setDefaultTimeout(15000);
page.on("pageerror", err => errors.push(err.message));
await page.route("**/*", route => {
  const req = route.request();
  const url = new URL(req.url());
  if (url.origin !== origin) return route.abort();
  if (req.method() === "POST" && (url.pathname.includes("/run") || url.pathname.includes("/generations"))) {
    errors.push("Unexpected generation");
    return route.abort();
  }
  return route.continue();
});

const screenshot = async name => {
  if (evidence) await page.screenshot({ path: join(evidence, name + ".png") });
};
const button = name => page.getByRole("button", { name, exact: true });
const menu = name => page.getByRole("menuitem", { name });
const node = id => page.getByTestId("canvas-node-" + id);
const handle = (id, name) => node(id).locator('[data-handleid="' + name + '"]');
const title = node("title").getByRole("textbox", { name: "Text of Title" });
const edge = id => page.locator('.react-flow__edge[data-id="' + id + '"]');
const wire = (graph, from, to, port) => graph.edges.find(e => e.source === from && e.target === to && e.targetHandle === port);
const center = async el => {
  await el.waitFor({ state: "attached" });
  const b = await el.boundingBox();
  assert.ok(b, "Expected visible wire control " + el);
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
};
async function drag(a, b) {
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move(b.x, b.y, { steps: 22 });
  await page.waitForTimeout(120);
  await page.mouse.up();
}
async function read(id) {
  const response = await fetch(origin + "/api/canvases/" + id, { redirect: "error" });
  assert.equal(response.status, 200);
  const { canvas } = await response.json();
  return canvas.pages[0].graph;
}
async function saved(id, check, message) {
  const until = Date.now() + 8500;
  do {
    const graph = await read(id);
    if (check(graph)) return graph;
    await page.waitForTimeout(220);
  } while (Date.now() < until);
  throw new Error(message);
}
try {
  await page.goto(origin + "/canvas/start/motion-postcard", { timeout: 60000 });
  const [created] = await Promise.all([
    page.waitForResponse(r => r.url() === origin + "/api/canvases" && r.request().method() === "POST"),
    button("Use template").click(),
  ]);
  assert.equal(created.status(), 201);
  const { id } = await created.json();
  await page.waitForURL(origin + "/canvas/" + id);
  await title.waitFor();
  await page.waitForTimeout(500);
  const name = "Wire checks " + id;
  await page.getByLabel("Canvas name").fill(name);
  await page.getByLabel("Canvas name").press("Enter");
  await title.fill("Before sunrise");
  const start = await center(node("title").locator(":scope > div").first());
  await drag(start, { x: start.x + 47, y: start.y + 18 });
  const moved = g => g.nodes.find(n => n.id === "title");
  const edited = await saved(id, g => moved(g).data.text === "Before sunrise" && moved(g).position.x !== 380, "Moving the title did not persist");
  assert.ok(moved(edited).position.y > 0);
  await button("Actions for Title").click();
  await menu("Disconnect").hover();
  await menu(/Animated titles · Text/).click();
  await saved(id, g => !wire(g, "title", "titles", "prompt"), "Disconnect did not persist");
  // A text wire is incompatible with a picture input. The existing picture wire must stay intact.
  await drag(await center(handle("title", "out")), await center(handle("titles", "images")));
  await page.waitForTimeout(850);
  const badDrop = await read(id);
  assert.equal(badDrop.edges.length, 3);
  assert.ok(wire(badDrop, "still", "titles", "images"));
  assert.ok(!wire(badDrop, "title", "titles", "images"));
  await page.keyboard.press("Escape");
  await drag(await center(handle("title", "out")), await center(handle("titles", "prompt")));
  const joined = await saved(id, g => wire(g, "title", "titles", "prompt"), "Could not join the title");
  const wired = wire(joined, "title", "titles", "prompt");
  await edge(wired.id).locator(".react-flow__edge-interaction").hover({ force: true });
  const anchor = edge(wired.id).locator(".react-flow__edgeupdater-target");
  await drag(await center(anchor), await center(handle("still", "prompt")));
  const reconnected = await saved(id, g => wire(g, "title", "still", "prompt"), "Reconnecting a wire failed");
  assert.equal(wire(reconnected, "title", "still", "prompt").id, wired.id);
  assert.ok(!wire(reconnected, "title", "titles", "prompt"));
  await screenshot("reconnected");
  await page.keyboard.press("Control+z");
  const undone = await saved(id, g => wire(g, "title", "titles", "prompt"), "Undo did not restore the original ports");
  assert.deepEqual(undone.edges, joined.edges);
  await page.reload();
  await title.waitFor();
  assert.equal(await title.inputValue(), "Before sunrise");
  const reopened = await read(id);
  assert.deepEqual(reopened.nodes, joined.nodes);
  assert.deepEqual(reopened.edges, joined.edges);
  await screenshot("reopened");
  await page.getByRole("link", { name: "All canvases" }).click();
  await button("Actions for " + name).click();
  const [duplicated] = await Promise.all([
    page.waitForResponse(r => r.url() === origin + "/api/canvases/" + id + "/duplicate"),
    menu("Duplicate").click(),
  ]);
  assert.ok(duplicated.ok());
  const copy = await duplicated.json();
  assert.notEqual(copy.id, id);
  assert.deepEqual(copy.pages[0].graph.nodes, reopened.nodes);
  assert.deepEqual(copy.pages[0].graph.edges, reopened.edges);
  await page.locator('article a[href="/canvas/' + copy.id + '"]:visible').first().click();
  await title.fill("Independent copy");
  await saved(copy.id, g => moved(g).data.text === "Independent copy", "The duplicate could not be edited");
  assert.equal(moved(await read(id)).data.text, "Before sunrise");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("tab", { name: "Nodes" }).click();
  const phoneText = page.getByTestId("canvas-card-title").getByLabel("Text of Title");
  assert.equal(await phoneText.inputValue(), "Independent copy");
  await phoneText.fill("At dusk");
  await saved(copy.id, g => moved(g).data.text === "At dusk", "A phone edit did not persist");
  await screenshot("phone-copy");
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ board: id, copy: copy.id, position: moved(reopened).position, joined: true, rejectedInvalidPort: true, reconnected: true, undo: true, reopened: true, independentCopy: true, phone: true }));
} catch (err) {
  await screenshot("failure").catch(() => {});
  console.error(errors);
  throw err;
} finally {
  await browser.close();
}
