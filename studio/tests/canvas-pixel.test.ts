import { describe, expect, it, vi } from "vitest";
import { checkPixelFiles, checkSprite, drawSprite, pixelSpecs, remainingBytes } from "@/components/studio/pixel-client";
import { pixelInput } from "@/lib/canvas-pixel";
import { tempDir } from "./helpers/temp-dir";

vi.mock("next/server", async (importOriginal) => ({ ...(await importOriginal<typeof import("next/server")>()), connection: async () => {} }));
process.env.FUOBE_DATA_DIR = tempDir("canvas-pixel-");
process.env.COMFYUI_URL = "http://127.0.0.1:9";
const { connectionError, getTemplate, planCanvas } = await import("@/lib/catalog/canvas");
const { createCanvas, getCanvas, parseGraph, runCanvas } = await import("@/server/canvas");
const { feedsOf, nodeRecipe, rowRecipe } = await import("@/components/canvas/kinetic-node");
const { RecipeSchema } = await import("@/lib/motion/recipe");
const { docFiles } = await import("@/lib/motion/kinetic-doc");

const url = "/api/files/uploads/2026-12-28/sprite.png";
const graph = () => getTemplate("pixel-film")!.build("open");

describe("Pixel art film", () => {
  it.each(["open", "cloud"] as const)("has no provider work even when %s is selected", (engineMode) => {
    const g = getTemplate("pixel-film")!.build(engineMode);
    expect(g.nodes.some(n => n.data.modelId)).toBe(false);
    for (const edge of g.edges) expect(connectionError({ ...g, edges: g.edges.filter(e => e !== edge) }, edge)).toBeNull();
    expect(planCanvas(g, { engineMode })).toMatchObject({ errors: [], steps: [], costUsd: 0 });
  });

  it("accepts text and passes a saved transparent sprite directly to Kinetic", () => {
    const g = graph();
    const sprite = g.nodes.find(n => n.id === "sprite")!;
    const input = pixelInput(g, sprite.id, sprite.data);
    expect(input).toMatchObject({ caption: "Green cactus in a red clay pot", seed: 42, result: null });
    expect(feedsOf(g, "titles", () => null).missing).toBe("image");
    sprite.data.url = url;
    sprite.data.pixelSignature = input.signature;
    const stored = parseGraph(g)!;
    expect(stored.edges).toHaveLength(4);
    const board = createCanvas({ graph: stored });
    expect(runCanvas(board.id)).toMatchObject({ items: [], ran: [], errors: [], costUsd: 0 });
    const saved = getCanvas(board.id)!.pages[0].graph;
    const f = feedsOf(saved, "titles", () => null);
    expect(f).toMatchObject({ image: url, missing: null, waiting: false });
    const base = nodeRecipe(saved.nodes.find(n => n.id === "titles")!.data);
    const film = RecipeSchema.parse(rowRecipe(base, f.rows[0], f.image, f.video));
    expect(film).toMatchObject({ scene: "marketing/starburst", media: { product: url }, fields: { headline: "Stay sharp" }, size: "1:1", duration: 4 });
    expect(docFiles(film)).toEqual([url]);
  });

  it("reuses the sprite for title revisions and rejects stale, changed or nonlocal pictures", () => {
    const g = graph();
    const sprite = g.nodes.find(n => n.id === "sprite")!;
    const input = () => pixelInput(g, sprite.id, sprite.data);
    sprite.data.pixelSignature = input().signature;
    sprite.data.url = url;
    g.nodes.find(n => n.id === "title")!.data.text = "Happy birthday";
    expect(input().result).toBe(url);
    sprite.data.url = "https://example.invalid/sprite.png";
    expect(input().result).toBeNull();
    sprite.data.url = url;
    sprite.data.params = { seed: 24 };
    expect(input().result).toBeNull();
    sprite.data.params.seed = 42;
    g.nodes.find(n => n.id === "prompt")!.data.text = "A small pumpkin";
    expect(feedsOf(g, "titles", () => null).missing).toBe("image");
  });

  it("does not connect browser output to a server job", () => {
    const g = graph();
    const other = getTemplate("motion-postcard")!.build("open").nodes.find(n => n.id === "still")!;
    g.nodes.push(other);
    expect(connectionError(g, { source: "sprite", target: other.id, targetHandle: "images" })).toMatch(/Kinetic/);
  });
});

describe("Browser model consent", () => {
  it("counts only unselected files and rejects duplicates and incorrect sizes", () => {
    const files = pixelSpecs.map(s => ({ name: s.name, size: s.size }) as File);
    expect(files).toHaveLength(5);
    expect(remainingBytes([])).toBe(62_464_805);
    expect(remainingBytes(files.slice(0, 4))).toBe(files[4].size);
    checkPixelFiles(files);
    expect(remainingBytes(files)).toBe(0);
    expect(() => checkPixelFiles([files[0], files[0]])).toThrow(/original files/);
    expect(() => checkPixelFiles([new File([], files[0].name)])).toThrow(/original files/);
  });

  it("won't start a worker after Stop or before the entire download is approved", async () => {
    const ctl = new AbortController();
    const opts = { caption: "Green cactus", seed: 42, files: [], approvedBytes: 0, signal: ctl.signal, progress: () => {} };
    await expect(drawSprite(opts)).rejects.toThrow(/download size/);
    ctl.abort();
    await expect(drawSprite({ ...opts, approvedBytes: remainingBytes([]) })).rejects.toMatchObject({ name: "AbortError" });
  });

  it("validates the caption and reproducible unsigned seed", () => {
    for (const caption of ["", "!", "a ".repeat(13), "a".repeat(201)]) expect(() => checkSprite(caption, 42)).toThrow(/English/);
    for (const seed of [-1, 3.5, 4294967296]) expect(() => checkSprite("Cat", seed)).toThrow(/whole seed/);
    checkSprite("Green cactus", 4294967295);
  });
});
