// Start a private local demo server with an empty data directory before running.
// CHROMIUM_PATH=/path/to/chrome node scripts/check-studio-layout.mjs [port] [--catalog | --all | /route ...]
// --catalog checks app and starter URLs from a production build. --all also covers studio routes.
import { HUB_MODES, modeHref } from "../src/lib/hubs.ts";
import { chromium } from "playwright-core";
import { mkdirSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const [, , port = "3000", ...requested] = process.argv;
if (!/^\d+$/.test(port)) throw new Error("Expected a loopback port number.");
const origin = "http://127.0.0.1:" + port;
const status = await fetch(origin + "/api/status", { redirect: "error" });
if ((await status.json()).demoMode !== "on") throw new Error("Start the server with FUOBE_DEMO_MODE=on.");
const routes = new Set(readdirSync("src/app/(studio)", { recursive: true })
  .map(file => file.replaceAll("\\", "/"))
  .filter(file => /(^|\/)page\.tsx$/.test(file) && !file.includes("["))
  .map(file => "/" + file.replace(/\([^)]+\)\//g, "").replace(/\/?page\.tsx$/, "")));
for (const [hub, modes] of Object.entries(HUB_MODES)) {
  for (const mode of modes) routes.add(modeHref(hub, mode.id));
}
if (requested.includes("--catalog") || requested.includes("--all") || requested.some(path => !routes.has(path))) {
  const manifest = JSON.parse(readFileSync(".next/prerender-manifest.json", "utf8"));
  const catalog = Object.entries(manifest.routes)
    .filter(([, entry]) => entry.srcRoute?.endsWith("/[id]"))
    .map(([path]) => path);
  if (!catalog.length) throw new Error("Build the production app before checking catalog pages.");
  for (const path of catalog) routes.add(path);
  if (requested.length === 1 && requested[0] === "--catalog") requested.splice(0, 1, ...catalog);
  if (requested.length === 1 && requested[0] === "--all") requested.length = 0;
}
if (requested.some(path => !routes.has(path))) throw new Error("Expected known studio routes.");
const output = "coverage/studio-layout";
mkdirSync(output, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
try {
  // Connect initiates a hardware check. The server limits each machine to one check per ten seconds.
  let nextConnect = 0;
  const screens = [[375, 812], [768, 1024], [1440, 900]];
  await Promise.all(screens.map(async ([width, height]) => {
    const context = await browser.newContext({
      viewport: { width, height }, isMobile: width === 375, hasTouch: width < 1000,
      reducedMotion: "reduce", serviceWorkers: "block",
    });
    await context.route("**/*", route => {
      const url = new URL(route.request().url());
      return url.origin === origin ? route.continue() : route.abort();
    });
    for (const path of requested.length ? requested : routes) {
      if (path === "/connect") {
        const start = Math.max(Date.now(), nextConnect);
        nextConnect = start + 12000;
        await new Promise(resolve => setTimeout(resolve, Math.max(0, start - Date.now())));
      }
      const page = await context.newPage();
      const errors = new Set();
      page.on("pageerror", error => errors.add(error.message));
      page.on("response", r => {
        if (r.status() >= 400) errors.add(r.status() + " " + new URL(r.url()).pathname);
      });
      const id = width + "-" + (path.slice(1).replaceAll("/", "_") || "home");
      try {
        await page.goto(origin + path, { waitUntil: "domcontentloaded" });
        await page.waitForLoadState("load", { timeout: 10000 });
        await page.evaluate(() => document.fonts.ready);
        await page.waitForTimeout(1400);
        const issues = await page.evaluate(() => {
          const found = [];
          if (document.documentElement.scrollWidth > innerWidth) found.push("Horizontal overflow");
          if (!document.body.innerText.trim()) found.push("Empty page");
          const tracking = document.querySelector('input[aria-label="Local tracking clip"]')?.parentElement;
          if (tracking) {
            const bounds = tracking.getBoundingClientRect();
            if (bounds.left < -1 || bounds.right > innerWidth + 1) found.push("Tracking stage outside viewport");
            for (const control of tracking.querySelectorAll("button, [role=alert]")) {
              const box = control.getBoundingClientRect();
              if (box.width && (box.left < bounds.left - 1 || box.right > bounds.right + 1 ||
                  box.top < bounds.top - 1 || box.bottom > bounds.bottom + 1)) found.push("Clipped tracking control");
            }
          }
          const colab = [...document.querySelectorAll("button")].find(button => button.innerText === "Colab");
          if (location.pathname === "/upscale/video" && colab) found.push("Image upscaler offered for video");
          for (const element of document.querySelectorAll("h1,h2,h3,button,a,[role=tab]")) {
            if (element.clientWidth < 8 || element.scrollWidth <= element.clientWidth + 6) continue;
            const css = getComputedStyle(element);
            if (css.clipPath === "inset(50%)" && css.position === "absolute") continue;
            if (css.overflowX === "hidden" && (element.tagName === "H1" || css.textOverflow !== "ellipsis") && element.innerText.trim())
              found.push("Clipped control or heading " + element.innerText.slice(0, 60));
          }
          for (const image of document.images) {
            if (image.complete && !image.naturalWidth && image.getBoundingClientRect().width)
              found.push("Missing image " + image.getAttribute("src")?.slice(0, 100));
          }
          return found;
        });
        issues.forEach(issue => errors.add(issue));
        await page.screenshot({ path: join(output, id + ".png"), animations: "disabled" });
      } catch (error) {
        errors.add(error.message);
      } finally {
        await page.close();
      }
      if (errors.size) process.exitCode = 1;
      console.log(id, errors.size ? [...errors] : "OK");
    }
    await context.close();
  }));
} finally {
  await browser.close();
}
