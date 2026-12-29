import { describe, expect, it } from "vitest";
import { encode, paletteFile, pixels, sample, steps, words } from "@/lib/pixel-art";

describe("Mini Pixel Art sampling", () => {
  it("pads two caption rows and preserves compound words", () => {
    expect(words("Fox's RED, top-down face")).toEqual(["fox's", "red", "top-down", "face"]);
    const encoded = encode("A top-down constructor", { a: 4, "top-down": 11 });
    expect(encoded).toHaveLength(24);
    expect([...encoded.slice(0, 4)]).toEqual([4n, 11n, 1n, 0n]);
    expect(encoded[12]).toBe(2n);
    expect(encoded.slice(13).every((v) => v === 0n)).toBe(true);
    expect(() => encode("x ".repeat(13), { x: 3 })).toThrow(/12/);
    expect(() => encode("123", {})).toThrow(/simpler/);
  });
  it("runs both conditions on identical noise with stronger guidance for RGB", async () => {
    const times: number[] = [];
    const generate = (seed: number) => sample(seed, async (batch, t) => {
      times.push(t);
      expect(batch.slice(0, 1024)).toEqual(batch.slice(1024));
      return batch.map((v, i) => i < 1024 ? v * 0.6 + 1 : v * 0.6);
    });
    const out = await generate(55);
    expect(times).toHaveLength(steps);
    expect(times.at(-1)).toBeCloseTo(0.05);
    expect(out).toEqual(await generate(55));
    expect(out).not.toEqual(await generate(54));
    const result = await sample(3, async () => new Float32Array(2048).fill(1, 0, 1024));
    expect(result[767]).toBe(1.5);
    expect(result[768]).toBe(1);
  });
  it("snaps visible pixels to the palette and preserves transparent ones", () => {
    const palette = new Uint8Array(paletteFile.size);
    palette.set([255, 255, 0], 3);
    const z = new Float32Array(1024).fill(-1);
    z[0] = z[256] = 0.9;
    z[768] = 0;
    expect([...pixels(z, palette).slice(0, 8)]).toEqual([255, 255, 0, 255, 0, 0, 0, 0]);
    z[768] = -1;
    expect(() => pixels(z, palette)).toThrow(/empty/);
    z[0] = NaN;
    expect(() => pixels(z, palette)).toThrow(/incomplete/);
  });
});
