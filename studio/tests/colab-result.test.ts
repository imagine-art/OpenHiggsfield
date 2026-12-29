import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { checkNotebookFile } from "@/lib/gpu/colab-result";

const video = readFileSync("public/samples/demo-landscape.mp4");
const png = readFileSync("scripts/comfy/fixtures/test.png");
const check = (bytes: Uint8Array, type: string) =>
  checkNotebookFile(new Blob([new Uint8Array(bytes)], { type }), new AbortController().signal);

describe("Colab files before decode", () => {
  it("accepts a 30-second stream of complete MP3 frames and rejects malformed audio", async () => {
    // MPEG-1 Layer III at 48 kHz, 32 kbit/s, mono silence. No recorded material.
    const bytes = new Uint8Array(96 * 1250);
    for (let i = 0; i < bytes.length; i += 96) bytes.set([255, 251, 20, 192], i);
    await expect(check(bytes, "audio/mpeg")).resolves.toBeUndefined();
    await expect(check(bytes.subarray(0, -1), "audio/mpeg")).rejects.toThrow(/incomplete/);
    await expect(check(bytes.subarray(0, 96), "audio/mpeg")).rejects.toThrow(/incomplete/);
    bytes[96] = 0;
    await expect(check(bytes, "audio/mpeg")).rejects.toThrow(/incomplete/);
  });
  it("accepts a complete PNG and MP4", async () => {
    await expect(check(png, "image/png")).resolves.toBeUndefined();
    await expect(check(video, "video/mp4")).resolves.toBeUndefined();
  });

  it("requires complete containers even when browsers can display a partial download", async () => {
    for (const n of [8, 33, png.length - 1]) await expect(check(png.subarray(0, n), "image/png")).rejects.toThrow(/incomplete/);
    for (const n of [12, 32, video.length - 1]) await expect(check(video.subarray(0, n), "video/mp4")).rejects.toThrow(/incomplete/);
    await expect(check(video, "image/png")).rejects.toThrow(/incomplete/);
    await expect(check(png, "video/mp4")).rejects.toThrow(/incomplete/);
  });

  it("rejects impossible sizes before decoding", async () => {
    const fake = Buffer.from(png);
    fake.writeUInt32BE(9000, 16);
    await expect(check(fake, "image/png")).rejects.toThrow(/dimensions/);
    const oversized = { size: 64 * 2 ** 20 + 1 } as Blob;
    await expect(checkNotebookFile(oversized, new AbortController().signal)).rejects.toThrow(/64 MB/);
    const bogus = Buffer.from(video);
    bogus.writeUInt32BE(1, 0);
    await expect(check(bogus, "video/mp4")).rejects.toThrow(/incomplete/);
  });

  it("stops on cancellation before reading anything", async () => {
    const controller = new AbortController();
    controller.abort();
    await expect(checkNotebookFile(new Blob(), controller.signal)).rejects.toMatchObject({ name: "AbortError" });
  });
});
