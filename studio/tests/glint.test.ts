import { describe, expect, it } from "vitest";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { Mp3Stream, encodeMp3 } from "@/lib/av/mp3-encode";
import { GLINT_DIGEST } from "@/lib/av/glint";

describe("local WebAssembly audio converter", () => {
  it("ships the pinned MIT binary with its notice and no LAME dependency", () => {
    const wasm = readFileSync("public/vendor/glint-b4b3f45f.wasm");
    expect(createHash("sha256").update(wasm).digest("hex")).toBe(GLINT_DIGEST);
    expect(readFileSync("licenses/glint-MIT.txt", "utf8")).toContain("Copyright (c) 2026 glint contributors");
    expect(readFileSync("package.json", "utf8")).not.toContain("lamejs");
  });

  it("encodes across a non-frame-aligned block boundary without a second header or silence", async () => {
    const samples = Float32Array.from({ length: 44100 }, (_, i) => Math.sin(i / 32) / 3);
    const stream = new Mp3Stream(1, 44100, 192);
    stream.push([samples.subarray(0, 1111)]);
    stream.push([samples.subarray(1111)]);
    const [complete] = await encodeMp3([samples], 44100, 192);
    const [split] = await stream.end();
    expect(Buffer.compare(split, complete)).toBe(0);
    await expect(stream.end()).rejects.toThrow();
    expect(() => stream.push([samples])).toThrow();
  });

  it("isolates concurrent jobs and rejects mismatched channels before conversion", async () => {
    const stream = new Mp3Stream(2, 44100, 320);
    expect(() => stream.push([new Float32Array(10), new Float32Array(8)])).toThrow();
    await expect(stream.end()).rejects.toThrow();
    const samples = Float32Array.from({ length: 44100 }, (_, i) => Math.cos(i / 24) / 5);
    const [mono, stereo] = await Promise.all([encodeMp3([samples], 44100, 96), encodeMp3([samples, samples], 44100, 320)]);
    expect(mono[0][3] >>> 6).toBe(3);
    expect(stereo[0][3] >>> 6).not.toBe(3);
    expect(stereo[0].length).toBeGreaterThan(mono[0].length * 3);
  });
});
