// Test real local files and the two game loops. Nothing is uploaded, published or executed on the server.
import assert from "node:assert/strict";
import { mkdir, readFile } from "node:fs/promises";
import { unzipSync } from "fflate";
import { chromium } from "playwright-core";
import { disposableStudio } from "./disposable-studio.mjs";
import { evidence, widths } from "./studio-route-evidence.mjs";

const out = "coverage/playables";
const scenes = ["games", "editor", "bad-photo", "picture", "restored", "invalid", "hosting", "bad-project", "reopened", "match", "matched", "intro", "arcade", "paused", "won", "offline"];
async function downloads(width) {
  const file = async ext => readFile(out + "/" + width + "." + ext);
  const html = (await file("html")).toString();
  const zip = unzipSync(await file("zip"));
  const project = JSON.parse((await file("json")).toString());
  assert.deepEqual(Object.keys(zip), ["index.html"]);
  assert.equal(new TextDecoder().decode(zip["index.html"]), html);
  assert.equal(project.game, "catch");
  assert.equal(project.title, "Garden watch");
  assert.equal(project.palette, "Dusk");
  assert.equal(project.duration, 60);
  assert.ok(project.picture.startsWith("data:image/jpeg;base64,") && project.picture.length > 500 && html.includes(project.picture));
  assert.ok(html.includes("default-src 'none'") && !html.includes("example.invalid"));
  return html;
}
if (process.argv.length === 2) for (const [width] of widths) await downloads(width);
const proof = await evidence(out, (f, width) => {
  assert.deepEqual(f.errors, []);
  assert.deepEqual(f.scenes, scenes);
  assert.ok(f.invalid && f.picture && f.restored && f.remembered && f.reopened && f.hosted);
  assert.equal(f.pairs, "6 of 6 pairs");
  assert.equal(f.score, "10 of 10 hits");
  assert.equal(f.offline, "10 of 10 hits");
  assert.equal(f.sandbox, "allow-scripts");
  for (const page of ["games", "intro", "editor"]) {
    const [left, , size] = f.boxes[page][0];
    assert.ok(left >= 0 && left + size <= width + 1 && size > 280);
  }
  return scenes.map(s => width + "-" + s);
});
const { origin } = await disposableStudio();
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ["--disable-background-networking"] });
try {
  for (const [width, height] of widths) {
    const page = await browser.newPage({ viewport: { width, height }, hasTouch: width === 390, reducedMotion: "reduce", serviceWorkers: "block", acceptDownloads: true });
    page.setDefaultTimeout(9500);
    const f = { errors: [], boxes: {}, scenes: [] };
    page.on("pageerror", err => f.errors.push(err.name));
    await page.route("**/*", route => {
      const req = route.request(), url = new URL(req.url());
      if (url.origin !== origin) { f.errors.push("Offsite request"); return route.abort(); }
      if (["GET", "HEAD"].includes(req.method())) return route.continue();
      if (url.pathname.startsWith("/api/") && !url.pathname.endsWith("/events")) f.errors.push("Write");
      return route.fulfill({ status: 403, json: { error: "No writes" } });
    });
    const capture = async scene => {
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(150);
      f.boxes[scene] = await page.evaluate(() => [...document.querySelectorAll(":is(main,[role=main]), :is(main,[role=main]) h1, :is(main,[role=main]) form, :is(main,[role=main]) iframe")].map(el => {
        const { left, top, width, height } = el.getBoundingClientRect();
        return [left, top, width, height, parseFloat(getComputedStyle(el).fontSize)].map(Math.round);
      }));
      await page.screenshot({ path: out + "/" + width + "-" + scene + ".png", animations: "disabled" });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width, scene);
      f.scenes.push(scene);
      console.log(width, scene);
    };
    const button = name => page.getByRole("button", { name, exact: true });
    const input = name => ["Time limit", "How to play", "Player", "Colours"].includes(name)
      ? page.getByRole("combobox", { name, exact: true })
      : page.getByLabel(name, { exact: true });
    const title = input("Game name");
    const frame = page.frameLocator('iframe[title="Game preview"]');
    const game = frame.locator("#board");
    const screenshotGame = async scene => { await page.locator("iframe").scrollIntoViewIfNeeded(); await capture(scene); };
    const catchLight = async (context, live) => {
      await context.locator("#start").click();
      await context.locator("#board .lit").waitFor();
      if (live) {
        await screenshotGame("arcade");
        await context.locator("#pause").click();
        await context.getByText("Paused", { exact: true }).waitFor();
        await screenshotGame("paused");
        await context.locator("#pause").click();
      }
      for (let turn = 0; turn < 10; turn++) await context.locator("#board .lit").click();
      await context.getByText("You did it!", { exact: true }).waitFor();
      return context.locator("#score").innerText();
    };
    const save = async (action, ext) => {
      const [file] = await Promise.all([page.waitForEvent("download"), button(action).click()]);
      assert.ok(file.suggestedFilename().endsWith("." + ext));
      await file.saveAs(out + "/" + width + "." + ext);
    };
    try {
      await page.goto(origin + "/games-intro");
      await button("Catch a target").click();
      await title.fill("Garden watch");
      await input("Colours").selectOption("Dusk");
      await capture("games");
      await button("Open editor").click();
      await page.waitForURL(url => url.pathname === "/playable");
      await frame.getByText("Garden watch", { exact: true }).waitFor();
      f.sandbox = await page.locator("iframe").getAttribute("sandbox");
      await capture("editor");
      await input("Time limit").selectOption("60");
      const broken = { name: "bad.png", mimeType: "image/png", buffer: Buffer.from("bad image") };
      await input("Picture").setInputFiles(broken);
      await page.getByText(/Choose a readable PNG/).waitFor();
      await capture("bad-photo");
      const photo = await page.evaluate(() => {
        const c = Object.assign(document.createElement("canvas"), { width: 80, height: 80 });
        const g = c.getContext("2d");
        g.fillStyle = "#4c2321"; g.fillRect(0, 0, 80, 80);
        g.fillStyle = "#ec8"; g.beginPath(); g.arc(40, 40, 29, 0, 2 * Math.PI); g.fill();
        return c.toDataURL().split(",")[1];
      });
      await input("Picture").setInputFiles({ name: "sun.png", mimeType: "image/png", buffer: Buffer.from(photo, "base64") });
      await frame.locator("img#art").waitFor();
      f.picture = await frame.locator("img#art").evaluate(el => el.naturalWidth === 320);
      await screenshotGame("picture");
      await button("Save version").click();
      await title.fill("Second version");
      await page.waitForFunction(() => localStorage.getItem("fuobe.studioMemory.playable.v1")?.includes("Second version"));
      await page.reload();
      await title.waitFor();
      f.remembered = (await title.inputValue()) === "Second version";
      await button("Restore").first().click();
      f.restored = (await title.inputValue()) === "Garden watch";
      await capture("restored");
      const destination = page.locator("input[type=url]");
      await destination.fill("invalid");
      f.invalid = await button("Save HTML").isDisabled() && await button("Save ZIP").isDisabled();
      await capture("invalid");
      await destination.fill("https://example.invalid/play");
      await page.getByText("Advanced export", { exact: true }).click();
      await input("Player").selectOption("host");
      f.hosted = await button("Save HTML").isEnabled();
      await capture("hosting");
      await input("Player").selectOption("browser");
      await destination.fill("");
      await save("Save HTML", "html");
      await save("Save ZIP", "zip");
      await save("Save project", "json");
      const html = await downloads(width);
      await button("New game").click();
      await input("Project file").setInputFiles({ name: "missing.json", mimeType: "application/json", buffer: Buffer.from("{}") });
      await page.getByText(/Choose a project downloaded/).waitFor();
      await capture("bad-project");
      await input("Project file").setInputFiles(out + "/" + width + ".json");
      await frame.getByText("Garden watch", { exact: true }).waitFor();
      f.reopened = await title.inputValue() === "Garden watch";
      await capture("reopened");
      await input("How to play").selectOption("pairs");
      await frame.getByText(/Turn over two cards/).waitFor();
      await frame.locator("#start").click();
      await screenshotGame("match");
      const tile = i => game.locator("button").nth(i);
      const groups = new Map();
      for (let n = 0; n < 12; n++) {
        await tile(n).click();
        const symbol = await tile(n).innerText();
        groups.set(symbol, [...(groups.get(symbol) || []), n]);
        if (n % 2 && !(await tile(n).evaluate(el => el.classList.contains("done")))) {
          await game.locator(".lit:not(.done)").first().waitFor({ state: "hidden" });
        }
      }
      for (const pair of groups.values()) {
        assert.equal(pair.length, 2);
        if (await tile(pair[0]).evaluate(el => el.classList.contains("done"))) continue;
        for (const i of pair) await tile(i).click();
      }
      await frame.getByText("You did it!", { exact: true }).waitFor();
      f.pairs = await frame.locator("#score").innerText();
      await screenshotGame("matched");
      await page.goto(origin + "/playable-intro");
      await capture("intro");
      await button("Open editor").click();
      await frame.getByText(/Catch the bright tile/).waitFor();
      f.score = await catchLight(frame, true);
      await screenshotGame("won");
      await page.goto("about:blank");
      await page.setContent(html);
      f.offline = await catchLight(page, false);
      await capture("offline");
      await proof.record(width, f);
    } catch (error) {
      await page.screenshot({ path: out + "/failure.png", animations: "disabled" }).catch(() => {});
      console.warn("Failed at", width, f);
      throw error;
    } finally { await page.close(); }
  }
  await proof.save();
} finally { await browser.close(); }
