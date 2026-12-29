// CHROMIUM_PATH=/path/to/chrome node scripts/check-agent-approvals.mjs --disposable PORT
// Temporary project and offline memory schedule only. No configured credentials or media generation.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdir } from "node:fs/promises";
import { chromium } from "playwright-core";
import { evidence, widths } from "./studio-route-evidence.mjs";

const out = "coverage/studio-approvals";
const scenes = ["scheduled", "waiting", "skipped", "approved", "memory", "outputs-fixture", "assets"];
const proof = await evidence(out, (item, width) => {
  assert.deepEqual(item.answers, [false, true]);
  assert.deepEqual(item.states, ["waiting", "idle", "waiting", "idle"]);
  assert.deepEqual(item.errors, []);
  assert.equal(item.agent, "offline");
  assert.equal(item.memories, 1);
  assert.equal(item.projectOnly, true);
  assert.equal(item.distinct, true);
  assert.equal(item.output, "/library?open=review-fixture");
  assert.equal(item.tab, "assets");
  assert.equal(item.realJobs, 0);
  return scenes.map(name => width + "-" + name);
});
const [flag, port] = process.argv.slice(2);
assert.ok(flag === "--disposable" && /^\d+$/.test(port) && +port > 0 && +port < 65536);
const origin = "http://127.0.0.1:" + port;
async function local(path, method = "GET", body) {
  const response = await fetch(origin + path, { method, redirect: "error", headers: { origin, "content-type": "application/json" },
    body: body == null ? undefined : JSON.stringify(body) });
  assert.ok(response.ok, method + " " + path + " returned " + response.status);
  return response.status === 204 ? null : response.json();
}
const me = await local("/api/auth/me");
const settings = await local("/api/settings");
assert.ok(me.owner && !me.passwordSet && !me.publicSignup && !settings.settings.some(s => s.secret && s.isSet));
const valid = id => typeof id === "string" && /^[\w-]{4,80}$/.test(id);
const fixture = {
  id: "review-fixture", modelId: "fixture", modelName: "Example output", kind: "text", status: "succeeded", provider: "mock", op: "write",
  request: { modelId: "fixture", prompt: "Read-only result fixture" },
  outputs: [{ kind: "text", url: "/api/files/review-fixture.txt", text: "Sample result for inspection only." }],
};
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ["--disable-background-networking"] });
try {
  for (const [width, height] of widths) {
    const tag = randomUUID().slice(0, 8);
    const title = "Notebook " + tag;
    const first = "Remember that I use a paper background for " + tag;
    const second = "Remember that I use a glass background for " + tag;
    let project, task, thread;
    const page = await browser.newPage({ viewport: { width, height }, hasTouch: width === 390, reducedMotion: "reduce", serviceWorkers: "block" });
    const errors = [], answers = [], states = [], cards = [];
    let sent = false, started = false, example = false;
    page.on("pageerror", e => errors.push(e.message));
    page.setDefaultTimeout(16000);
    try {
      const p = await local("/api/assist/projects", "POST", { name: title });
      assert.ok(valid(p.id) && p.name === title);
      project = p.id;
      const projectPath = "/chat/projects/" + project;
      const taskInfo = await local("/api/assist/schedules", "POST", {
        title, prompt: first, projectId: project, tz: "UTC", engine: "open", mode: { mode: "manual", agent: "offline" },
        connectors: false, approval: "ask", rule: { kind: "hours", every: 24 },
      });
      assert.ok(valid(taskInfo.id));
      task = taskInfo.id;
      const run = "/api/assist/schedules/" + task + "/run";
      await page.route("**/*", async route => {
        const req = route.request(), url = new URL(req.url());
        const path = url.pathname;
        if (url.origin !== origin) return route.abort();
        if (["GET", "HEAD"].includes(req.method())) {
          if (example && thread && path === "/api/assist/" + thread) {
            // The studio never submitted this job. Only the result inspector needs a sample output.
            const view = await local(path);
            view.thread.items.push({ role: "generations", id: "example-step", ids: [fixture.id] });
            view.generations = [fixture];
            return route.fulfill({ json: view });
          }
          return route.continue();
        }
        if (!started && req.method() === "POST" && path === run) {
          started = true;
          return route.continue();
        }
        if (thread && req.method() === "POST" && path === "/api/assist/" + thread + "/approval") {
          const body = req.postDataJSON();
          if (body.cardId === cards.at(-1) && body.approve === (answers.length === 1) && answers.length < 2) {
            answers.push(body.approve);
            return route.continue();
          }
        }
        if (thread && !sent && req.method() === "POST" && path === "/api/assist/" + thread + "/messages" && req.postDataJSON().text === second) {
          sent = true;
          return route.continue();
        }
        if (/assist|generations|run|providers|auth|settings/.test(path)) errors.push("Unexpected " + req.method() + " " + path);
        return route.fulfill({ status: 403, json: { error: "Writes disabled" } });
      });
      const visit = path => page.goto(origin + path, { waitUntil: "domcontentloaded" });
      const capture = async name => {
        await page.evaluate(() => document.fonts.ready);
        await page.waitForTimeout(180);
        await page.screenshot({ path: out + "/" + width + "-" + name + ".png", animations: "disabled" });
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width, name);
        console.log(width, name);
      };
      const button = name => page.getByRole("button", { name, exact: true });
      const inspect = async expected => {
        let view;
        for (let i = 0; i < 60; i++) {
          view = await local("/api/assist/" + thread);
          if (view.thread.status === expected) break;
          await page.waitForTimeout(100);
        }
        assert.equal(view.thread.status, expected);
        assert.equal(view.thread.agent, "offline");
        assert.equal(view.thread.projectId, project);
        states.push(view.thread.status);
        if (expected === "waiting") {
          const card = view.thread.items.findLast(i => i.role === "approval");
          assert.ok(card && card.status === "pending" && card.jobs.length === 1 && card.jobs[0].op === "memory" && card.jobs[0].note === "This project");
          cards.push(card.id);
        }
        return view;
      };
      const memories = () => local("/api/assist/memory?scope=project&project=" + project);
      await visit("/chat/scheduled");
      const more = button("More for " + title);
      await more.waitFor();
      await capture("scheduled");
      await more.click();
      const launch = page.waitForResponse(r => r.request().method() === "POST" && new URL(r.url()).pathname === run);
      await page.getByRole("menuitem", { name: "Run now" }).click();
      const startedTask = await (await launch).json();
      assert.ok(valid(startedTask.threadId));
      thread = startedTask.threadId;
      const chat = "/chat/make?c=" + thread;
      await inspect("waiting");
      const review = page.locator('a[href="' + chat + '"]:visible').filter({ hasText: "Review the plan" });
      await review.first().click();
      await page.waitForURL(origin + chat);
      const remember = button("Remember");
      await remember.waitFor();
      await page.reload({ waitUntil: "domcontentloaded" });
      await remember.waitFor();
      assert.equal((await memories()).items.length, 0);
      await capture("waiting");
      await button("Not now").click();
      await inspect("idle");
      await page.getByText("Skipped", { exact: true }).waitFor();
      assert.equal((await memories()).items.length, 0);
      await capture("skipped");
      const message = page.getByLabel("Message", { exact: true });
      await message.fill(second);
      await button("Send").click();
      await inspect("waiting");
      await remember.click();
      const completed = await inspect("idle");
      const memoryLink = page.locator('a[href="' + projectPath + '?tab=memory"]:visible').filter({ hasText: tag });
      await memoryLink.waitFor();
      await capture("approved");
      await memoryLink.click();
      await page.waitForURL(origin + projectPath + "?tab=memory");
      await page.reload({ waitUntil: "domcontentloaded" });
      await page.getByRole("tabpanel").getByText(new RegExp(tag)).first().waitFor();
      await capture("memory");
      const saved = (await memories()).items;
      const personal = await local("/api/assist/memory?scope=personal");
      const projectOnly = saved.length === 1 && saved[0].scope === "project" && saved[0].text.includes("glass") && !personal.items.some(i => i.text.includes(tag));
      example = true;
      await visit(chat);
      await page.getByText("Inspect steps and outputs", { exact: true }).click();
      const output = await page.getByRole("link", { name: "View in Library" }).getAttribute("href");
      await capture("outputs-fixture");
      await page.getByRole("link", { name: "Open project", exact: true }).click();
      await page.waitForURL(origin + projectPath + "?tab=assets");
      await page.getByRole("tab", { name: "Assets", selected: true }).waitFor();
      await capture("assets");
      await proof.record(width, { states, answers, errors, distinct: new Set(cards).size === 2, memories: saved.length, projectOnly,
        agent: completed.thread.agent, realJobs: completed.generations.length, output, tab: new URL(page.url()).searchParams.get("tab") });
    } finally {
      await page.close();
      if (task) await local("/api/assist/schedules/" + task, "DELETE");
      if (thread) await local("/api/assist/" + thread, "DELETE");
      if (project) await local("/api/assist/projects/" + project, "DELETE");
    }
  }
} finally {
  await browser.close();
}
await proof.save();
