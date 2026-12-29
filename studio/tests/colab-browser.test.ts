import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { createInterface } from "node:readline";
import { once } from "node:events";
import { chromium } from "playwright-core";
import ts from "typescript";
import { expect, it } from "vitest";

// Opt in with the repo's CHROMIUM_PATH. Every origin is intercepted, including Google.
const proxy = "https://local-test-8787-colab.googleusercontent.com";
const studio = "http://localhost:3000";
const notebook = "https://colab.research.google.com";
const script = (file: string) => ts.transpile(readFileSync(file, "utf8"), { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext });

it.runIf(process.env.CHROMIUM_PATH)("opens the studio from an embedded proxy and transfers PNG, MP4 and MP3 bytes through the real gateway", async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, ignoreDefaultArgs: ["--disable-popup-blocking"] });
  try {
    for (const kind of ["image", "video", "audio"]) {
      const path = kind === "audio" ? "/audio/music" : "/" + kind;
      const python = spawn("python3", ["tests/colab_gateway.py", "--browser", kind], { stdio: ["ignore", "pipe", "inherit"] });
      const context = await browser.newContext();
      try {
        const line = createInterface({ input: python.stdout });
        const { port, code } = JSON.parse((await once(line, "line"))[0]);
        const paths: string[] = [];
        await context.route("**/*", async (route) => {
          const request = route.request();
          const { origin, pathname } = new URL(request.url());
          if (origin === notebook) return route.fulfill({ contentType: "text/html", body: `<iframe src="${proxy}"></iframe>` });
          if (origin === studio && pathname === path) return route.fulfill({ contentType: "text/html", body: '<script type="module">import { pairColab } from "/transport.js"; window.pairColab = pairColab;</script>' });
          if (origin === studio && pathname === "/api/auth/me") return route.fulfill({ json: { owner: true, publicSignup: false } });
          if (origin === studio && ["/transport.js", "/sniff"].includes(pathname)) {
            const file = pathname === "/sniff" ? "src/lib/sniff.ts" : "src/lib/gpu/colab-transport.ts";
            return route.fulfill({ contentType: "text/javascript", body: script(file) });
          }
          if (origin !== proxy) return route.abort();
          paths.push(pathname);
          const headers = request.headers();
          const response = await fetch(`http://127.0.0.1:${port}${pathname}`, {
            method: request.method(), body: request.postData(),
            headers: Object.fromEntries(Object.entries(headers).filter(([h]) => ["origin", "x-colab-token", "content-type"].includes(h))),
          });
          await route.fulfill({ status: response.status, headers: Object.fromEntries(response.headers), body: Buffer.from(await response.arrayBuffer()) });
        });
        const page = await context.newPage();
        await page.goto(notebook);
        const opened = context.waitForEvent("page", { timeout: 5000 });
        await page.frameLocator("iframe").getByRole("button").click({ timeout: 5000 });
        const app = await opened;
        await expect.poll(() => app.url()).toBe(studio + path + "#colab");
        await app.waitForLoadState();
        const result = await app.evaluate(async ({ code, kind }) => {
          const { pairColab } = window as unknown as typeof import("../src/lib/gpu/colab-transport");
          const session = await pairColab(code, new AbortController().signal, () => {});
          const output = await session.run("flowers", kind === "video" ? new File(["frame"], "start.png") : undefined);
          session.stop();
          return { type: output.type, size: output.size, gpu: session.info.gpu };
        }, { code, kind });
        expect(result.gpu).toBe("Test GPU");
        expect(result.type).toBe(kind === "video" ? "video/mp4" : kind === "audio" ? "audio/mpeg" : "image/png");
        expect(result.size).toBeGreaterThan(2 ** 20);
        await expect.poll(() => paths).toEqual(["/", "/pair", "/run", "/status", "/stop"]);
        await expect.poll(() => python.exitCode).toBe(0);
      } finally {
        python.kill();
        await context.close();
      }
    }
  } finally {
    await browser.close();
  }
}, 30_000);
