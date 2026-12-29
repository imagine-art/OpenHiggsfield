import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { manifest, notebook } from "../scripts/build-colab.mjs";
import { checkColabOwner, pairColab, parseColabCode } from "@/lib/gpu/colab-transport";
import { GET } from "@/app/api/gpu/colab/route";

const origin = "https://test-8787-colab.googleusercontent.com";
const now = 1_800_000_000_000;
const code = (changes = {}) => Buffer.from(JSON.stringify({
  origin, expires: now / 1000 + 120, session: "a".repeat(32), secret: "b".repeat(43), ...changes,
})).toString("base64url");

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("Colab notebook", () => {
  it("ships exactly the generated notebook with only the required files", async () => {
    const saved = readFileSync("notebooks/OpenHiggsfield-Colab.ipynb", "utf8");
    expect(saved).toBe(notebook());
    expect(await (await GET()).text()).toBe(saved);
    const tasks = Object.values(manifest());
    expect(JSON.parse(saved).cells[1].source[1]).toMatch(/^model = "Z-Image Turbo" # @param \["Z-Image Turbo"/);
    expect(tasks).toHaveLength(7);
    expect(tasks.map(t => t.kind)).toEqual(["image", "upscale", "video", "image", "edit", "image", "audio"]);
    expect(tasks[4].files).toEqual(tasks[3].files);
    expect(tasks[4].graph).toEqual(JSON.parse(readFileSync("workflows/comfyui/z-image-turbo-i2i.json", "utf8")));
    expect(tasks.map((t) => Object.keys(t.files).length)).toEqual([1, 1, 3, 3, 3, 4, 1]);
    expect(new Set(tasks.slice(0, 6).flatMap((t) => Object.keys(t.files))).size).toBe(11);
    expect(new Set(tasks.flatMap((t) => Object.keys(t.files))).size).toBe(12);
    expect(tasks[6]).toMatchObject({ name: "ACE-Step 1.5 Turbo", licence: "MIT", kind: "audio" });
    expect(tasks[6].graph["94"].inputs).toMatchObject({ tags: "", lyrics: "[Instrumental]", duration: 30 });
    expect(JSON.parse(saved).cells.every((c: { outputs?: unknown[] }) => !c.outputs?.length)).toBe(true);
  });
});

describe("Colab pairing", () => {
  it("accepts only fresh codes for the exact HTTPS proxy host", () => {
    expect(parseColabCode(code(), now).origin).toBe(origin);
    for (const bad of [origin + ".example.org", origin + "/path", origin + "?secret", origin + "@evil.test", origin.replace("8787", "8188"), origin.replace("https", "http"), "https://googleusercontent.com", "http://localhost:3000"]) {
      expect(() => parseColabCode(code({ origin: bad }), now)).toThrow();
    }
    for (const change of [{ expires: now / 1000 }, { expires: now / 1000 + 121 }, { secret: "x" }, { session: "x" }]) {
      expect(() => parseColabCode(code(change), now)).toThrow();
    }
  });

  it("refuses guests, shared studios and non-local studios", async () => {
    vi.stubGlobal("location", { origin: "https://studio.example" });
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    await expect(checkColabOwner()).rejects.toThrow();
    expect(fetch).not.toHaveBeenCalled();
    vi.stubGlobal("location", { origin: "http://localhost:3000" });
    for (const viewer of [{ owner: false }, { owner: true, publicSignup: true }]) {
      fetch.mockResolvedValueOnce(Response.json(viewer));
      await expect(checkColabOwner()).rejects.toThrow();
    }
  });

  it("never releases a code to the wrong frame, origin or challenge, or calls a provider on failure", async () => {
    vi.useFakeTimers({ now });
    const opener = { closed: false, postMessage: vi.fn() };
    const win = Object.assign(new EventTarget(), { opener });
    vi.stubGlobal("window", win);
    vi.stubGlobal("location", { origin: "http://localhost:3000" });
    const fetch = vi.fn().mockResolvedValue(Response.json({ owner: true, publicSignup: false }));
    vi.stubGlobal("fetch", fetch);
    const result = expect(pairColab(code(), new AbortController().signal, vi.fn())).rejects.toThrow(/step 4/);
    await vi.advanceTimersByTimeAsync(10);
    const hello = opener.postMessage.mock.calls[0][0].hello;
    for (const [source, from, ready] of [[{}, origin, hello], [opener, origin + ".test", hello], [opener, origin, "wrong"]]) {
      win.dispatchEvent(Object.assign(new Event("message"), { source, origin: from, data: { ready } }));
    }
    await vi.advanceTimersByTimeAsync(10_000);
    await result;
    expect(opener.postMessage.mock.calls).toEqual([[{ hello }, origin]]);
    expect(fetch.mock.calls.map(([url]) => url)).toEqual(["/api/auth/me"]);
  });
});
