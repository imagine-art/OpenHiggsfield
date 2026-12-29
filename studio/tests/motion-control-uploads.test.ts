import { describe, expect, it } from "vitest";
import { tempDir } from "./helpers/temp-dir";

process.env.FUOBE_DATA_DIR = tempDir("motion-control-inputs-");

const { saveFile } = await import("@/server/storage");
const { previewGeneration } = await import("@/server/generations");

// A minimal MP4 header, including separate movie and video track durations.
// Like clip-run-facts, this checks the actual server header reader without decoding any media.
function movie(seconds: number, total = seconds) {
  const atom = (name: string, ...bodies: Buffer[]) => {
    const data = Buffer.concat([Buffer.alloc(8), ...bodies]);
    data.writeUInt32BE(data.length, 0);
    data.write(name, 4, "ascii");
    return data;
  };
  const timebase = (length: number, size: number) => {
    const data = Buffer.alloc(size);
    data.writeUInt32BE(1000, 12);
    data.writeUInt32BE(length * 1000, 16);
    return data;
  };
  const t = Buffer.alloc(84);
  for (const [offset, value] of [[40, 1], [56, 1], [76, 640], [80, 360]]) t.writeUInt32BE(value << 16, offset);
  const h = Buffer.alloc(24);
  h.write("vide", 8, "ascii");
  const track = atom("trak", atom("tkhd", t), atom("mdia", atom("mdhd", timebase(seconds, 24)), atom("hdlr", h)));
  const data = Buffer.concat([atom("ftyp", Buffer.from("isom\0\0\0\0isomiso2mp41")), atom("moov", atom("mvhd", timebase(total, 100)), track)]);
  return saveFile({ source: "upload", name: "performance.mp4", contentType: "video/mp4", data }).url;
}

const review = (video: string, picture: string, facing = "image") => previewGeneration({
  feature: "motion-control", modelId: "kling-motion-control", op: "motion-transfer", prompt: "A quiet dance",
  inputs: { images: [picture], video }, params: { sourceDuration: 5, extra: { character_orientation: facing } },
});

describe("motion control stored inputs", () => {
  it("rejects claims that a long stored driving video fits image orientation", () => {
    const clip = movie(14);
    expect(() => review(clip, "character.png")).toThrow(/3–10 s/);
    expect(() => review(movie(31), "character.png", "video")).toThrow(/3–30 s/);
  });

  it("checks the uploaded character before queueing a paid request", () => {
    const character = saveFile({ source: "upload", name: "sample.svg", contentType: "image/svg+xml",
      data: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="180" height="340"></svg>') });
    expect(() => review(movie(8, 16), character.url)).toThrow(/340 px/);
  });
});
