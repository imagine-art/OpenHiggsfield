// Launch routes, navigation, installed skills, draft transfer and local tool discovery.
// No tool calls, chats, uploads, paid work or external requests.
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { chromium } from "playwright-core";
import { disposableStudio } from "./disposable-studio.mjs";
import { evidence, widths } from "./studio-route-evidence.mjs";

const out = "coverage/agent-directory";
const scenes = ["chat-intro", "draft", "supercomputer-intro", "start", "supercomputer", "apps", "no-app", "games", "skills", "skill", "mcp", "retry", "tools", "advanced"];
const proof = await evidence(out, (f, width) => {
  assert.deepEqual(f.errors, []);
  assert.deepEqual(f.scenes, scenes);
  assert.deepEqual(f.methods, ["initialize", "initialize", "tools/list"]);
  assert.ok(f.draft && f.draft.length > 25 && f.draft === f.opened);
  assert.equal(f.redirect, "/supercomputer");
  assert.equal(f.games, 2);
  assert.ok(f.apps >= 8 && f.skills > 0 && f.instructions && f.cleared && f.sameOrigin);
  assert.ok(f.total > 4 && f.filtered < f.total && f.filtered >= 1);
  for (const scene of ["chat-intro", "supercomputer-intro", "start", "games", "mcp"]) {
    const [left, top, size] = f.bounds[scene][0];
    assert.ok(left >= 0 && top < 580 && size > 190 && left + size <= width + 1);
  }
  return scenes.map(s => width + "-" + s);
});
const { origin } = await disposableStudio();
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ["--disable-background-networking"] });
try {
  for (const [width, height] of widths) {
    const page = await browser.newPage({ viewport: { width, height }, hasTouch: width === 390, reducedMotion: "reduce", serviceWorkers: "block" });
    page.setDefaultTimeout(11000);
    const f = { errors: [], methods: [], scenes: [], bounds: {} };
    page.on("pageerror", err => f.errors.push(err.name));
    await page.route("**/*", route => {
      const req = route.request(), url = new URL(req.url());
      if (url.origin !== origin) return route.abort();
      if (["GET", "HEAD"].includes(req.method())) return route.continue();
      if (req.method() === "POST" && url.pathname === "/api/mcp") {
        const body = req.postDataJSON();
        if (["initialize", "tools/list"].includes(body.method)) {
          f.methods.push(body.method);
          if (f.methods.length === 1) return route.fulfill({ status: 503, json: {} });
          return route.continue();
        }
      }
      if (/mcp|generations|voice|chat|assist/.test(url.pathname)) f.errors.push("Unexpected write");
      return route.fulfill({ status: 403, json: { error: "No writes" } });
    });
    const capture = async scene => {
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(230);
      f.bounds[scene] = await page.evaluate(() => [...document.querySelectorAll(":is(main,[role=main]) h1, :is(main,[role=main]) form, :is(main,[role=main]) section")].slice(0, 5).map(el => {
        const { left, top, width, height } = el.getBoundingClientRect();
        return [left, top, width, height, parseFloat(getComputedStyle(el).fontSize)].map(Math.round);
      }));
      await page.screenshot({ path: out + "/" + width + "-" + scene + ".png", animations: "disabled" });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width, scene);
      f.scenes.push(scene);
      console.log(width, scene);
    };
    const open = async path => {
      const response = await page.goto(origin + path, { waitUntil: "load" });
      assert.equal(response.status(), 200);
      await page.locator(":is(main,[role=main]) h1").first().waitFor();
    };
    const button = name => page.getByRole("button", { name, exact: true });
    const prompt = page.getByRole("textbox", { name: "Project brief" });
    const collection = page.getByRole("region", { name: "Collection" });
    const cards = collection.getByRole("article");
    try {
      await open("/chat-intro");
      await capture("chat-intro");
      await button("One still").click();
      f.draft = await prompt.inputValue();
      await button("Continue to draft").click();
      await page.waitForURL(u => u.pathname === "/chat/make");
      const message = page.locator("textarea[aria-label=Message]");
      await page.waitForFunction(text => document.querySelector("textarea[aria-label=Message]")?.value === text, f.draft);
      f.opened = await message.inputValue();
      await capture("draft");
      await open("/supercomputer-intro");
      await prompt.fill("A view with a blue planet");
      await capture("supercomputer-intro");
      await open("/start/agent");
      await page.waitForURL(u => u.pathname === "/supercomputer");
      f.redirect = new URL(page.url()).pathname;
      await capture("start");
      await open("/supercomputer");
      await button("A short film").click();
      await capture("supercomputer");
      await page.locator(":is(main,[role=main]) section a[href$='/marketplace/apps']").click();
      await cards.first().waitFor();
      f.apps = await cards.count();
      await capture("apps");
      await page.getByRole("searchbox").fill("no such collection ".repeat(10));
      await button("Clear search").waitFor();
      await capture("no-app");
      await button("Clear search").click();
      assert.equal(await cards.count(), f.apps);
      await open("/supercomputer/marketplace/games");
      f.games = await cards.locator('a[href^="/playable?game="]').count();
      await capture("games");
      await open("/supercomputer/marketplace/skills");
      await cards.first().waitFor();
      f.skills = await cards.count();
      await capture("skills");
      const link = cards.locator('a[href^="/chat/skills?skill="]').first();
      const skill = new URL(await link.getAttribute("href"), origin).searchParams.get("skill");
      await link.click();
      await page.waitForURL(u => u.pathname === "/chat/skills" && u.searchParams.get("skill") === skill);
      await page.getByRole("dialog").getByText("/" + skill + " ·").first().waitFor();
      f.instructions = true;
      await capture("skill");
      await open("/mcp");
      await button("Find tools").waitFor();
      await capture("mcp");
      await button("Find tools").click();
      await button("Retry discovery").waitFor();
      await capture("retry");
      await button("Retry discovery").click();
      const tools = page.locator(":is(main,[role=main]) section ul li");
      await tools.first().waitFor();
      f.total = await tools.count();
      await page.getByRole("searchbox", { name: "Search tools" }).fill("estimate");
      f.filtered = await tools.count();
      await capture("tools");
      await button("Clear results").click();
      f.cleared = await button("Find tools").isVisible() && !(await tools.count());
      await page.getByText("Advanced connection settings", { exact: true }).click();
      await button("JSON setup").click();
      const config = JSON.parse(await page.locator(":is(main,[role=main]) pre").innerText());
      f.sameOrigin = config.mcpServers.studio.url === origin + "/api/mcp";
      await capture("advanced");
      await proof.record(width, f);
    } catch (error) {
      await page.screenshot({ path: out + "/failure.png", animations: "disabled" }).catch(() => {});
      console.warn("Failed at", width, f);
      throw error;
    } finally { await page.close(); }
  }
  await proof.save();
} finally { await browser.close(); }
