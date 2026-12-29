// Validate the standalone surface generator, and all five existing input modes.
// Only local read-only price previews are allowed. Never submit or upload a file.
import assert from "node:assert/strict";
import { mkdir, readFile } from "node:fs/promises";
import { chromium } from "playwright-core";
import { disposableStudio } from "./disposable-studio.mjs";
import { evidence, widths } from "./studio-route-evidence.mjs";

const out = "coverage/studio-image-to-3d";
const modes = ["From an image", "From several images", "From text", "Pick an object", "Splat"];
const scenes = ["image", "multi", "text", "objects", "splat", "relief", "bad-photo", "surface", "inverted", "remembered", "reset"];
const samples = 64 * 48, triangles = 4 * (samples - 1);

async function exportedFiles(width) {
  const [glb, stl, zip] = await Promise.all(["glb", "stl", "3mf"].map(ext => readFile(out + "/" + width + "." + ext)));
  assert.equal(glb.toString("ascii", 0, 4), "glTF");
  assert.equal(glb.readUInt32LE(4), 2);
  assert.equal(glb.readUInt32LE(8), glb.length);
  const manifest = JSON.parse(glb.toString("utf8", 20, 20 + glb.readUInt32LE(12)));
  const primitive = manifest.meshes[0].primitives[0];
  const positions = manifest.accessors[primitive.attributes.POSITION];
  assert.equal(positions.count, samples * 2);
  assert.equal(manifest.accessors[primitive.indices].count, 3 * triangles);
  assert.deepEqual(positions.max.map((a, i) => Math.round(1000 * (a - positions.min[i]))), [100, 75, 9]);
  assert.equal(stl.readUInt32LE(80), triangles);
  assert.equal(stl.length, 84 + triangles * 50);
  const low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < triangles; i++) {
    for (let axis = 0; axis < 9; axis++) {
      const p = stl.readFloatLE(84 + 50 * i + 12 + axis * 4);
      assert.ok(Number.isFinite(p));
      low[axis % 3] = Math.min(low[axis % 3], p);
      high[axis % 3] = Math.max(high[axis % 3], p);
    }
  }
  assert.deepEqual(low, [0, 0, 0]);
  assert.deepEqual(high, [100, 75, 9]);
  assert.equal(zip.readUInt32LE(0), 0x04034b50);
  const xml = zip.toString("utf8");
  assert.ok(xml.includes('unit="millimeter"') && xml.includes("3D/3dmodel.model"));
  assert.equal((xml.match(/<triangle /g) ?? []).length, triangles);
  assert.equal((xml.match(/<vertex /g) ?? []).length, 2 * samples);
}
if (process.argv.length === 2) for (const [width] of widths) await exportedFiles(width);
const proof = await evidence(out, (f, width) => {
  assert.deepEqual(f.scenes, scenes);
  assert.deepEqual(f.errors, []);
  assert.deepEqual(f.modes, modes);
  assert.ok(f.objectRecovery && f.initialDisabled && f.invalid);
  assert.ok(f.loaded && f.changed && f.remembered && f.reset);
  assert.ok(f.panel.width >= 320 && f.panel.left >= 0 && f.panel.right <= width);
  assert.deepEqual(f.downloads, ["glb", "stl", "3mf"]);
  return f.scenes.map(name => width + "-" + name);
});

const { origin, local } = await disposableStudio();
assert.equal((await local("/api/status")).engineMode, "open");
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ["--disable-background-networking", "--use-angle=swiftshader"] });
try {
  for (const [width, height] of widths) {
    const page = await browser.newPage({ viewport: { width, height }, hasTouch: width === 390, reducedMotion: "reduce", serviceWorkers: "block", acceptDownloads: true });
    page.setDefaultTimeout(11000);
    const f = { errors: [], modes: [], downloads: [], scenes: [] };
    page.on("pageerror", err => f.errors.push(err.name));
    await page.route("**/*", route => {
      const req = route.request(), u = new URL(req.url());
      if (u.origin !== origin) return route.abort();
      if (["GET", "HEAD"].includes(req.method())) return route.continue();
      if (req.method() === "POST" && u.pathname === "/api/generations" && u.search === "?preview=1") {
        const request = req.postDataJSON();
        if (request.feature === "image-to-3d" && request.modelId.startsWith("oss-")) return route.continue();
      }
      if (/generations|image-to-3d|uploads/.test(u.pathname)) f.errors.push("Unexpected write");
      return route.fulfill({ status: 403, json: { error: "No writes" } });
    });
    const capture = async scene => {
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(200);
      await page.screenshot({ path: out + "/" + width + "-" + scene + ".png", animations: "disabled" });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width, scene);
      f.scenes.push(scene);
      console.log(width, scene);
    };
    const activate = page.getByRole("button", { name: /Photo relief/ });
    const panel = page.getByRole("dialog", { name: "Photo relief" });
    const file = panel.locator('input[type="file"]');
    const rise = panel.getByRole("slider", { name: "Relief depth" });
    const invert = panel.getByRole("checkbox");
    const stl = panel.getByRole("button", { name: "STL", exact: true });
    const glb = panel.getByRole("link", { name: "Save GLB" });
    const waitForModel = async () => {
      await glb.waitFor();
      await page.waitForFunction(() => {
        const model = document.querySelector('[role="dialog"] model-viewer');
        return model?.loaded && model.alt === "Raised photo surface" && model.src === document.querySelector("a[download='photo-relief.glb']")?.href;
      });
    };
    try {
      await page.goto(origin + "/image-to-3d", { waitUntil: "domcontentloaded" });
      await activate.waitFor();
      const group = page.getByRole("radiogroup", { name: "Make a 3D model" });
      for (const [i, mode] of modes.entries()) {
        const option = group.getByRole("radio", { name: mode, exact: true });
        await option.click();
        await group.locator('[role=radio][aria-checked=true]').filter({ hasText: mode }).waitFor();
        f.modes.push((await option.innerText()).trim());
        if (i === 2) await page.locator("textarea:visible").first().fill("A cobalt vase");
        await capture(scenes[i]);
        if (i === 3) {
          await page.getByRole("button", { name: "From an image", exact: true }).click();
          f.objectRecovery = await group.getByRole("radio", { name: modes[0], checked: true }).isVisible();
        }
      }
      await activate.click();
      await panel.waitFor();
      f.panel = await panel.evaluate(el => {
        const { width, left, right } = el.getBoundingClientRect();
        return { width, left, right };
      });
      f.initialDisabled = await stl.isDisabled();
      await capture("relief");
      await file.setInputFiles({ name: "broken.png", mimeType: "image/png", buffer: Buffer.from("bad image") });
      await panel.getByRole("alert").waitFor();
      f.invalid = await stl.isDisabled();
      await capture("bad-photo");
      const pixels = await page.evaluate(() => {
        const c = Object.assign(document.createElement("canvas"), { width: 64, height: 48 });
        const g = c.getContext("2d");
        g.fillStyle = "#000";
        g.fillRect(0, 0, c.width, c.height);
        for (let i = 0; i < 5; i++) {
          g.fillStyle = ["#444", "#777", "#aaa", "#ddd", "#fff"][i];
          g.beginPath();
          g.arc(18 + 7 * i, 25 - 2 * i, 15 - 2 * i, 0, 2 * Math.PI);
          g.fill();
        }
        return c.toDataURL().split(",")[1];
      });
      await file.setInputFiles({ name: "study.png", mimeType: "image/png", buffer: Buffer.from(pixels, "base64") });
      await waitForModel();
      f.loaded = true;
      await capture("surface");
      const first = await glb.getAttribute("href");
      await rise.press("ArrowRight");
      await invert.click();
      await waitForModel();
      f.changed = first !== await glb.getAttribute("href") && await rise.inputValue() === "7" && await invert.isChecked();
      await capture("inverted");
      for (const [ext, control] of [["glb", glb], ["stl", stl], ["3mf", panel.getByRole("button", { name: "3MF" })]]) {
        const [download] = await Promise.all([page.waitForEvent("download"), control.click()]);
        await download.saveAs(out + "/" + width + "." + ext);
        f.downloads.push(ext);
      }
      await exportedFiles(width);
      await page.reload({ waitUntil: "domcontentloaded" });
      await group.getByRole("radio", { name: "Splat", checked: true }).waitFor();
      await activate.click();
      await panel.waitFor();
      f.remembered = await invert.isChecked() && (await rise.inputValue()) === "7" && await stl.isDisabled();
      await capture("remembered");
      await panel.getByRole("button", { name: "Reset relief settings" }).click();
      f.reset = !(await invert.isChecked()) && (await rise.inputValue()) === "6";
      await capture("reset");
      await page.keyboard.press("Escape");
      await panel.waitFor({ state: "hidden" });
      await proof.record(width, f);
    } catch (error) {
      await page.screenshot({ path: out + "/failure.png", animations: "disabled" }).catch(() => {});
      console.warn("Viewer state", await panel.locator("model-viewer").evaluateAll(nodes => nodes.map(el =>
        [el.alt, el.loaded, el.src === document.querySelector("a[download='photo-relief.glb']")?.href])));
      console.warn("Failed at", width, f);
      throw error;
    } finally { await page.close(); }
  }
  await proof.save();
} finally { await browser.close(); }
