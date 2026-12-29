// Run only with a private demo server using a disposable data directory.
// The simulated notebook and its GPU are completely intercepted in Playwright.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync } from "node:fs";
import { chromium } from "playwright-core";

const port = process.argv[2] ?? "3000";
assert.match(port, /^\d+$/);
const origin = "http://127.0.0.1:" + port;
const status = await fetch(origin + "/api/status", { redirect: "error" });
assert.equal((await status.json()).demoMode, "on", "Start the local demo with empty data.");
const attachment = await fetch(origin + "/api/gpu/colab", { redirect: "error" });
assert.equal(attachment.status, 200);
assert.match(attachment.headers.get("content-disposition"), /attachment.*OpenHiggsfield-Colab\.ipynb/);
assert.equal(await attachment.text(), readFileSync("notebooks/OpenHiggsfield-Colab.ipynb", "utf8"));
const notebook = "https://local-test-8787-colab.googleusercontent.com";
const bridge = readFileSync("scripts/colab/bridge.html", "utf8").replace("STUDIO_ORIGIN", JSON.stringify(origin));
const out = "coverage/colab-studio";
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
const clip = readFileSync("public/samples/demo-landscape.mp4");
// Thirty seconds of silent MPEG-1 Layer III frames, with no recording.
const instrumental = Buffer.alloc(96 * 1250);
for (let at = 0; at < instrumental.length; at += 96) instrumental.set([255, 251, 20, 192], at);
const button = (page, name) => page.getByRole("button", { name, exact: true });

async function capture(page, id) {
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(160);
  const width = page.viewportSize().width;
  await page.screenshot({ path: out + "/" + width + "-" + id + ".png", animations: "disabled" });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0, id);
  for (const dialog of await page.getByRole("dialog").all()) {
    const rect = await dialog.boundingBox();
    assert.ok(rect && rect.x >= -1 && rect.x + rect.width <= width + 1, id);
  }
}

async function exercise(width, height) {
  const context = await browser.newContext({
    viewport: { width, height }, reducedMotion: "reduce", isMobile: width < 768,
    hasTouch: width < 1000, serviceWorkers: "block",
  });
  context.setDefaultTimeout(15000);
  const errors = [];
  const requests = [];
  let kind = "image", target = "image", project, picture, mismatch = false, damaged = false;
  let uploads = 0;
  context.on("page", page => page.on("pageerror", e => errors.push(e.message)));
  await context.route("**/*", async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin === origin) {
      if (request.method() !== "GET" && url.pathname === "/api/uploads") uploads++;
      if (request.method() === "POST" && /generations|estimate|providers/.test(url.pathname)) {
        errors.push("Unexpected generation or quote " + url.pathname);
        return route.abort();
      }
      return route.continue();
    }
    if (url.origin !== notebook) return route.abort();
    if (url.pathname === "/") return route.fulfill({
      contentType: "text/html", body: bridge.replace("STUDIO_PATH", JSON.stringify("/" + target + "#colab")),
    });
    requests.push(url.pathname);
    if (url.pathname === "/pair") return route.fulfill({
      json: { name: "Test model", gpu: "Simulated GPU", kind: mismatch ? "video" : kind, project },
    });
    if (url.pathname === "/run") {
      const { prompt, picture: frame } = request.postDataJSON();
      if (prompt !== (kind === "upscale" ? "" : "Rain over a glass roof")) errors.push("Unexpected prompt");
      if (!!frame !== (kind !== "image" && kind !== "audio")) errors.push("Unexpected frame");
      return route.fulfill({ status: 202, body: "" });
    }
    if (url.pathname === "/status") {
      const file = damaged ? clip.subarray(0, clip.length - 1) : kind === "video" ? clip : kind === "audio" ? instrumental : picture;
      return route.fulfill({ body: file, headers: { "X-Result-SHA256": createHash("sha256").update(file).digest("hex") } });
    }
    return url.pathname === "/stop" ? route.fulfill({ body: "" }) : route.abort();
  });
  try {
    const page = await context.newPage();
    await page.goto(origin + "/settings");
    await button(page, "Go to section").waitFor();
    await capture(page, "settings");
    await page.getByRole("button", { name: /This computer Run your own/ }).click();
    const models = page.getByRole("link", { name: "Check models" });
    await models.waitFor();
    assert.equal(await models.getAttribute("href"), "/connect");
    await capture(page, "check-models");
    await page.getByRole("button", { name: /Your API key Pay/ }).click();
    await page.locator("#cloud").waitFor();
    assert.equal(new URL(page.url()).hash, "#cloud");
    await page.getByRole("button", { name: /Google Colab Use a notebook/ }).click();
    await button(page, "Copy studio address").waitFor();
    await page.getByText(/On a free plan or with no units left/).waitFor();
    if (width < 1280) {
      await button(page, "Connections").click();
      await page.getByRole("link", { name: /ImagineArt Not set/ }).waitFor();
      await capture(page, "connections");
      await page.keyboard.press("Escape");
    }
    await button(page, "Go to section").click();
    await capture(page, "sections");
    await page.getByRole("navigation", { name: "Settings sections" }).getByText("Google Colab").click();
    await button(page, "Import step 3 result").waitFor();
    await capture(page, "settings-colab");
    picture = await page.evaluate(() => {
      const canvas = document.createElement("canvas");
      canvas.width = 128; canvas.height = 96;
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "#047865";
      ctx.fillRect(0, 0, 128, 96);
      return canvas.toDataURL().split(",")[1];
    }).then(data => Buffer.from(data, "base64"));
    const png = { name: "example.png", mimeType: "image/png", buffer: picture };
    await page.goto(origin + "/image");
    await button(page, "Colab").click();
    await capture(page, "import");
    await page.getByLabel("Notebook result").setInputFiles({ ...png, buffer: clip });
    await page.getByText(/Select the original PNG/).waitFor();
    const beforeImport = uploads;
    await page.getByLabel("Notebook result").setInputFiles({ ...png, buffer: picture.subarray(0, -1) });
    await page.getByText(/notebook file is incomplete/).waitFor();
    const noPixels = Buffer.concat([picture.subarray(0, 33), picture.subarray(-12)]);
    await page.getByLabel("Notebook result").setInputFiles({ ...png, buffer: noPixels });
    await page.getByText(/could not decode/).waitFor();
    assert.equal(uploads, beforeImport);
    assert.equal(await page.getByRole("link", { name: "Open in Editor" }).count(), 0);
    await page.getByLabel("Notebook result").setInputFiles(png);
    await page.getByRole("link", { name: "Open in Editor" }).waitFor();
    assert.equal(requests.length, 0);
    assert.equal(uploads, beforeImport + 1);
    await capture(page, "imported");
    await page.keyboard.press("Escape");

    await page.goto(origin + "/audio");
    await page.getByRole("link", { name: "Music", exact: true }).first().waitFor({ state: "attached" });
    assert.equal(await button(page, "Run on Colab").count(), 0);
    await page.goto(origin + "/audio/speech");
    await button(page, "Colab").click();
    await page.getByRole("link", { name: "Open Music" }).waitFor();
    assert.equal(await button(page, "Run on Colab").count(), 0);
    await capture(page, "speech-unsupported");
    await page.keyboard.press("Escape");
    for (target of ["image", "video", "edit", "upscale", "audio/music", "canvas", "cinema", "image"]) {
      project = ["canvas", "cinema"].includes(target) ? target : undefined;
      kind = target === "canvas" ? "image" : target === "cinema" ? "video" : target === "audio/music" ? "audio" : target;
      const id = project ?? kind;
      mismatch = requests.length > 0 && target === "image";
      const start = requests.length;
      await page.goto(notebook);
      const [studio] = await Promise.all([page.waitForEvent("popup"), button(page, "Open local studio").click()]);
      try {
        const code = studio.getByLabel("Colab pairing code");
        await code.waitFor();
        await capture(studio, "pair-" + id);
        // Inert protocol fixture. No account, external request or real pairing capability.
        await code.fill(Buffer.from(JSON.stringify({ origin: notebook, session: "0".repeat(32),
          secret: "_".repeat(43), expires: Math.floor(Date.now() / 1000) + 110 })).toString("base64url"));
        await button(studio, "Connect").click();
        if (mismatch) {
          await studio.getByText(/different studio/).waitFor();
          assert.deepEqual(requests.slice(start), ["/pair", "/stop"]);
          continue;
        }
        const run = button(studio, "Run on Colab");
        await run.waitFor();
        assert.equal(await studio.locator("[data-composer]").count(), 0);
        assert.equal(await studio.locator("[data-hub-chrome]:visible").count(), 0);
        const confirm = studio.getByRole("checkbox", { name: /paid Colab balance/ });
        assert.ok(await run.isDisabled());
        await confirm.check();
        if (kind !== "upscale") await studio.getByLabel("Colab prompt").fill("Rain over a glass roof");
        if (kind === "edit") {
          await studio.getByText("Picture to restyle", { exact: false }).first().waitFor();
          await confirm.check();
          assert.ok(await run.isDisabled(), "Edit requires both an input picture and a prompt");
        }
        if (kind !== "image" && kind !== "audio") await studio.locator('[data-colab-workspace] input[type="file"]').first().setInputFiles(png);
        if (kind === "audio") assert.equal(await studio.locator('[data-colab-workspace] input[type="file"]').count(), 0);
        assert.ok(!await confirm.isChecked());
        assert.ok(await run.isDisabled());
        await confirm.check();
        await capture(studio, "compose-" + id);
        await run.click();
        const download = studio.getByRole("link", { name: "Download", exact: true });
        await download.waitFor();
        const path = await download.getAttribute("href");
        assert.match(path, /^\/api\/files\//);
        const saved = await studio.request.get(origin + path, { maxRedirects: 0 });
        assert.ok(saved.ok() && (await saved.body()).equals(kind === "video" ? clip : kind === "audio" ? instrumental : picture));
        if (kind === "audio") await studio.getByLabel("Colab instrumental").waitFor();
        assert.ok(await run.isDisabled());
        await capture(studio, "saved-" + id);
        if (kind === "video") {
          // A damaged file with a matching transport checksum must not replace an earlier run.
          damaged = true;
          const beforeRetry = uploads;
          await confirm.check();
          await run.click();
          await studio.getByText(/notebook file is incomplete/).waitFor();
          assert.equal(uploads, beforeRetry);
          assert.equal(await download.count(), 0);
          assert.ok(await run.isDisabled());
          damaged = false;
        }
        await button(studio, "Stop and disconnect").click();
        await button(studio, "Back to studio").click();
        if (project) await button(studio, project === "canvas" ? "Colab image" : "Colab shot").waitFor();
        else await studio.locator("[data-composer]").waitFor();
        assert.deepEqual(requests.slice(start), ["/pair", "/run", "/status", ...(kind === "video" ? ["/run", "/status"] : []), "/stop"]);
      } finally {
        await studio.close();
      }
    }
    assert.deepEqual(errors, []);
    console.log(width, "settings, import, seven simulated GPU results, disconnect, mismatched task and zero provider submissions passed");
  } finally {
    await context.close();
  }
}

try {
  for (const [width, height] of [[375, 812], [390, 844], [768, 1024], [1440, 900]]) await exercise(width, height);
} finally {
  await browser.close();
}
