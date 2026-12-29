// Three isolated browser contexts on one disposable local owner studio. No model runs.
// CHROMIUM_PATH=/path/to/chrome node scripts/check-canvas-room.mjs [port]
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "playwright-core";

const port = process.argv[2] ?? "3000";
assert.match(port, /^\d+$/);
const origin = "http://127.0.0.1:" + port;
const evidence = process.env.CANVAS_EVIDENCE;
if (evidence) await mkdir(evidence, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
const errors = [];
async function windowFor(width) {
  const page = await browser.newPage({ viewport: { width, height: width < 500 ? 844 : 980 } });
  page.setDefaultTimeout(25000);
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
  return page;
}
const shot = async (page, name) => {
  // Invitation fragments, session credentials and active invite links must stay out of evidence.
  if (evidence) await page.screenshot({ path: join(evidence, name + ".png"), mask: [page.getByLabel("Invitation link")] });
};
const button = (p, name) => p.getByRole("button", { name, exact: typeof name === "string" });
const room = p => button(p, /^Room ·/);
const title = p => p.getByTestId("canvas-node-title").getByRole("textbox", { name: "Text of Title" });
async function waitTitle(page, value) {
  await page.waitForFunction(v => document.querySelector('[data-testid="canvas-node-title"] textarea')?.value === v, value);
}

const host = await windowFor(1440);
const editor = await windowFor(1440);
const viewer = await windowFor(390);
const invite = async (role, page, who) => {
  await room(host).click();
  const dialog = host.getByRole("dialog");
  const input = dialog.getByLabel("Invitation link");
  const old = await input.count() ? await input.inputValue() : "";
  await button(host, "Invite " + role).click();
  await host.waitForFunction(old => {
    const link = document.querySelector('input[aria-label="Invitation link"]')?.value;
    return link && link !== old;
  }, old);
  const href = await input.inputValue();
  assert.ok(href.startsWith(origin + "/canvas/room#invite="));
  await host.keyboard.press("Escape");
  await page.goto(href);
  await page.getByLabel("Display name").fill(who);
  await button(page, "Join room").click();
  await page.waitForURL(/\/canvas\/room#room=[A-Za-z0-9_-]+$/);
  await room(page).waitFor();
};
try {
  await host.goto(origin + "/canvas/start/motion-postcard");
  const [created] = await Promise.all([
    host.waitForResponse(r => r.url() === origin + "/api/canvases" && r.request().method() === "POST"),
    button(host, "Use template").click(),
  ]);
  const source = await created.json();
  await button(host, "Share canvas").click();
  await button(host, "Open room").click();
  await room(host).waitFor();
  await invite("editor", editor, "Mira");
  assert.equal(await title(editor).inputValue(), "Lisbon");
  await title(editor).fill("Golden hour");
  await waitTitle(host, "Golden hour");
  await shot(host, "synchronized");
  await invite("viewer", viewer, "Sol");
  await viewer.getByText("Golden hour", { exact: true }).waitFor();
  assert.equal(await viewer.locator("textarea").count(), 0);
  await shot(viewer, "phone-viewer");
  await room(host).click();
  await host.getByLabel("Revision", { exact: true }).selectOption("1");
  await button(host, "Restore").click();
  await waitTitle(editor, "Lisbon");
  await viewer.getByText("Lisbon", { exact: true }).waitFor();
  await room(host).click();
  await button(host, "Revoke Mira").click();
  await editor.getByText(/Your access ended/).waitFor();
  await shot(host, "access");
  await shot(editor, "revoked");
  await button(host, "Close room").click();
  await button(host, "Confirm close").click();
  await host.getByText(/Room closed/).waitFor();
  await viewer.getByText(/Your access ended/).waitFor();
  const original = await (await fetch(origin + "/api/canvases/" + source.id, { redirect: "error" })).json();
  assert.deepEqual(original.canvas.pages[0].graph.nodes, source.pages[0].graph.nodes);
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ original: source.id, browsers: 3, synchronized: true, viewerReadOnly: true, restored: true, revoked: true, closed: true, privateBoardPreserved: true }));
} catch (err) {
  await shot(host, "failure").catch(() => {});
  console.error(errors);
  throw err;
} finally {
  await browser.close();
}
