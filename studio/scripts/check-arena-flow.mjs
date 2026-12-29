// Disposable owner build only. The only writes are four original uploads and an empty Cinema
// project per viewport. Clean up exactly those IDs. All judging takes place inside the tab.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "playwright-core";
import sharp from "sharp";

const [command, port, ...extra] = process.argv.slice(2);
const origin = "http://127.0.0.1:" + port;
const output = key => join(process.env.ARENA_REVIEW || "coverage/arena", key);
const widths = [1440, 390];
const contest = "/contests/arena-zero";
const views = [
  "rankings", "image", "image-error", "image-review", "image-vote", "image-scores", "video",
  "video-review", "video-vote", "video-scores", "motion", "rounds", "challenge", "project", "rules",
  "entries", "invalid", "library", "preview", "entered", "judged", "restored", "removed",
];
async function graphic(color) {
  return sharp(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="640" height="440"><rect width="640" height="440" fill="'+color+'"/><circle cx="359" cy="155" r="96" fill="#ffd699"/><path d="M0 300L170 213 391 310 558 153 640 199V440H0Z" fill="#141433"/></svg>')).png().toBuffer();
}
async function exercise(browser, width) {
  const phone = width === 390;
  const id = randomUUID().slice(0,8);
  const projectName = "Screening review " + id;
  const page = await browser.newPage({
    viewport: { width, height: phone ? 844 : 900 }, serviceWorkers: "block",
    isMobile: phone, hasTouch: phone, reducedMotion: "reduce",
  });
  const names = ["bay.png", "cove.png", "vertical.mp4", "wide.mp4"].map(n => id + "-" + n);
  const assets = [], failures = [];
  let project;
  page.setDefaultTimeout(13000);
  page.on("pageerror", e => failures.push(e.message));
  await page.context().route("**/*", async route => {
    const req = route.request(), url = new URL(req.url());
    if (url.origin !== origin) return route.abort();
    if (["GET", "HEAD"].includes(req.method())) return route.continue();
    if (req.method() === "POST" && url.pathname === "/api/uploads" && assets.length < 4 &&
        req.headers()["x-file-name"] === names[assets.length] && req.headers()["content-type"] === (assets.length < 2 ? "image/png" : "video/mp4")) {
      const response = await route.fetch({ maxRedirects: 0 });
      if (response.ok()) {
        const item = await response.json();
        if (item.kind === (assets.length < 2 ? "image" : "video") && item.source === "upload" &&
            item.name === names[assets.length] && /^[\w-]+$/.test(item.id) && item.url.startsWith("/api/files/uploads/")) assets.push(item);
        else failures.push("Unrecognized file");
      }
      return route.fulfill({ response });
    }
    if (!project && req.method() === "POST" && url.pathname === "/api/cinema/projects") {
      const body = req.postDataJSON();
      if (body.name === projectName && body.description === "A night train heads west." && Object.keys(body).length === 2) {
        const response = await route.fetch({ maxRedirects: 0 });
        if (response.status() === 201) {
          const row = await response.json();
          if (row.name === projectName && /^[\w-]+$/.test(row.id)) project = row;
          else failures.push("Unrecognized project");
        }
        return route.fulfill({ response });
      }
    }
    if (/generation|provider|uploads|jobs|shares|generate|votes|cinema\/projects$/.test(url.pathname)) failures.push(url.pathname);
    return route.abort();
  });
  const go = async path => {
    const res = await page.goto(origin + path, { waitUntil: "domcontentloaded" });
    assert.equal(res.status(), 200);
    await page.evaluate(() => document.fonts.ready);
  };
  const shot = async name => {
    await page.waitForTimeout(255);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth &&
      [...document.querySelectorAll("[role=dialog]")].every(el => el.scrollWidth <= el.clientWidth + 1)), "Overflow at " + name);
    await page.screenshot({ path: output(width + "-" + name + ".png") });
  };
  const button = name => page.getByRole("button", { name, exact: true });
  const link = name => page.getByRole("link", { name, exact: true });
  const box = name => page.getByRole("textbox", { name, exact: true });
  const slot = key => page.locator("[data-slot-key=" + key + "]");
  const put = async (key, index, buffer) => {
    await slot(key).locator("input[type=file]").setInputFiles({ name: names[index], buffer, mimeType: index < 2 ? "image/png" : "video/mp4" });
    await slot(key).locator("[src*='/api/files/uploads/']").first().waitFor();
    assert.equal(assets.length, index + 1);
  };
  const download = async (name, key) => {
    const [download] = await Promise.all([page.waitForEvent("download"), link(name).click()]);
    const data = JSON.parse(await readFile(await download.path(), "utf8"));
    assert.ok(Array.isArray(data) && !JSON.stringify(data).includes("/api/files/"));
    await writeFile(output(width + "-" + key + ".json"), JSON.stringify(data, null, 2) + "\n");
    return data;
  };
  try {
    await go("/arena");
    await button("Motion design").waitFor();
    await shot("rankings");
    const hero = await page.locator("[role=main] section").first().boundingBox();
    const heading = await page.locator("h1").boundingBox();
    await button("Image").click();
    await link("Compare a pair").click();
    await page.waitForURL(origin + "/arena/image");
    await box("First source").waitFor();
    await shot("image");
    await button("Start blind review").click();
    await page.getByRole("alert").filter({ hasText: "Pick two files" }).waitFor();
    await shot("image-error");
    await box("First source").fill("Dusk");
    await box("Second source").fill("Day");
    await put("pair-first", 0, await graphic("#774d81"));
    await put("pair-second", 1, await graphic("#ed846a"));
    await button("Reference").click();
    await button("Start blind review").click();
    const wipe = page.getByRole("slider", { name: "Compare before and after" });
    await wipe.press("ArrowRight");
    assert.equal(await wipe.inputValue(), "51");
    assert.equal(await box("First source").count(), 0);
    await box("What stood out?").fill("Good contrast");
    await shot("image-review");
    await button("Left wins").click();
    await page.getByRole("status").filter({ hasText: /wins/ }).waitFor();
    await shot("image-vote");
    await button("Undo vote").click();
    await button("Tie").click();
    await page.getByRole("status").filter({ hasText: "Tied" }).waitFor();
    await link("See rankings").click();
    await button("Image").click();
    await button("Text").click();
    await page.getByText("No votes for this selection yet.").first().waitFor();
    await button("Reference").click();
    await page.getByRole("cell", { name: "1000", exact: true }).first().waitFor();
    await shot("image-scores");
    await page.getByRole("navigation", { name: "Review tools" }).getByRole("link", { name: "Video" }).click();
    await page.waitForURL(origin + "/arena/video");
    await box("First source").waitFor();
    await shot("video");
    await box("First source").fill("Vertical");
    await box("Second source").fill("Wide");
    await put("pair-first", 2, await readFile("coverage/ad-campaign/1440-clip.mp4"));
    await put("pair-second", 3, await readFile("coverage/reframe/1440-crop.mp4"));
    await button("Start blind review").click();
    await button("Play both").click();
    await page.waitForFunction(() => {
      const pair = [...document.querySelectorAll("[role=main] video")];
      return pair.length === 2 && pair.every(v => v.currentTime > .45 && !v.paused) && Math.abs(pair[0].currentTime - pair[1].currentTime) < .22;
    });
    await button("Pause").click();
    const scrub = page.getByRole("slider", { name: "Reveal either clip" });
    await scrub.press("ArrowLeft");
    assert.equal(await scrub.inputValue(), "49");
    await shot("video-review");
    await button("Right wins").click();
    await page.getByRole("status").filter({ hasText: /wins/ }).waitFor();
    await shot("video-vote");
    await link("See rankings").click();
    await page.getByRole("cell", { name: "1016", exact: true }).waitFor();
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.getByRole("cell", { name: "984", exact: true }).waitFor();
    await shot("video-scores");
    await button("Motion design").click();
    await link("Compare a pair").click();
    await page.waitForURL(origin + "/arena/video?motion=1");
    assert.ok(await page.getByRole("checkbox", { name: "Motion design" }).isChecked());
    await shot("motion");
    await link("Rankings").click();
    await page.getByText("All recent rounds", { exact: true }).click();
    await shot("rounds");
    const rounds = await download("Save 2 rounds", "rounds");
    assert.equal(rounds.length, 2);
    assert.equal(rounds[0].note, "Good contrast");
    await button("Undo last round").click();
    await link("Save 1 round").waitFor();
    await link("Challenge").click();
    await page.waitForURL(origin + contest);
    await button("New Cinema project").waitFor();
    await shot("challenge");
    await button("New Cinema project").click();
    await box("Project name").fill(projectName);
    await box("Description").fill("A night train heads west.");
    await shot("project");
    await button("Create project").click();
    await page.waitForURL(url => !!project && url.pathname === "/cinema/" + project.id);
    const request = await page.request.get(origin + "/api/cinema/projects/" + project.id, { maxRedirects: 0 });
    assert.equal((await request.json()).project.name, projectName);
    await go(contest);
    await button("View rules").click();
    await shot("rules");
    await button("Enter a film").click();
    await shot("entries");
    await button("Add to screening").click();
    await page.getByRole("alert").filter({ hasText: "Give your film a title" }).waitFor();
    await shot("invalid");
    await slot("contest-entry").getByRole("button", { name: "Choose from library" }).click();
    const clip = page.getByRole("button", { name: new RegExp("^" + id + "-wide") });
    await clip.waitFor();
    await shot("library");
    await clip.click();
    await box("Film title").fill("Morning at the cove");
    await box("One-line story").fill("A dim room begins to glow.");
    await page.waitForFunction(() => document.querySelector("video[aria-label='Entry preview']")?.duration >= 4.9);
    await shot("preview");
    await button("Add to screening").click();
    const decision = page.getByRole("combobox", { name: "Decision" });
    await decision.waitFor();
    await decision.scrollIntoViewIfNeeded();
    await shot("entered");
    await decision.selectOption("Shortlist");
    await button("Shortlist only").click();
    await decision.selectOption("Winner");
    await box("Judging notes").fill("Strong framing.");
    await box("Judging notes").blur();
    await shot("judged");
    await page.reload({ waitUntil: "domcontentloaded" });
    await button("Entries").click();
    await decision.waitFor();
    assert.equal(await decision.inputValue(), "Winner");
    assert.equal(await box("Judging notes").inputValue(), "Strong framing.");
    await decision.scrollIntoViewIfNeeded();
    await shot("restored");
    const awards = await download("Save report", "report");
    assert.equal(awards.length, 1);
    assert.equal(awards[0].status, "Winner");
    await button("Remove entry").click();
    await button("Keep film").click();
    await button("Remove entry").click();
    await button("Confirm removal").click();
    await page.getByText("Your first entry will appear here.").waitFor();
    await shot("removed");
    assert.deepEqual(failures, []);
    return { width, hero, heading, votes: rounds.length, winner: awards[0].status, project: !!project, uploaded: assets.length, playedBoth: true };
  } catch (e) {
    console.error(page.url(), failures, assets.length, !!project, (await page.locator("body").innerText().catch(() => "")).slice(0,780));
    await page.screenshot({ path: output(width + "-diagnostic.png") }).catch(() => {});
    throw e;
  } finally {
    const codes = [];
    if (project) codes.push((await page.request.delete(origin + "/api/cinema/projects/" + project.id, { maxRedirects: 0 })).status());
    for (const file of assets) codes.push((await page.request.delete(origin + "/api/assets/" + file.id, { maxRedirects: 0 })).status());
    await page.close();
    assert.ok(codes.every(status => status === 204), "Check cleanup for the QA records on this private copy.");
  }
}

if (command) {
  assert.ok(command === "--run" && /^\d+$/.test(port) && Number(port) > 0 && Number(port) < 65536 && !extra.length);
  const status = await (await fetch(origin + "/api/status", { redirect: "error" })).json();
  assert.ok(status.demoMode === "off" && !status.pool && !status.remote && !status.ownerGpu && !status.viewer);
  await mkdir(output(""), { recursive: true });
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ["--disable-background-networking"] });
  try {
    const result = {};
    for (const width of widths) result[width] = await exercise(browser, width);
    await writeFile(output("checks.json"), JSON.stringify(result, null, 2) + "\n");
  } finally {
    await browser.close();
  }
}
const result = JSON.parse(await readFile(output("checks.json"), "utf8"));
for (const width of widths) {
  const row = result[width];
  assert.deepEqual([row.votes, row.winner, row.playedBoth, row.uploaded, row.project], [2, "Winner", true, 4, true]);
  assert.equal(row.hero.width, width === 1440 ? 1180 : 390);
  if (width === 1440) assert.deepEqual([row.hero.x, row.hero.y, row.hero.height, row.heading.x, row.heading.y, row.heading.width, row.heading.height], [256, 56, 338, 332, 118, 337, 96]);
  if (width === 390) assert.deepEqual([row.hero.x, row.hero.y, row.hero.height, row.heading.width, row.heading.height], [0, 100, 246, 350, 70]);
  const votes = JSON.parse(await readFile(output(width + "-rounds.json"), "utf8"));
  const awards = JSON.parse(await readFile(output(width + "-report.json"), "utf8"));
  assert.equal(awards[0].review, "Strong framing.");
  assert.equal(votes[0].winner, "tie");
  assert.equal(votes[1].type, "video");
  assert.notEqual(votes[1].winner, "tie");
  for (const shot of views) assert.ok((await stat(output(width + "-" + shot + ".png"))).size > 8000);
}
console.log(JSON.stringify(result));
