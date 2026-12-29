// Local snapshots only, served on a disposable loopback database. Never sends links or writes to a hosted server.
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { chromium } from "playwright-core";
import { disposableStudio } from "./disposable-studio.mjs";
import { evidence, widths } from "./studio-route-evidence.mjs";

const out = "coverage/studio-chat-share";
const proof = await evidence(out, (item, width) => {
  assert.deepEqual(item.errors, []);
  assert.deepEqual(item.paths, [true, true]);
  assert.deepEqual(item.screens, ["conversation", "invitation", "replaced", "revoked", "new-chat"]);
  assert.equal(item.illustrated, true);
  assert.equal(item.privatePortrait, true);
  assert.equal(item.revokedPortrait, 404);
  assert.equal(item.indexing, false);
  assert.ok(item.readWidth > 300 && item.readWidth <= Math.min(760, width));
  return item.screens.map(name => width + "-" + name);
});
const { origin, local } = await disposableStudio();
const role = (await local("/api/chat/characters")).items.find(c => c.id === "sienna-vale" && c.builtIn && !c.mature);
assert.ok(role && role.greeting);
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ["--disable-background-networking"] });
try {
  for (const [width, height] of widths) {
    const page = await browser.newPage({ viewport: { width, height }, hasTouch: width === 390, reducedMotion: "reduce", serviceWorkers: "block" });
    page.setDefaultTimeout(11500);
    const facts = { errors: [], paths: [], screens: [] };
    const visit = path => page.goto(origin + path, { waitUntil: "domcontentloaded" });
    const capture = async name => {
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(160);
      await page.screenshot({ path: out + "/" + width + "-" + name + ".png", animations: "disabled" });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width, name);
      facts.screens.push(name);
      console.log(width, name);
    };
    page.on("pageerror", err => facts.errors.push(err.name));
    await page.route("**/*", route => {
      const req = route.request(), url = new URL(req.url());
      if (url.origin !== origin) return route.abort();
      if (["HEAD", "GET"].includes(req.method())) return route.continue();
      if (/chat|assist|generations/.test(url.pathname)) facts.errors.push("Unexpected write");
      return route.fulfill({ status: 403, json: { error: "No writes" } });
    });
    const t = await local("/api/chat/threads", "POST", { kind: "character", characterId: role.id });
    assert.match(t.id, /^ct_[\w-]+$/);
    const base = "/api/chat/threads/" + t.id;
    let active = false;
    try {
      assert.equal(t.messages.length, 1);
      assert.equal(t.messages[0].content, role.greeting);
      const issue = async () => {
        const copy = await local(base + "/share", "POST", { messageIds: [t.messages[0].id] });
        active = true;
        assert.match(copy.path, /^\/c\/[\w-]{32}$/);
        assert.equal(copy.snapshot.messages.length, 1);
        return copy;
      };
      const first = await issue();
      const head = page.getByRole("heading", { name: role.name, exact: true });
      const unavailable = page.getByRole("heading", { name: "This chat is unavailable" });
      await visit(first.path);
      await head.waitFor();
      await page.reload({ waitUntil: "domcontentloaded" });
      await head.waitFor();
      const avatar = page.locator("main img").first();
      await avatar.evaluate(el => el.decode());
      const pic = await fetch(origin + first.path + "/portrait", { redirect: "error" });
      facts.illustrated = pic.headers.get("content-type") === "image/svg+xml" && (await pic.text()).includes("<svg");
      facts.privatePortrait = !!pic.headers.get("cache-control")?.includes("no-store");
      facts.readWidth = (await page.locator("main").boundingBox()).width;
      facts.indexing = !(await page.locator('meta[name=robots]').evaluateAll(nodes => nodes.some(n => n.content.includes("noindex"))));
      const invitations = page.getByRole("link", { name: "Chat with " + role.name, exact: true });
      facts.paths = await invitations.evaluateAll((nodes, token) => nodes.map(n => n.getAttribute("href") === "/chat?from=" + token), first.token);
      await capture("conversation");
      await invitations.last().scrollIntoViewIfNeeded();
      await capture("invitation");
      const replacement = await issue();
      assert.notEqual(replacement.path, first.path);
      await visit(first.path);
      await unavailable.waitFor();
      await capture("replaced");
      await visit(replacement.path);
      await head.waitFor();
      await local(base + "/share", "DELETE");
      active = false;
      await page.reload({ waitUntil: "domcontentloaded" });
      await unavailable.waitFor();
      assert.equal(await head.count(), 0);
      facts.revokedPortrait = (await fetch(origin + replacement.path + "/portrait", { redirect: "error" })).status;
      await capture("revoked");
      await page.getByRole("link", { name: "Start a new chat" }).click();
      await page.waitForURL(origin + "/chat");
      await page.getByRole("tablist", { name: "Kind of chat" }).waitFor();
      await capture("new-chat");
      await proof.record(width, facts);
    } finally {
      await page.close();
      if (active) await local(base + "/share", "DELETE");
      await local(base, "DELETE");
    }
  }
} finally { await browser.close(); }
await proof.save();
