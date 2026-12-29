// Read-only area and handoff checks on a local illustrated owner installation.
import assert from "node:assert/strict";
import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "playwright-core";

const [mode, port, ...extra] = process.argv.slice(2);
const origin = "http://127.0.0.1:" + port;
const output = (name) => join(process.env.AREA_EVIDENCE || "coverage/studio-areas", name);
const widths = [1440, 390];
const areas = ["create", "studios"];
const shots = ["start", "jump", "restore", "empty", "search", "studio"];

async function inspect(browser, width) {
  const page = await browser.newPage({
    viewport: { width, height: width === 390 ? 844 : 960 },
    serviceWorkers: "block", reducedMotion: "reduce",
  });
  const errors = [];
  const results = {};
  page.setDefaultTimeout(20000);
  page.on("pageerror", (e) => errors.push(e.message));
  await page.context().route("**/*", (route) => {
    const req = route.request(), url = new URL(req.url());
    if (url.origin !== origin) return route.abort();
    if (!["GET", "HEAD"].includes(req.method()) && url.pathname.startsWith("/api/")) {
      if (/^\/api\/(providers|jobs|generations|uploads|shares|canvases|assets|folders)/.test(url.pathname)) errors.push("Unexpected write " + url.pathname);
      return route.abort();
    }
    return route.continue();
  });
  const shot = async (name) => {
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(420);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "Horizontal scroll " + name);
    await page.screenshot({ path: output(width + "-" + name + ".png") });
  };
  const go = async (area) => {
    const response = await page.goto(origin + "/" + area, { waitUntil: "domcontentloaded", timeout: 45000 });
    assert.equal(response.status(), 200);
    await page.locator("main h1").first().waitFor();
    await page.waitForTimeout(350);
  };
  try {
    for (const area of areas) {
      await go(area);
      const create = area === "create";
      const scope = create ? "Create" : "Studios";
      const target = create ? "Canvas" : "Upscale";
      const destination = create ? "/canvas" : "/upscale";
      const tabs = page.locator("main nav[aria-label='" + scope + " sections']");
      const sections = await tabs.locator("a[data-section]").evaluateAll((links) => links.map((link) => ({
        hash: link.hash, id: link.dataset.section, present: !!document.getElementById(link.dataset.section),
      })));
      assert.ok(sections.length >= 3);
      assert.ok(sections.every((s) => s.present && s.hash === "#" + s.id));
      assert.equal(new Set(sections.map((s) => s.id)).size, sections.length);
      const links = await page.locator("main [data-reveal] a[href]").evaluateAll((nodes) =>
        [...new Set(nodes.filter((n) => n.getBoundingClientRect().width > 0).map((n) => n.getAttribute("href")))]);
      assert.ok(links.length > 12);
      assert.ok(links.every((href) => href.startsWith("/") && !href.startsWith("//")));
      await shot(area + "-start");
      const section = sections[1];
      const jump = tabs.locator("a[href='" + section.hash + "']");
      await jump.click();
      await page.waitForURL((u) => u.hash === section.hash);
      await page.waitForFunction((id) => document.querySelector("main a[data-section='" + id + "']")?.getAttribute("aria-current") === "true", section.id);
      await shot(area + "-jump");
      const geometry = await tabs.evaluate((nav, id) => {
        const { top, bottom } = nav.getBoundingClientRect();
        const y = document.getElementById(id).getBoundingClientRect().top;
        return { top: Math.round(top), bottom: Math.round(bottom), section: Math.round(y) };
      }, section.id);
      assert.ok(geometry.section >= geometry.bottom - 4 && geometry.section <= geometry.bottom + 78, JSON.stringify(geometry));
      await page.reload({ waitUntil: "domcontentloaded" });
      await page.waitForFunction((id) => document.querySelector("main a[data-section='" + id + "']")?.getAttribute("aria-current") === "true", section.id);
      await shot(area + "-restore");
      await go(area);
      await page.locator("main header").getByRole("button", { name: /^Search/ }).click();
      const dialog = page.getByRole("dialog").filter({ has: page.getByRole("combobox") });
      await dialog.getByRole("button", { name: new RegExp("^Searching in " + scope) }).waitFor();
      const search = dialog.getByRole("combobox");
      await search.fill("absenttools46295");
      await dialog.getByText(/Nothing matches/).waitFor();
      await shot(area + "-empty");
      await dialog.getByRole("button", { name: "Clear search", exact: true }).click();
      await search.fill(target);
      const item = dialog.getByRole("option").filter({ hasText: new RegExp("^" + target, "i") }).first();
      await item.waitFor();
      await shot(area + "-search");
      await item.click();
      await page.waitForURL((u) => u.pathname === destination);
      await page.locator("main h1").first().waitFor();
      await shot(area + "-studio");
      await page.goBack();
      await page.waitForURL((u) => u.pathname === "/" + area);
      if (create) {
        await page.locator("main header a[href='/?new=1']:visible").click();
        await page.waitForURL((u) => u.pathname === "/");
        await page.locator("main textarea:visible").first().waitFor();
        await shot("new");
      }
      results[area] = { sections, links: links.length, geometry, target: destination, restored: true, back: true };
    }
    assert.deepEqual(errors, []);
    return results;
  } catch (error) {
    await page.screenshot({ path: output(width + "-failure.png") }).catch(() => {});
    console.error(errors, page.url().split("?")[0], (await page.locator("body").innerText().catch(() => "")).slice(0, 490));
    throw error;
  } finally {
    await page.close();
  }
}

if (mode) {
  assert.ok(mode === "--run" && /^\d+$/.test(port) && Number(port) > 0 && Number(port) < 65536 && !extra.length);
  const status = await (await fetch(origin + "/api/status", { redirect: "error" })).json();
  assert.ok(!status.pool && !status.remote && !status.ownerGpu && !status.viewer, "Use an isolated local owner copy.");
  await mkdir(output(""), { recursive: true });
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ["--disable-background-networking"] });
  try {
    const checks = {};
    for (const width of widths) checks[width] = await inspect(browser, width);
    await writeFile(output("checks.json"), JSON.stringify(checks, null, 2) + "\n");
  } finally {
    await browser.close();
  }
}
const result = JSON.parse(await readFile(output("checks.json"), "utf8"));
for (const width of widths) {
  for (const area of areas) {
    const row = result[width][area];
    assert.ok(row.sections.length >= 3 && row.links > 12 && row.restored && row.back);
    assert.ok(row.geometry.section >= row.geometry.bottom - 4 && row.geometry.section <= row.geometry.bottom + 78);
    assert.equal(row.target, area === "create" ? "/canvas" : "/upscale");
    for (const name of shots) assert.ok((await stat(output(width + "-" + area + "-" + name + ".png"))).size > 10000);
  }
  assert.ok((await stat(output(width + "-new.png"))).size > 10000);
}
console.log(JSON.stringify(result));
