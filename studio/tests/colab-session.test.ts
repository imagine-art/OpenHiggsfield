import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { createInterface } from "node:readline";
import { runInNewContext } from "node:vm";
import { afterEach, expect, it, vi } from "vitest";
import { pairColab, parseColabCode } from "@/lib/gpu/colab-transport";

const python = spawnSync("python3", ["--version"]).status === 0;
const studio = "http://localhost:3000";
afterEach(() => vi.unstubAllGlobals());

// Stand in for the two WindowProxies and Google's authenticated same-origin forwarding.
// Both ends run their real scripts. Only the GPU and the example media bytes are fake.
it.runIf(python).each(["image", "video", "audio", "truncated", "damaged"])("pairs once and checks the %s response over a private channel", async (example) => {
  const kind = example === "video" || example === "audio" ? example : "image";
  const child = spawn("python3", ["tests/colab_gateway.py", "--browser", kind], { stdio: ["ignore", "pipe", "inherit"] });
  const http = fetch;
  try {
    const line = createInterface({ input: child.stdout });
    const { port, code } = JSON.parse((await once(line, "line"))[0]);
    const { origin } = parseColabCode(code);
    const local = "http://127.0.0.1:" + port;
    const page = await (await http(local)).text();
    const routes: string[] = [];
    const bridge = {
      open: vi.fn(() => app),
      onmessage: vi.fn(),
      postMessage(data: unknown, target: string, ports = []) {
        expect(target).toBe(origin);
        bridge.onmessage({ source: app, origin: studio, data, ports });
      },
    };
    const app = Object.assign(new EventTarget(), {
      opener: bridge,
      postMessage(data: unknown, target: string) {
        expect(target).toBe(studio);
        app.dispatchEvent(Object.assign(new Event("message"), { source: bridge, origin, data }));
      },
    });
    const button = { onclick: () => {} };
    runInNewContext(page.split("<script>")[1].split("</script>")[0], {
      window: bridge, document: { getElementById: () => button },
      async fetch(path: string, init: RequestInit) {
        routes.push(path);
        expect(init.mode).toBe("same-origin");
        expect(init.redirect).toBe("error");
        const response = await http(local + path, { ...init, mode: "cors", headers: { ...init.headers, origin } });
        if (example === "truncated" && path === "/status") {
          return new Response((await response.arrayBuffer()).slice(0, -12), { headers: response.headers });
        }
        if (example === "damaged" && path === "/status") {
          const bytes = new Uint8Array(await response.arrayBuffer());
          bytes[bytes.length - 1] ^= 1;
          return new Response(bytes, { headers: response.headers });
        }
        return response;
      },
    });
    button.onclick();
    expect(bridge.open).toHaveBeenCalledWith(studio + (kind === "audio" ? "/audio/music" : "/" + kind) + "#colab", "_blank");
    const send = vi.spyOn(app, "postMessage");
    bridge.onmessage({ source: {}, origin: studio, data: { hello: "bad" } });
    bridge.onmessage({ source: app, origin: studio + ".evil", data: { hello: "bad" } });
    expect(send).not.toHaveBeenCalled();
    vi.stubGlobal("window", app);
    vi.stubGlobal("location", { origin: studio });
    vi.stubGlobal("fetch", (url: string) => {
      expect(url).toBe("/api/auth/me");
      return Response.json({ owner: true, publicSignup: false });
    });
    vi.stubGlobal("FileReader", class {
      result = "";
      onload = () => {};
      async readAsDataURL(file: File) {
        this.result = "data:image/png;base64," + Buffer.from(await file.arrayBuffer()).toString("base64");
        this.onload();
      }
    });
    const stopped = vi.fn();
    const session = await pairColab(code, new AbortController().signal, stopped);
    expect(session.info.gpu).toBe("Test GPU");
    expect(session.info).not.toHaveProperty("token");
    const result = session.run("flowers", kind === "video" ? new File(["frame"], "start.png") : undefined);
    await expect(session.run("duplicate")).rejects.toThrow(/already running/);
    if (example === "truncated" || example === "damaged") {
      await expect(result).rejects.toThrow(/incomplete/);
    } else {
      const file = await result;
      expect(file.type).toBe(kind === "video" ? "video/mp4" : kind === "audio" ? "audio/mpeg" : "image/png");
      expect(file.size).toBeGreaterThan(2 ** 20);
      session.stop();
    }
    await expect.poll(() => routes).toEqual(["/pair", "/run", "/status", "/stop"]);
    await expect.poll(() => child.exitCode).toBe(0);
    expect(stopped).toHaveBeenCalledOnce();
    await expect(session.run("again")).rejects.toThrow(/disconnected/);
  } finally {
    child.kill();
  }
}, 10_000);
