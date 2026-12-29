import { createHash } from "node:crypto";
import { link, mkdir, mkdtemp, readFile, readdir, realpath, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { compactBytes } from "@/lib/ai-setup/starter-install";
import { fileChoices, pickFiles } from "@/lib/gpu/model-variants";
import { loadIndex } from "@/server/gpu/index-file";
import { modelDirectory, revision, starterFiles, starterProgress, total, transfer, videoFiles } from "@/server/gpu/starter-install";
import pins from "../workflows/comfyui/model-pins.json";

let home: string, root: string;
const original = "abcdef";
const file = { folder: "vae", name: "clip.safetensors", size: 6, sha: createHash("sha256").update(original).digest("hex") };
const signal = () => new AbortController().signal;
const location = () => join(root, "vae", file.name);
const temp = () => join(root, "vae", "." + file.name + ".openhiggsfield-part");

beforeEach(async () => {
  home = await realpath(await mkdtemp(join(tmpdir(), "starter-ui-")));
  root = join(home, "ComfyUI", "models");
  await mkdir(root, { recursive: true });
  await writeFile(join(home, "ComfyUI", "main.py"), "");
});

afterEach(async () => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  await rm(home, { recursive: true, force: true });
});

describe("verified local starter pack", () => {
  it("is the exact compact variant for text, edit, palette and storyboard graphs", () => {
    const index = loadIndex();
    const expected = starterFiles.map((f) => f.folder + "/" + f.name);
    expect(total).toBe(12168299735);
    expect(compactBytes).toBe(total);
    for (const f of starterFiles) {
      const pin = Object.entries(pins).find(([url]) => url.toLowerCase().includes("z_image_turbo/resolve/") && url.endsWith("/" + f.name) || url.includes("Z-Image-Turbo/resolve/") && url.endsWith("/" + f.name))?.[1];
      expect(pin).toMatchObject({ sha256: f.sha, revision, sizeBytes: f.size });
    }
    for (const workflow of ["z-image-turbo-t2i", "z-image-turbo-i2i", "palette-zimage-hex", "grid-zimage-contact-sheet", "mixed-media-zimage-frames", "soul-cast-sheet-zimage"]) {
      const choices = fileChoices(index, workflow);
      const actual = pickFiles(choices, { variants: true, has: (key) => expected.includes(key) || !key.includes("z_image_turbo_bf16") && !key.includes("qwen_3_4b.safetensors") });
      expect(actual?.variant).toBe("compact");
      expect(actual?.files).toEqual(expect.arrayContaining(expected));
    }
  });

  it("finds a single installation and leaves multiple choices for the owner", async () => {
    expect(await modelDirectory("", home)).toBe(root);
    await mkdir(join(home, "Documents/ComfyUI/models"), { recursive: true });
    await mkdir(join(home, "Documents/ComfyUI/user"));
    expect(await modelDirectory("", home)).toBeUndefined();
    expect(await modelDirectory(join(home, "ComfyUI"), home)).toBe(root);
    expect(await modelDirectory("relative", home)).toBeUndefined();
  });

  it("can retry a connection failure before the first byte without requesting a range", async () => {
    const offline = vi.fn(async () => { throw new Error("offline"); });
    await expect(transfer(root, file, signal(), vi.fn(), offline)).rejects.toThrow("offline");
    expect(await readFile(temp(), "utf8")).toBe("");

    const retry = vi.fn<typeof fetch>(async () => new Response(original));
    await transfer(root, file, signal(), vi.fn(), retry);
    expect(retry).toHaveBeenCalledTimes(1);
    expect(retry.mock.calls[0][1]?.headers).toEqual({});
    expect(await readFile(location(), "utf8")).toBe(original);
    expect(await readdir(join(root, "vae"))).toEqual([file.name]);
  });

  it("refuses to resume an empty partial linked to another file", async () => {
    await mkdir(join(root, "vae"));
    const other = join(home, "other");
    await writeFile(other, "");
    await link(other, temp());
    const download = vi.fn(async () => new Response(original));
    await expect(transfer(root, file, signal(), vi.fn(), download)).rejects.toThrow(/temporary/);
    expect(download).not.toHaveBeenCalled();
    expect(await readFile(other, "utf8")).toBe("");
  });

  it("resumes a short file with exactly the missing range, never overwrites or downloads it again", async () => {
    const short = vi.fn(async () => new Response("abc"));
    await expect(transfer(root, file, signal(), vi.fn(), short)).rejects.toThrow(/early/);
    expect(await readFile(temp(), "utf8")).toBe("abc");
    const resumed = vi.fn(async () => new Response("def", { status: 206, headers: { "content-range": "bytes 3-5/6" } }));
    const update = vi.fn();
    await transfer(root, file, signal(), update, resumed);
    expect(resumed).toHaveBeenCalledWith(expect.stringContaining(revision), expect.objectContaining({ headers: { Range: "bytes=3-" }, credentials: "omit" }));
    expect(update.mock.calls).toEqual([[3, true], [6, false]]);
    expect(await readFile(location(), "utf8")).toBe(original);
    expect(await readdir(join(root, "vae"))).toEqual([file.name]);
    await transfer(root, file, signal(), update, resumed);
    expect(resumed).toHaveBeenCalledTimes(1);
    await writeFile(location(), "ABCDEF");
    await expect(transfer(root, file, signal(), vi.fn(), resumed)).rejects.toThrow(/verification/);
    expect(await readFile(location(), "utf8")).toBe("ABCDEF");
  });

  it("rejects a wrong digest, prevents a partial file escaping and leaves unrelated content alone", async () => {
    await expect(transfer(root, file, signal(), vi.fn(), async () => new Response("badbad"))).rejects.toThrow(/verification/);
    expect(await readdir(join(root, "vae"))).toEqual([]);
    await writeFile(join(home, "keep"), "secret");
    await symlink(join(home, "keep"), temp());
    await expect(transfer(root, file, signal(), vi.fn(), vi.fn())).rejects.toThrow(/temporary/);
    expect(await readFile(join(home, "keep"), "utf8")).toBe("secret");
  });

  it("rejects a symlink directory and will not duplicate another installer’s download", async () => {
    await symlink(home, join(root, "vae"));
    await expect(transfer(root, file, signal(), vi.fn(), vi.fn())).rejects.toThrow(/shortcut/);
    await rm(join(root, "vae"));
    await mkdir(join(root, "vae"));
    await writeFile(join(root, "vae", "." + file.name + ".other-download"), "abc");
    await expect(transfer(root, file, signal(), vi.fn(), vi.fn())).rejects.toThrow(/Another app/);
  });

  it("never downloads on read, joins two tabs and cancels only the active job", async () => {
    vi.stubEnv("FUOBE_COMFYUI_DIR", join(home, "ComfyUI"));
    const download = vi.fn((_url: string, { signal }: RequestInit) => new Promise<Response>((_, reject) => {
      signal!.addEventListener("abort", () => reject(new Error("aborted")), { once: true });
    }));
    vi.stubGlobal("fetch", download);
    expect((await starterProgress("status")).state).toBe("available");
    expect(download).not.toHaveBeenCalled();
    const [a, b] = await Promise.all([starterProgress("install"), starterProgress("install")]);
    expect(a.run).toBeTruthy();
    expect(a.run).toBe(b.run);
    await vi.waitFor(() => expect(download).toHaveBeenCalledTimes(1));
    expect((await starterProgress("stop", "different")).state).toBe("checking");
    await starterProgress("stop", a.run);
    await vi.waitFor(async () => expect((await starterProgress("status")).state).toBe("stopped"));
  });
});

it("checks the optional video pack without fetching anything and keeps other pack controls separate", async () => {
  vi.stubEnv("FUOBE_COMFYUI_DIR", join(home, "ComfyUI"));
  const download = vi.fn((_url: string, { signal }: RequestInit) => new Promise<Response>((_, reject) => {
    signal!.addEventListener("abort", () => reject(new Error("aborted")), { once: true });
  }));
  vi.stubGlobal("fetch", download);
  const files = videoFiles();
  expect(files.map(f => f.name)).toEqual(["wan_2.1_vae.safetensors", "umt5-xxl-encoder-Q3_K_S.gguf", "Wan2.1-VACE-1.3B-Q4_K_S.gguf"]);
  expect(await starterProgress("status", undefined, "video")).toMatchObject({ state: "available", total: 4446011446 });
  expect(download).not.toHaveBeenCalled();
  const job = await starterProgress("install", undefined, "video");
  try {
    await vi.waitFor(() => expect(download).toHaveBeenCalledTimes(1));
    expect(download.mock.calls[0][0]).toBe(files[0].url);
    expect((await starterProgress("stop", job.run)).state).toBe("external");
    expect((await starterProgress("status", undefined, "video")).run).toBe(job.run);
  } finally {
    await starterProgress("stop", job.run, "video");
  }
  await vi.waitFor(async () => expect((await starterProgress("status", undefined, "video")).state).toBe("stopped"));
});
