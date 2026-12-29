// CHROMIUM_PATH=/path/to/chrome node scripts/check-account-screens.mjs PORT
// Run beside the production .next directory served by PORT. Check the private install's real gates,
// then render its public static HTML locally with synthetic read responses. No credentials or writes.
import assert from "node:assert/strict";
import { mkdir, readFile } from "node:fs/promises";
import { chromium } from "playwright-core";
import { evidence, widths } from "./studio-route-evidence.mjs";

const out = "coverage/studio-account";
const shots = ["unavailable", "login", "signup", "owner", "allow-error", "allow", "code-error", "code"];
const proof = await evidence(out, (item, width) => {
  assert.equal(item.redirect, "/profile");
  assert.deepEqual(item.gates, [404, 404]);
  assert.equal(item.signup, "1");
  assert.deepEqual(item.blank, [true, true, true, true]);
  assert.deepEqual(item.errors, []);
  assert.deepEqual(item.writes, []);
  for (const shot of shots) {
    const rect = item.cards[shot];
    assert.ok(rect.width >= 300 && rect.width <= 384 && rect.height > 80);
    assert.equal(Math.round(rect.x * 2 + rect.width), width);
  }
  return shots.map(id => width + "-" + id);
});
const port = process.argv[2];
assert.ok(/^\d+$/.test(port) && +port > 0 && +port < 65536);
const origin = "http://127.0.0.1:" + port;
const request = path => fetch(origin + path, { redirect: "manual" });
const me = await (await request("/api/auth/me")).json();
assert.ok(me.owner && !me.passwordSet && !me.publicSignup, "Use a private owner installation");
const login = await request("/login?next=%2Fprofile");
assert.ok([302, 307, 308].includes(login.status));
const redirect = new URL(login.headers.get("location"), origin).pathname;
assert.equal(redirect, "/profile");
const pages = ["/login", "/link/allow", "/link/code"];
const gates = [];
const html = new Map();
for (const path of pages) {
  if (path !== "/login") gates.push((await request(path)).status);
  html.set(path, await readFile(".next/server/app" + path + ".html"));
}
assert.deepEqual(gates, [404, 404]);
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ["--disable-background-networking"] });
try {
  for (const [width, height] of widths) {
    const page = await browser.newPage({ viewport: { width, height }, hasTouch: width === 390, reducedMotion: "reduce", serviceWorkers: "block" });
    const errors = [];
    const writes = [];
    const cards = {};
    const blank = [];
    let failed = true;
    let badReply = true;
    page.setDefaultTimeout(12000);
    page.on("pageerror", err => errors.push(err.message));
    await page.route("**/*", async route => {
      const req = route.request();
      const url = new URL(req.url());
      const path = url.pathname;
      if (!["GET", "HEAD"].includes(req.method())) {
        writes.push(path);
        return route.abort();
      }
      if (url.origin !== origin) return route.abort();
      if (req.resourceType() === "document" && html.has(path)) return route.fulfill({ contentType: "text/html", body: html.get(path) });
      if (path === "/api/auth/me") return route.fulfill(failed
        ? { status: 503, json: { error: "Unavailable" } }
        : { json: { publicSignup: true, owner: false, signedIn: false, oauth: [] } });
      if (path === "/api/status") return route.fulfill({ json: {} });
      if (path === "/link/allow/check") {
        const code = url.searchParams.get("page") === "code";
        if (badReply) return route.fulfill(code
          ? { status: 503, json: { ok: true, kind: "code" } }
          : { json: { ok: true, kind: "app", library: true } });
        return route.fulfill({ json: code ? { ok: true, kind: "code", email: "viewer@example.invalid" } : { ok: false, problem: "owner" } });
      }
      // Account mode switches change only the query. Reuse the production RSC for that page without a live session.
      if (path === "/login" && req.headers().rsc === "1") {
        return route.fulfill({ contentType: "text/x-component", body: await readFile(".next/server/app/login.rsc") });
      }
      if (!path.startsWith("/_next/") && !path.startsWith("/brand/")) return route.abort();
      return route.continue();
    });
    const button = name => page.getByRole("button", { name, exact: true });
    const capture = async id => {
      await page.evaluate(() => document.fonts.ready);
      const card = page.locator("main > form:visible, main > div:visible").first();
      await card.waitFor();
      await page.screenshot({ path: out + "/" + width + "-" + id + ".png", animations: "disabled" });
      cards[id] = await card.boundingBox();
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
    };
    const empty = async field => {
      await field.waitFor();
      const clear = await field.inputValue() === "" && await page.locator('button[type="submit"]').isDisabled();
      assert.ok(clear);
      blank.push(clear);
    };
    const password = page.locator("#login-password");
    const retry = button("Try again");
    await page.goto(origin + "/login", { waitUntil: "domcontentloaded" });
    await retry.waitFor();
    assert.equal(await password.count(), 0);
    await capture("unavailable");
    failed = false;
    await retry.click();
    await empty(password);
    await capture("login");
    await button("Show password").click();
    assert.equal(await password.getAttribute("type"), "text");
    await button("Hide password").click();
    assert.equal(await password.getAttribute("type"), "password");
    await button("Create a free account").click();
    await page.waitForURL(origin + "/login?signup=1");
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.getByRole("heading", { name: "Create your free account" }).waitFor();
    const signup = new URL(page.url()).searchParams.get("signup");
    await empty(password);
    await capture("signup");
    await button("Log in").click();
    await page.waitForURL(origin + "/login");
    await page.goto(origin + "/login?owner=1", { waitUntil: "domcontentloaded" });
    await empty(password);
    assert.equal(await page.locator("#login-email").count(), 0);
    await capture("owner");
    for (const slug of ["allow", "code"]) {
      badReply = true;
      await page.goto(origin + "/link/" + slug, { waitUntil: "domcontentloaded" });
      await retry.waitFor();
      assert.equal(await button("Allow").count(), 0);
      assert.equal(await page.locator("#link-code").count(), 0);
      await capture(slug + "-error");
      badReply = false;
      await retry.click();
      if (slug === "allow") {
        await button("Sign in with an account").waitFor();
        assert.equal(await button("Allow").count(), 0);
      } else {
        await empty(page.locator("#link-code"));
        await page.locator("[data-link-caution]").waitFor();
      }
      await capture(slug);
      await page.reload({ waitUntil: "domcontentloaded" });
      await (slug === "allow" ? button("Sign in with an account") : page.locator("#link-code")).waitFor();
    }
    await proof.record(width, { redirect, gates, cards, signup, blank, errors, writes });
    await page.close();
  }
} finally {
  await browser.close();
}
await proof.save();
