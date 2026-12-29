// Run against a disposable local demo with --run PORT. No arguments verify the recorded artifacts offline.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { unzipSync, zipSync } from "fflate";
import { chromium } from "playwright-core";

const out = "coverage/layers-art/";
const evidence = out + "evidence.json";
const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
const widths = [[1440, 900], [390, 844]];
const sources = () => Object.fromEntries([
  ...readdirSync("src/components/layers").filter((name) => /\.tsx?$/.test(name)).map((name) => "src/components/layers/" + name),
  "src/lib/layers.ts", "src/lib/layers-archive.ts",
].map((path) => [path, sha(readFileSync(path))]));

function verify(results) {
  assert.deepEqual(results.sources, sources(), "Layers changed. Repeat the browser check.");
  for (const [width] of widths) {
    const { files, doc, restored, flat, transparent, reopened, masks } = results[width];
    const file = (name) => readFileSync(out + width + "-" + name);
    for (const name of ["drawing.png", "editor.png", "restored.png", "flat.png", "transparent.png", "restored-image.png", "layers.ora"]) {
      const data = file(name);
      assert.equal(sha(data), files[name]);
      if (name === "layers.ora") continue;
      assert.equal(data.toString("ascii", 1, 4), "PNG");
      assert.equal(data.readUInt32BE(16), ["drawing.png", "editor.png", "restored.png"].includes(name) ? width : 640);
    }
    const archive = unzipSync(file("layers.ora"));
    const decoder = new TextDecoder();
    assert.equal(Object.keys(archive)[0], "mimetype");
    assert.equal(decoder.decode(archive.mimetype), "image/openraster");
    assert.equal(Object.keys(archive).filter((key) => key.startsWith("data/")).length, 2);
    const xml = decoder.decode(archive["stack.xml"]);
    assert.match(xml, /name="Drawing"/);
    assert.match(xml, /visibility="hidden"/);
    assert.equal(doc.nodes[1].rotation, 12);
    assert(doc.nodes[1].maskSrc?.startsWith("/api/files/"));
    assert.equal(doc.nodes[0].hidden, true);
    assert.equal(restored.nodes[0].hidden, true);
    assert.equal(restored.nodes[1].name, "Drawing");
    assert.equal(doc.nodes[0].opacity, 0.99);
    assert.equal(restored.nodes[0].opacity, doc.nodes[0].opacity);
    assert.equal(restored.nodes[1].opacity, doc.nodes[1].opacity ?? 1);
    assert.equal(restored.nodes[1].rotation, 0, "Rotation should be baked into the layer PNG.");
    assert.equal(masks, 1);
    assert.equal(flat.center, 255);
    assert(transparent.center < 5 && transparent.clear > 260000 && transparent.ink > 5000, "Expected a visible, masked mark on a transparent canvas");
    assert.equal(reopened.hash, transparent.hash, "Imported editable layers must reproduce the transparent export");
    console.log(width, "verified drawing, transform, mask, two saved layers, PNG transparency and matching OpenRaster pixels.");
  }
}

async function exercise(browser, origin, width, height) {
  const phone = width === 390;
  const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: phone, isMobile: phone, serviceWorkers: "block", reducedMotion: "reduce" });
  ctx.setDefaultTimeout(30000);
  ctx.setDefaultNavigationTimeout(90000);
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const files = {};
  let uploads = 0;
  const save = (name, data) => {
    files[name] = sha(data);
    writeFileSync(out + width + "-" + name, data);
  };
  const capture = async (name) => {
    await page.evaluate(async () => {
      await document.fonts.ready;
      await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
    });
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), name + " overflow");
    save(name, await page.screenshot({ animations: "disabled" }));
  };
  const button = (name) => page.getByRole("button", { name, exact: typeof name === "string" }).first();
  const byName = (name) => page.getByLabel(name, { exact: true }).first();
  const canvas = page.getByRole("img", { name: /^Canvas,/ }).first();
  const ready = async () => {
    if (phone) await button("Edit layers").click();
    await canvas.waitFor();
  };
  const open = async (input) => {
    await page.goto(origin + "/layers");
    if (input.mimeType === "image/png") {
      const bad = zipSync({
        mimetype: Buffer.from("image/openraster"),
        "stack.xml": Buffer.from('<!DOCTYPE image><image w="640" h="480"><stack/></image>'),
      });
      const [invalid] = await Promise.all([page.waitForEvent("filechooser"), button("Upload Media").click()]);
      await invalid.setFiles({ name: "Bad.ora", mimeType: "image/openraster", buffer: Buffer.from(bad) });
      await page.locator("[data-sonner-toast]").filter({ hasText: /Unsupported document declarations/ }).waitFor();
      assert.equal(uploads, 0, "An invalid archive must be rejected before saving any assets");
    }
    const [chooser] = await Promise.all([page.waitForEvent("filechooser"), button("Upload Media").click()]);
    await chooser.setFiles(input);
    await page.waitForURL((url) => /^\/layers\/[\w-]+$/.test(url.pathname));
    await ready();
    return new URL(page.url()).pathname.split("/").pop();
  };
  const saved = async (id) => {
    await page.getByRole("status").filter({ hasText: /^Saved/ }).first().waitFor();
    const response = await ctx.request.get(origin + "/api/layers/" + id, { maxRedirects: 0 });
    assert(response.ok());
    return (await response.json()).doc;
  };
  const download = async (name, label) => {
    await button("Download").click();
    const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("menuitem", { name: label }).click()]);
    assert(file.suggestedFilename().endsWith(name.endsWith(".ora") ? ".ora" : ".png"));
    const bytes = readFileSync(await file.path());
    save(name, bytes);
    return bytes;
  };
  const pixels = (data) => page.evaluate(async (base64) => {
    const bytes = Uint8Array.from(atob(base64), (ch) => ch.charCodeAt(0));
    const image = await createImageBitmap(new Blob([bytes], { type: "image/png" }));
    const { width: w, height: h } = image;
    const c = Object.assign(document.createElement("canvas"), { width: w, height: h });
    const g = c.getContext("2d");
    g.drawImage(image, 0, 0);
    image.close();
    const rgba = g.getImageData(0, 0, w, h).data;
    let ink = 0, clear = 0;
    for (let i = 0; i < rgba.length; i += 4) {
      if (!rgba[i + 3]) ++clear;
      if (rgba[i] > 170 && rgba[i + 1] < 155 && rgba[i + 3] > 120) ++ink;
    }
    const hash = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", rgba)), (v) => v.toString(16).padStart(2, "0")).join("");
    return { w, h, ink, clear, center: rgba[(w * h / 2 + w / 2) * 4 + 3], hash };
  }, data.toString("base64"));
  const stroke = async (surface, from, to, y) => {
    const bounds = await surface.boundingBox();
    assert(bounds && bounds.width > 60 && bounds.height > 40, "Canvas must be visible");
    const point = (t) => ({
      x: Math.round(bounds.x + (from + t * (to - from)) * bounds.width),
      y: Math.round(bounds.y + y * bounds.height),
    });
    if (phone) {
      const cdp = await ctx.newCDPSession(page);
      const send = (type, at) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: at === undefined ? [] : [point(at)] });
      await send("touchStart", 0);
      for (let i = 1; i <= 18; ++i) await send("touchMove", i / 18);
      await send("touchEnd");
      await cdp.detach();
    } else {
      await page.mouse.move(point(0).x, point(0).y);
      await page.mouse.down();
      await page.mouse.move(point(1).x, point(1).y, { steps: 18 });
      await page.mouse.up();
    }
  };
  try {
    await ctx.route("**/*", (route) => {
      const req = route.request();
      const url = new URL(req.url());
      if (["blob:", "data:"].includes(url.protocol)) return route.continue();
      if (url.origin !== origin) return route.abort();
      if (["GET", "HEAD"].includes(req.method())) return route.continue();
      if (/^\/api\/(uploads|layers(?:\/renders|\/[\w-]+(?:\/versions)?)?)$/.test(url.pathname) && ["POST", "PATCH"].includes(req.method())) {
        if (req.method() === "POST") ++uploads;
        return route.continue();
      }
      if (/jobs|generation/.test(url.pathname)) errors.push("Unexpected generation");
      return route.abort();
    });
    const data = await page.evaluate(() => {
      const c = Object.assign(document.createElement("canvas"), { width: 640, height: 480 });
      const g = c.getContext("2d");
      g.fillStyle = "#172742";
      g.fillRect(0, 0, 640, 480);
      g.fillStyle = "#70d8ca";
      g.beginPath();
      g.arc(320, 240, 148, 0, Math.PI * 2);
      g.fill();
      return c.toDataURL().split(",")[1];
    });
    const id = await open({ name: "Circles-" + width + ".png", mimeType: "image/png", buffer: Buffer.from(data, "base64") });
    await button("Draw a layer").click();
    const pad = byName("Drawing surface");
    await pad.waitFor();
    await byName("Pen size").fill("64");
    await stroke(pad, 0.2, 0.8, 0.5);
    await button("Undo stroke").click();
    await button("Redo stroke").click();
    await capture("drawing.png");
    await button("Add drawing").click();
    await button("Select layer Drawing").waitFor();
    const transform = button(/^Opacity, position and size/);
    if (await transform.getAttribute("aria-expanded") !== "true") await transform.click();
    const rotation = byName("Rotation in degrees");
    await rotation.fill("12");
    await rotation.press("Enter");
    await button(/^Eraser: hide/).click();
    await button("Done").waitFor();
    await stroke(canvas, 0.49, 0.51, 0.5);
    await button("Done").click();
    await button("Done").waitFor({ state: "hidden" });
    await page.locator("[data-sonner-toast]").filter({ hasText: "Mask saved" }).waitFor({ state: "hidden" });
    await capture("editor.png");
    const flat = await pixels(await download("flat.png", /^Image .png/));
    await button("Select layer Original image").click();
    if (await transform.getAttribute("aria-expanded") !== "true") await transform.click();
    await page.getByRole("slider", { name: "Opacity", exact: true }).press("ArrowLeft");
    await button("Hide layer Original image").click();
    const doc = await saved(id);
    await page.reload();
    await ready();
    await button("Show layer Original image").waitFor();
    const transparent = await pixels(await download("transparent.png", /^Image .png/));
    const archive = await download("layers.ora", /OpenRaster/);
    // Test both the app's uncompressed ZIP and standard DEFLATE entries.
    const buffer = phone ? Buffer.from(zipSync(unzipSync(archive))) : archive;
    const restoredId = await open({ name: "Reopened.ora", mimeType: "image/openraster", buffer });
    assert.notEqual(restoredId, id);
    await button("Select layer Drawing").click();
    await button("Show layer Original image").waitFor();
    await capture("restored.png");
    const restored = await saved(restoredId);
    const reopened = await pixels(await download("restored-image.png", /^Image .png/));
    assert.deepEqual(errors, []);
    return { files, doc, restored, flat, transparent, reopened, masks: doc.nodes.filter((n) => n.maskSrc).length };
  } catch (error) {
    await page.screenshot({ path: out + width + "-failure.png" }).catch(() => {});
    console.error(errors, (await page.locator("[data-sonner-toast]").allInnerTexts()).slice(0, 2));
    throw error;
  } finally {
    await ctx.close();
  }
}

if (process.argv.length === 2) verify(JSON.parse(readFileSync(evidence, "utf8")));
else {
  assert.equal(process.argv.length, 4);
  assert.equal(process.argv[2], "--run");
  assert.match(process.argv[3], /^\d{1,5}$/);
  const origin = "http://127.0.0.1:" + process.argv[3];
  const status = await fetch(origin + "/api/status", { redirect: "error" });
  assert.equal((await status.json()).demoMode, "on", "Use a disposable studio demo");
  mkdirSync(out, { recursive: true });
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  try {
    const results = { sources: sources() };
    for (const [width, height] of widths) results[width] = await exercise(browser, origin, width, height);
    verify(results);
    writeFileSync(evidence, JSON.stringify(results, null, 2) + "\n");
  } finally {
    await browser.close();
  }
}
