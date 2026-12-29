// node scripts/check-creator-profiles.mjs [--source PORT | --run DEMO_PORT]
// Only local pages, original drawings, viewer-scoped drafts and read-only navigation.
// The order is the numbered mapping in docs/full-studio/creator-profiles.md.
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { verifyAV, digest } from "./av-browser-proof.mjs";

const routes = [
  "breakwater/guides/light",
  "breakwater/guides/timing",
  "breakwater/guides/pan",
  "breakwater",
  "paper-wing",
  "red-earth",
  "sunroom",
  "field-lines",
  "wayfinder/projects/study-wayfinder",
  "paper-wing/guides/scale",
  "paper-wing/guides/depth",
  "paper-wing/guides/boards",
  "parallax",
  "wayfinder",
  "cirrus",
  "saffron",
  "stillwater",
  "red-earth/guides/path",
  "red-earth/guides/warmth",
  "red-earth/guides/ink",
  "resonance",
  "umbra",
  "low-tide",
  "northwind",
  "solstice",
  "/ai-avatar-generator",
  "/ai-influencer-studio",
  "/character",
  "/soul-intro",
  "/talents-intro"
].map((p) => p.startsWith("/") ? p : "/creators/" + p);
const picture = (width, key) => "coverage/creator-profiles/" + width + "-" + key + ".svg";
const revised = "A red ferry crossing a bay at sunset in a collage of hand-painted paper.";
const states = ["directory", "following", "practice", "saved", "project", "next", "portfolio", "drawing", "sheet", "conflict", "image"];
const paths = [
  "src/app/(launch)/creators/[[...path]]/page.tsx",
  "src/components/creator-profiles/catalog.ts",
  "src/components/creator-profiles/screen.tsx",
  "src/components/creator-profiles/drawing.ts",
  "src/components/creator-profiles/screen.module.css",
  "src/components/creator-profiles/plan.ts",
  "src/components/creator-profiles/portrait.tsx",
  "src/components/creator-profiles/studio.tsx",
  "src/components/creator-profiles/studio.module.css",
  "src/app/(launch)/ai-avatar-generator/page.tsx",
  "src/app/(launch)/character/page.tsx",
  "src/app/(launch)/soul-intro/page.tsx",
  "src/app/(launch)/talents-intro/page.tsx"
];

await verifyAV("creator-profiles", paths, [...routes.map((_, i) => "route-" + (i + 1)), ...states],
  async ({ origin, page, snap, width, result }) => {
    const main = page.locator("main:visible");
    const button = (name) => main.getByRole("button", { name, exact: true }).first();
    const link = (name) => main.getByRole("link", { name, exact: true }).first();
    const follow = (text) => link(text).click();
    result.previews = 0;
    await page.route("**/*", async (handler) => {
      const request = handler.request();
      const url = new URL(request.url());
      if (["data:", "blob:"].includes(url.protocol)) return handler.continue();
      if (url.origin !== origin) return handler.abort();
      if (["GET", "HEAD"].includes(request.method())) return handler.continue();
      if (request.method() === "POST" && url.pathname.startsWith("/api/") && url.searchParams.get("preview") === "1") {
        result.previews++;
        return handler.fulfill({ status: 503, json: { error: "Preview disconnected" } });
      }
      result.errors.push(url.pathname);
      return handler.abort();
    });

    async function download(key, name) {
      const [d] = await Promise.all([page.waitForEvent("download"), button(name).click()]);
      const drawing = readFileSync(await d.path(), "utf8");
      const info = await page.evaluate((source) => {
        const doc = new DOMParser().parseFromString(source, "image/svg+xml");
        const el = doc.documentElement;
        if (doc.querySelector("parsererror,script,foreignObject,image") || el.nodeName !== "svg") return null;
        return [+el.getAttribute("width"), +el.getAttribute("height"), doc.querySelectorAll("path").length];
      }, drawing);
      assert(info && info[2] > 2);
      writeFileSync(picture(width, key), drawing);
      return { info, hash: digest(drawing) };
    }

    result.headings = [];
    for (const [index, route] of routes.entries()) {
      const response = await page.goto(origin + route);
      assert(response.ok(), route);
      const isProfile = /^\/creators\/[^/]+$/.test(route);
      const heading = main.locator(isProfile ? "section h2" : "h1").first();
      if (index === 26) await button("Shuffle").waitFor();
      else await heading.waitFor();
      await snap("route-" + (index + 1));
      const box = await (index === 26 ? button("Shuffle") : heading).boundingBox();
      result.headings.push([box.x, box.y, box.width, box.height].map(Math.round));
      if (isProfile) {
        assert.equal(await main.locator('a[href*="/projects/"]').count(), 3);
        assert.equal(await main.locator('a[href*="/guides/"]').count(), 3);
      }
      if (route.includes("/guides/")) {
        assert.equal(await main.getByRole("checkbox").count(), 3);
        assert.equal(await main.getByRole("link", { name: "View project" }).count(), 1);
      }
    }

    await page.goto(origin + routes[3]);
    await button("Follow").click();
    await button("Guides").click();
    assert.equal(await main.locator('a[href*="/projects/"]').count(), 0);
    await main.locator('a[href*="/guides/"]').first().click();
    await button("Save guide").click();
    await main.getByLabel("Step 1 complete").check();
    await page.reload();
    await button("Saved guide").waitFor();
    result.checked = await main.getByLabel("Step 1 complete").isChecked();
    result.progress = await main.getByRole("progressbar").evaluate((el) => el.value);
    await main.getByLabel("Step 1 complete").scrollIntoViewIfNeeded();
    await snap("practice");
    await follow("Next guide");
    await page.waitForURL(origin + routes[1]);
    await snap("next");
    await follow("Close guide");
    await page.waitForURL(origin + "/creators");
    await snap("directory");
    await button("Following").click();
    await link("Breakwater").waitFor();
    result.followed = await main.locator('a[href="/creators/breakwater"]').count();
    await snap("following");
    await button("Saved guides").click();
    await main.locator('a[href="' + routes[0] + '"]').waitFor();
    await snap("saved");

    await page.goto(origin + routes[8]);
    await button("Play motion").click();
    assert.equal(await main.locator("svg[data-moving=true]").count(), 1);
    await button("Pause motion").click();
    await button("Save project").click();
    result.study = await download("study", "Save drawing");
    await snap("project");
    const words = main.getByLabel("Starting prompt");
    await words.fill(revised);
    await follow("Review in Video");
    await page.waitForURL((url) => url.pathname === "/video" && url.searchParams.get("prompt") === revised);
    await page.waitForFunction((t) => [...document.querySelectorAll("textarea,[contenteditable]")].some((el) => (el.value || el.innerText)?.includes(t)), revised);
    result.remix = new URL(page.url()).pathname;
    await page.goto(origin + "/creators");
    await button("Saved projects").click();
    await link("Last crossing").waitFor();
    await page.getByLabel("Search collections").fill("Wayfinder");
    result.saved = await main.locator('a[href*="/projects/"]').count();
    await snap("portfolio");

    await page.goto(origin + routes[25]);
    await button("Next portrait").click();
    await follow("Edit portrait 2");
    await button("Brick").click();
    await button("Dusk").click();
    await button("Bun").click();
    const glasses = button("Round glasses");
    if (await glasses.getAttribute("aria-pressed") !== "true") await glasses.click();
    await page.reload();
    await main.locator('button[aria-pressed="true"]').first().waitFor();
    await page.waitForFunction(() => [...document.querySelectorAll('button[aria-pressed=true]')].some((el) => el.innerText === "Brick"));
    result.design = await main.locator('button[aria-pressed="true"]').allTextContents();
    result.portrait = await download("portrait", "Download SVG");
    await snap("drawing");
    await button("Review in Character Sheet").click();
    await page.waitForURL(/\/character-sheet\?mode=describe/);
    const subject = page.getByRole("textbox", { name: "Who is in the scene?" });
    await page.waitForFunction(() => [...document.querySelectorAll("textarea")].some((el) => el.value.includes("brick jacket")));
    result.sheet = await subject.inputValue();
    await snap("sheet");
    await page.goto(origin + routes[27]);
    await button("Gold").click();
    await button("Review in Character Sheet").click();
    await button("Replace description").waitFor();
    await snap("conflict");
    await button("Cancel").click();
    await follow("Review in Image");
    await page.waitForURL((u) => u.pathname === "/image" && u.searchParams.get("prompt")?.includes("gold jacket"));
    result.image = new URL(page.url()).searchParams.get("prompt");
    await snap("image");
    await page.goto(origin + "/character-sheet");
    await subject.waitFor();
    result.preserved = await subject.inputValue();
  }, (r, width) => {
    assert.equal(r.headings.length, 30);
    const phone = width === 390;
    const lines = { 1: 3, 2: 4, 3: 3, 10: 4, 11: 3, 12: 4, 18: 6, 19: 4, 20: 5 };
    for (const [index, [x, y, w, h]] of r.headings.entries()) {
      const n = index + 1;
      assert(x >= 0 && x + w <= width + 1 && y >= 0 && h > 0, "Heading " + n);
      if (n in lines) assert.deepEqual([x, y, w, h], phone ? [25, 86, 340, 36 * lines[n]] : [73, 113, 918, n === 18 ? 144 : 96], "Guide " + n);
      else if (n <= 25 && n !== 9) assert.deepEqual([x, y, w, h], phone ? [16, 603, 346, 18] : [404, 332, 1000, 16], "Shelf " + n);
      else if (n === 9) assert.deepEqual([x, y, h], phone ? [16, 343, 24] : [32, 685, 28], "Project");
    }
    assert(r.checked && r.followed === 1 && r.progress === 1 && r.saved === 1);
    assert.equal(r.remix, "/video");
    assert.deepEqual(r.study.info.slice(0, 2), [1200, 700]);
    assert.deepEqual(r.portrait.info.slice(0, 2), [720, 900]);
    for (const key of ["portrait", "study"]) assert.equal(digest(readFileSync(picture(width, key))), r[key].hash);
    for (const word of ["Bun", "Brick", "Dusk", "Round glasses"]) assert(r.design.includes(word));
    assert.match(r.sheet, /brick jacket/);
    assert.equal(r.sheet, r.preserved);
    assert.match(r.image, /gold jacket/);
  });
