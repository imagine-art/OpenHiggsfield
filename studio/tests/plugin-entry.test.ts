import { describe, expect, it } from "vitest";
import { canUseVideo, checkFile, figmaSvg, HOSTS, readSize, scriptFor, texturePath, type Host } from "@/components/plugin-entry/package";

describe("creative app file packages", () => {
  it("only offers clips to applications with a clip script", () => {
    const routes = Object.keys(HOSTS) as Host[];
    expect(routes).toHaveLength(7);
    for (const path of routes) {
      if (canUseVideo(path)) {
        expect(scriptFor(path, true)?.code).toContain("media.mp4");
        expect(scriptFor(path, false)?.code).toContain("media.png");
      } else {
        expect(() => scriptFor(path, true)).toThrow(/PNG/);
        expect(() => checkFile(path, { type: "video/mp4", size: 1024 })).toThrow(/PNG/);
      }
    }
  });
  it("rejects oversized files and unsupported inputs before loading", () => {
    const host = "plugins/after-effects";
    expect(() => checkFile(host, { type: "image/png", size: 0 })).toThrow();
    expect(() => checkFile(host, { type: "image/svg+xml", size: 110 })).toThrow();
    expect(() => checkFile(host, { type: "video/mp4", size: 81 * 1024 * 1024 })).toThrow();
    expect(() => checkFile(host, { type: "image/png", size: 13 * 1024 * 1024 })).toThrow();
    expect(checkFile(host, { type: "video/mp4", size: 4000 })).toBe(true);
  });
  it("validates header and dimension limits before decoding a PNG", () => {
    const bytes = new Uint8Array(38).subarray(5);
    expect(() => readSize(bytes)).toThrow(/PNG/);
    bytes.set([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82]);
    const header = new DataView(bytes.buffer, bytes.byteOffset);
    header.setUint32(16, 4096);
    header.setUint32(20, 4096);
    expect(readSize(bytes)).toEqual({ width: 4096, height: 4096 });
    header.setUint32(20, 4097);
    expect(() => readSize(bytes)).toThrow(/megapixels/);
    header.setUint32(20, 0);
    expect(() => readSize(bytes)).toThrow();
  });
  it("uses fixed archive paths and inline pictures", () => {
    expect(texturePath("red_wool")).toBe("assets/minecraft/textures/block/red_wool.png");
    expect(() => texturePath("../other" as "red_wool")).toThrow();
    const size = { width: 800, height: 980 };
    expect(figmaSvg(size, "AA==")).toContain('viewBox="0 0 800 980"');
    expect(() => figmaSvg(size, '">')).toThrow();
    expect(scriptFor("plugins/minecraft", false)).toBeNull();
    expect(scriptFor("plugins/figma", false)).toBeNull();
  });
});
