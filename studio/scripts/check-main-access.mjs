// Exercise navigation on a disposable loopback install. No model, service or payment requests.
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";

const pages = ["/", "/image", "/video", "/editor"];
const widths = [390, 1440];
const folder = "coverage/main-access/";
const file = (route, width) => folder + width + "-" + (route.slice(1) || "home") + ".png";
const checksum = name => createHash("sha256").update(readFileSync(name)).digest("hex");
const [option, port] = process.argv.slice(2);
const review = folder + "review.json";
const inspect = () => {
  const el = document.activeElement;
  const box = el.getBoundingClientRect();
  const { outline, boxShadow } = getComputedStyle(el);
  return {
    type: el.tagName,
    name: (el.getAttribute("aria-label") || el.getAttribute("title") || el.textContent || el.getAttribute("placeholder") || "").trim().slice(0, 72),
    main: Boolean(el.closest("main")),
    rect: [box.x, box.y, box.width, box.height].map(Math.round),
    visible: box.width > 1 && box.height > 1 && box.right > 0 && box.bottom > 0 && box.left < innerWidth && box.top < innerHeight,
    focus: el.matches(":focus-visible"), outline, boxShadow,
  };
};

if (option) {
  assert(option === "--run" && /^\d+$/.test(port));
  const origin = "http://127.0.0.1:" + port;
  const status = await (await fetch(origin + "/api/status", {redirect:"error"})).json();
  assert(status.demoMode === "off" && !status.pool && !status.remote && !status.viewer && !status.ownerGpu);
  mkdirSync(folder, {recursive:true});
  const results = [];
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
  try {
    for (const width of widths) for (const path of pages) {
      const mobile = width === 390;
      const viewport = {width, height:mobile ? 844 : 900};
      const page = await browser.newPage({viewport, isMobile:mobile, hasTouch:mobile, reducedMotion:"reduce", serviceWorkers:"block"});
      const errors = [];
      page.on("pageerror", e => errors.push(e.message));
      page.on("response", response => { if (response.status() >= 400) errors.push(response.status() + " " + new URL(response.url()).pathname); });
      await page.route("**/*", route => {
        const r = route.request();
        const url = new URL(r.url());
        if (url.origin !== origin || !["GET","HEAD"].includes(r.method())) return route.abort();
        return route.continue();
      });
      const shot = file(path, width);
      try {
        page.setDefaultTimeout(18000);
        const http = await page.goto(origin + path, {waitUntil:"domcontentloaded"});
        assert.equal(http.status(), 200);
        await page.locator("main#content").waitFor({state:"attached"});
        await page.waitForFunction(() => document.querySelector("main")?.innerText.trim().length > 25);
        await page.evaluate(() => document.fonts.ready);
        await page.waitForTimeout(750);
        const sizes = [];
        for (const size of mobile ? [viewport, {width:844,height:390}, viewport] : [viewport]) {
          await page.setViewportSize(size);
          await page.waitForTimeout(240);
          const result = await page.evaluate(() => ({
            width:innerWidth, height:innerHeight,
            overflow:document.documentElement.scrollWidth - innerWidth,
            reduce:matchMedia("(prefers-reduced-motion: reduce)").matches,
            coarse:matchMedia("(pointer: coarse)").matches,
            lang:document.documentElement.lang,
            title:document.title,
            live:document.querySelectorAll("[aria-live], [role=status], [role=alert]").length,
            targets:[...document.querySelectorAll("main a,main button:not([disabled])")].filter(el => {
              const r = el.getBoundingClientRect();
              if (Math.min(r.width,r.height) < 24 || r.x < 0 || r.y < 0 || r.bottom > innerHeight || r.right > innerWidth) return false;
              return el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
            }).length
          }));
          assert.equal(result.width, size.width);
          assert.equal(result.overflow, 0);
          assert(result.reduce && result.coarse === mobile && result.lang && result.title);
          sizes.push(result);
        }
        await page.screenshot({path:shot, animations:"disabled"});
        await page.keyboard.press("Tab");
        const skip = await page.evaluate(inspect);
        assert.equal(skip.name, "Skip to content");
        assert(skip.visible && skip.focus);
        await page.keyboard.press("Enter");
        await page.waitForFunction(() => document.activeElement?.id === "content");
        const order = [];
        for (let i=0;i<5;i++) {
          await page.keyboard.press("Tab");
          await page.waitForTimeout(90);
          const item = await page.evaluate(inspect);
          order.push(item);
        }
        const back = order[3];
        await page.keyboard.press("Shift+Tab");
        const returned = await page.evaluate(inspect);
        assert.deepEqual(errors, []);
        console.log(width,path,sizes.map(r=>r.targets).join(","),order.map(it=>[it.name.slice(0,15),it.visible,it.focus,it.main].join("|")).join(", "));
        results.push({width,path,skip,order,sizes,back,returned,errors,digest:checksum(shot)});
      } catch (error) {
        console.error(width,path,errors,await page.evaluate(inspect));
        await page.screenshot({path:folder+"issue.png"});
        throw error;
      } finally { await page.close(); }
    }
  } finally { await browser.close(); }
  writeFileSync(review, JSON.stringify(results,null,2)+"\n");
}
const rows = JSON.parse(readFileSync(review, "utf8"));
assert.equal(rows.length, pages.length*widths.length);
for (const width of widths) for (const path of pages) {
  const row = rows.find(r => r.width === width && r.path === path);
  assert(row && row.digest === checksum(file(path,width)), path);
  assert.equal(row.skip.name,"Skip to content");
  assert(row.skip.focus && row.skip.visible);
  assert.equal(row.sizes.length,width===390?3:1);
  assert(row.sizes.every(s => s.overflow===0 && s.reduce && s.lang && s.title && s.live > 0 && s.targets > 0));
  assert(row.sizes[0].targets > 0, path + " has no reachable controls");
  assert(row.order[0].main && row.order.every(r=>r.visible && r.focus && r.name), path+" tab order "+JSON.stringify(row.order));
  assert.deepEqual(row.errors,[]);
  assert.equal(row.order[3].name,row.returned.name);
  assert.equal(row.order[3].type,row.returned.type);
  assert(row.returned.visible && row.returned.focus);
}
console.log("Keyboard, skip link, touch, rotation and reduced motion passed for", rows.length, "views.");
