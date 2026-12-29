// node scripts/check-plugin-entry.mjs [--source PORT | --run DEMO_PORT]
// Read-only studio. The browser creates all packages locally. No desktop program or downloaded script runs.
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { unzipSync, strFromU8 } from "fflate";
import { verifyAV, digest } from "./av-browser-proof.mjs";
import { cards } from "./av-test-cards.mjs";

const apps = ["after-effects", "blender", "davinci", "figma", "minecraft", "photoshop", "premiere-pro"];
const motion = ["after-effects", "blender", "davinci", "premiere-pro"];
const archive = (width, app) => "coverage/plugin-entry/" + width + "-" + app + ".zip";
const headings = {
  "after-effects": [[73,136,245,60], [399,124,642,144]],
  blender: [[88,136,214,60], [439,124,562,144]],
  davinci: [[61,136,268,60], [369,124,703,144]],
  figma: [[88,136,214,60], [439,124,562,144]],
  minecraft: [[16,148,358,119], [299,140,842,280]],
  photoshop: [[87,136,216,60], [436,124,568,144]],
  "premiere-pro": [[78,136,234,60], [413,124,615,144]],
};

await verifyAV("plugin-entry", [
  ...apps.map((p) => "src/app/(launch)/plugins/" + p + "/page.tsx"),
  ...["plugin-entry.tsx", "plugin-entry.module.css", "package.ts", "transfer.ts"].map((p) => "src/components/plugin-entry/" + p),
  "scripts/av-test-cards.mjs",
], [...apps, ...apps.map((app) => app + "-file"), "invalid", "changed"], async ({ page, origin, snap, result, width, button }) => {
  await page.goto(origin + "/api/status");
  const { picture, video } = await cards(page);
  result.picture = digest(picture.buffer);
  result.video = digest(video.buffer);
  result.packages = {};
  for (const app of apps) {
    await page.goto(origin + "/plugins/" + app);
    const heading = page.locator("main h1");
    await heading.waitFor();
    await snap(app);
    const box = await heading.boundingBox();
    const title = [box.x, box.y, box.width, box.height].map(Math.round);
    const chip = page.getByRole("navigation", { name: "Creative apps" });
    assert.equal(await chip.getByRole("link").count(), apps.length);
    assert.equal(await chip.locator("[aria-current=page]").getAttribute("href"), "/plugins/" + app);
    const source = page.getByLabel("Source media");
    const prepare = button("Prepare ZIP");
    assert(await prepare.isDisabled());
    if (app === "figma") {
      await source.setInputFiles(video);
      await page.getByText("Choose a PNG picture.", { exact: true }).waitFor();
      assert(await prepare.isDisabled());
      await snap("invalid");
    }
    if (app === "minecraft") await page.getByLabel("Replace block").selectOption("orange_wool");
    const file = motion.includes(app) ? video : picture;
    const [dialog] = await Promise.all([page.waitForEvent("filechooser"), button("Choose file").click()]);
    await dialog.setFiles({ ...file, name: "Artist's boat & moon" + (file === video ? ".mp4" : ".png") });
    await prepare.click();
    const save = page.getByRole("link", { name: "Save ZIP" });
    await save.waitFor();
    await save.scrollIntoViewIfNeeded();
    const script = page.locator("main details summary");
    if (await script.count()) await script.click();
    await snap(app + "-file");
    const [download] = await Promise.all([page.waitForEvent("download"), save.click()]);
    assert.equal(download.suggestedFilename(), "studio-" + app + ".zip");
    const bytes = readFileSync(await download.path());
    writeFileSync(archive(width, app), bytes);
    result.packages[app] = { title, hash: digest(bytes) };
    if (app === "minecraft") {
      await page.getByLabel("Replace block").selectOption("blue_wool");
      await prepare.waitFor();
      assert.equal(await save.count(), 0);
      await snap("changed");
    }
    await button("Remove file").click();
    assert(await prepare.isDisabled());
    assert.equal(await source.inputValue(), "");
  }
  await page.getByRole("link", { name: "Explore the API", exact: true }).click();
  await page.waitForURL(origin + "/studio-api");
  result.api = new URL(page.url()).pathname;
}, (r, width) => {
  assert.equal(r.api, "/studio-api");
  for (const app of apps) {
    const pkg = r.packages[app];
    const reference = headings[app][width === 390 ? 0 : 1];
    assert(pkg.title.every((x, i) => Math.abs(reference[i] - x) <= 1), app + " title " + pkg.title);
    const bytes = readFileSync(archive(width, app));
    assert.equal(pkg.hash, digest(bytes));
    assert(bytes.length < 2_000_000);
    let total = 0;
    const files = unzipSync(bytes, { filter: (f) => {
      total += f.originalSize;
      assert(total < 3_000_000 && f.compression === 0);
      return true;
    } });
    for (const path of Object.keys(files)) assert(!path.includes("..") && /^[a-z_/.]+[0-9]*$/.test(path) || path === "README.txt", path);
    if (app === "minecraft") {
      assert.equal(JSON.parse(strFromU8(files["pack.mcmeta"])).pack.pack_format, 15);
      const png = Buffer.from(files["assets/minecraft/textures/block/orange_wool.png"]);
      assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [64, 64]);
      assert.equal(digest(png), digest(files["pack.png"]));
    } else {
      const video = motion.includes(app);
      const media = video ? "media.mp4" : "media.png";
      assert.equal(digest(files[media]), video ? r.video : r.picture);
      assert(files["README.txt"].length > 75);
      if (app === "figma") {
        const svg = strFromU8(files["artwork.svg"]);
        assert(svg.includes('viewBox="0 0 640 640"'));
        assert(svg.includes("data:image/png;base64," + Buffer.from(files[media]).toString("base64")));
        assert(!svg.includes("<script"));
      } else {
        const python = ["blender", "davinci"].includes(app);
        const code = strFromU8(files[python ? "import.py" : "import.jsx"]);
        assert(code.includes(media) && !code.includes("Artist") && !code.includes("http"));
        assert(code.includes({ blender: "images.load", davinci: "ImportMedia", "premiere-pro": "importFiles", "after-effects": "importFile", photoshop: "app.open" }[app]));
      }
    }
  }
});
