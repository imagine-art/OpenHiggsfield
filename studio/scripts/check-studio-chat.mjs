// CHROMIUM_PATH=/path/to/chrome node scripts/check-studio-chat.mjs --disposable PORT
// Real local draft and list checks. All replies are intercepted before reaching the server.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdir } from "node:fs/promises";
import { chromium } from "playwright-core";
import { disposableStudio, stableDevelopmentPage } from "./disposable-studio.mjs";
import { evidence, widths } from "./studio-route-evidence.mjs";

const folder = "coverage/studio-chat";
const scenes = ["chat", "characters", "workshop", "write", "ideas", "make-tab", "thread-failure", "thread-restored", "external-reply", "cancelled", "starter", "make", "skills-failure", "skills", "skill", "memory", "project", "scheduled"];
const tabs = ["Characters", "Workshop", "Write", "Ideas", "Make", "Chat"];
const proof = await evidence(folder, (facts, width) => {
  assert.deepEqual(facts.kinds, tabs);
  assert.deepEqual(facts.scenes, scenes);
  assert.deepEqual(facts.errors, []);
  assert.deepEqual(facts.drafts, [true, true, true, true, true]);
  assert.ok(facts.skillsFailed && facts.skillRestored && facts.skills > 1);
  assert.deepEqual(facts.reviewed, [false, false, false, true]);
  assert.equal(facts.typedStarter, true);
  assert.equal(facts.project, "sources");
  assert.equal(facts.notesFiltered, true);
  assert.equal(facts.sent, 0);
  return scenes.map(scene => width + "-" + scene);
});
const { origin, local } = await disposableStudio();
await mkdir(folder, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ["--disable-background-networking"] });
try {
  for (const [width, height] of widths) {
    const page = await browser.newPage({ viewport: { width, height }, hasTouch: width === 390, reducedMotion: "reduce", serviceWorkers: "block" });
    await stableDevelopmentPage(page);
    page.setDefaultTimeout(18000);
    const stats = { kinds: [], scenes: [], drafts: [], errors: [], skillsFailed: false, reviewed: [] };
    const reviewId = randomUUID();
    const tag = randomUUID().slice(0, 8);
    const draft = "An unsent draft " + tag;
    let thread, project, note, failSkills = false;
    const visit = path => page.goto(origin + path, { waitUntil: "domcontentloaded" });
    const reload = () => page.reload({ waitUntil: "domcontentloaded" });
    const button = name => page.getByRole("button", { name, exact: true });
    const message = page.getByLabel("Message", { exact: true });
    const capture = async scene => {
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(200);
      await page.screenshot({ path: folder + "/" + width + "-" + scene + ".png", animations: "disabled" });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width, scene);
      stats.scenes.push(scene);
      console.log(width, scene);
    };
    page.on("pageerror", e => stats.errors.push(e.message.slice(0, 100)));
    const kept = async () => {
      await page.waitForFunction(text => document.querySelector('textarea[aria-label="Message"]')?.value === text, draft);
      stats.drafts.push(await message.inputValue() === draft);
    };
    try {
      const created = await local("/api/chat/threads", "POST", { kind: "chat" });
      assert.match(created.id, /^ct_[\w-]+$/);
      thread = created.id;
      const p = await local("/api/assist/projects", "POST", { name: "Desk " + tag });
      assert.match(p.id, /^[\w-]+$/);
      project = p.id;
      await page.route("**/*", async route => {
        const req = route.request(), url = new URL(req.url()), path = url.pathname;
        if (url.origin !== origin) return route.abort();
        if (["GET", "HEAD"].includes(req.method())) {
          if (failSkills && path === "/api/assist/skills") {
            stats.skillsFailed = true;
            return route.fulfill({ status: 503, json: { error: "Fixture unavailable." } });
          }
          return route.continue();
        }
        if (req.method() === "POST" && path === "/api/chat/threads/" + thread + "/reply" && req.postDataJSON().text === draft) {
          const receipt = req.headers()["x-fuobe-chat-review"];
          stats.reviewed.push(receipt === reviewId);
          if (!receipt && stats.reviewed.length > 1) {
            return route.fulfill({ status: 409, headers: { "x-fuobe-chat-review": "required" },
              json: { code: "chat-review", model: "example/offline-review", id: reviewId } });
          }
          return route.fulfill({ status: 503, json: { code: "failed", error: "Offline test. Your draft is safe." } });
        }
        if (/assist|generations|run|chat|providers|auth|settings/.test(path)) stats.errors.push("Unexpected write to " + path);
        return route.fulfill({ status: 403, json: { error: "Writes disabled" } });
      });
      await visit("/chat");
      const kind = page.getByRole("tablist", { name: "Kind of chat" });
      await button("Chat settings").waitFor();
      await message.fill(draft);
      await capture("chat");
      for (const name of tabs) {
        const tab = kind.getByRole("tab", { name, exact: true });
        await tab.click();
        await kind.getByRole("tab", { name, selected: true, exact: true }).waitFor();
        stats.kinds.push(name);
        if (name !== "Chat") await capture(name === "Make" ? "make-tab" : name.toLowerCase());
      }
      await kept();
      await visit("/chat/" + thread);
      await page.getByText("Free model", { exact: true }).first().waitFor();
      await message.fill(draft);
      await button("Send").click();
      await page.getByText("Offline test. Your draft is safe.").waitFor();
      await kept();
      await capture("thread-failure");
      await reload();
      await kept();
      await capture("thread-restored");
      await button("Send").click();
      const review = page.getByRole("alertdialog").filter({ hasText: "example/offline-review" });
      await review.waitFor();
      await capture("external-reply");
      await review.getByRole("button", { name: "Cancel" }).click();
      await page.getByText("Nothing was sent to OpenRouter.").waitFor();
      await kept();
      await capture("cancelled");
      await button("Send").click();
      await review.getByRole("button", { name: "Allow one reply" }).click();
      await page.getByText("Offline test. Your draft is safe.").waitFor();
      await kept();
      stats.sent = (await local("/api/chat/threads/" + thread)).messages.length;
      await visit("/chat/make/start/assist.jewel-campaign");
      const starter = page.getByRole("link", { name: "Use template", exact: true });
      await starter.waitFor();
      await capture("starter");
      await starter.click();
      await page.waitForURL(/\/chat\/make(?:\?|$)/);
      await page.waitForFunction(() => document.querySelector('textarea[aria-label="Message"]')?.value.includes("emerald"));
      stats.typedStarter = (await message.inputValue()).includes("animate");
      await capture("make");
      failSkills = true;
      await visit("/chat/skills");
      const failure = page.getByRole("alert").filter({ hasText: /load skills/ });
      await failure.waitFor();
      await capture("skills-failure");
      failSkills = false;
      await failure.getByRole("button", { name: "Try again" }).click();
      const search = page.getByLabel("Search skills", { exact: true });
      const cards = page.getByRole("tabpanel").locator("h2 button");
      await cards.first().waitFor();
      stats.skills = await cards.count();
      await search.fill("no-match-" + tag);
      await button("Clear the search").click();
      await cards.first().waitFor();
      stats.skillRestored = await cards.count() === stats.skills;
      await capture("skills");
      await cards.first().click();
      await page.getByRole("dialog").waitFor();
      await page.waitForURL(/\?skill=/);
      await reload();
      await page.getByRole("dialog").getByRole("heading").first().waitFor();
      await capture("skill");
      assert.equal((await local("/api/assist/memory?scope=personal")).items.length, 0);
      const temporary = await local("/api/assist/memory", "POST", { text: "Draft in ink " + tag, category: "Style", scope: "personal" });
      assert.match(temporary.id, /^[\w-]+$/);
      note = temporary.id;
      await visit("/chat/memory");
      const filter = page.getByRole("radiogroup", { name: "Category" }).getByRole("radio", { name: /Style/ });
      await filter.click();
      stats.notesFiltered = await filter.getAttribute("aria-checked") === "true";
      await capture("memory");
      await visit("/chat/projects/" + project);
      await page.getByRole("tab", { name: /Sources/ }).click();
      await page.waitForURL(/\?tab=sources/);
      await reload();
      await page.getByRole("tab", { name: /Sources/, selected: true }).waitFor();
      stats.project = new URL(page.url()).searchParams.get("tab");
      await capture("project");
      await visit("/chat/scheduled");
      await button(width === 390 ? "New" : "Schedule a task").first().click();
      await page.getByRole("dialog").getByRole("radiogroup", { name: "Repeat" }).waitFor();
      await capture("scheduled");
      await page.keyboard.press("Escape");
      await proof.record(width, stats);
    } catch (error) {
      console.error("On", new URL(page.url()).pathname, stats.errors);
      await page.screenshot({ path: ".git/chat-debug.png" }).catch(() => {});
      throw error;
    } finally {
      await page.close();
      if (note) await local("/api/assist/memory/" + note, "DELETE");
      if (thread) await local("/api/chat/threads/" + thread, "DELETE");
      if (project) await local("/api/assist/projects/" + project, "DELETE");
    }
  }
} finally { await browser.close(); }
await proof.save();
