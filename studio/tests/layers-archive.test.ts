import { describe, expect, it } from "vitest";
import { zipSync } from "fflate";
import { storedZip } from "@/lib/layers";
import { openRasterEntries, pngDimensions, rasterDimensions } from "@/lib/layers-archive";

const encode = (s: string) => new TextEncoder().encode(s);
const xml = '<image w="20" h="18"><stack><layer src="data/shape.png"/></stack></image>';
const records = [
  { name: "mimetype", data: encode("image/openraster") },
  { name: "stack.xml", data: encode(xml) },
  { name: "data/shape.png", data: encode("binary data for archive checks") },
];

function centralRecord(data: Uint8Array, index: number) {
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  let at = view.getUint32(data.length - 6, true);
  for (let n = 0; n < index; n++) at += 46 + view.getUint16(at + 28, true) + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
  return new DataView(data.buffer, data.byteOffset + at);
}

describe("OpenRaster input", () => {
  it("reopens studio archives and DEFLATE-compressed layer data from other editors", () => {
    for (const bytes of [storedZip(records), zipSync(Object.fromEntries(records.map((r) => [r.name, r.data])))]) {
      const archive = openRasterEntries(bytes);
      expect(archive.xml).toEqual(xml);
      expect(archive.read("data/shape.png")).toEqual(records[2]!.data);
      expect(() => archive.read("data/not-in-archive.png")).toThrow(/missing/);
    }
  });

  it("checks every size before reading any payload", () => {
    const data = storedZip(records);
    centralRecord(data, 0).setUint32(16, 0, true); // A bad checksum would fail if read first.
    centralRecord(data, 2).setUint32(24, 0xffffffff, true);
    expect(() => openRasterEntries(data)).toThrow(/limit/);
    const compressed = zipSync(Object.fromEntries([...records, ...Array.from({ length: 4 }, (_, n) => ({
      name: "data/" + n + ".png", data: encode("test"),
    }))].map((r) => [r.name, r.data])));
    for (let n = 3; n < 7; n++) centralRecord(compressed, n).setUint32(24, 26 * 1024 * 1024, true);
    expect(() => openRasterEntries(compressed)).toThrow(/limit/);
  });

  it("bounds output even for forged DEFLATE metadata and rejects altered checksums", () => {
    const data = zipSync(Object.fromEntries(records.map((r) => [r.name, r.data])));
    centralRecord(data, 2).setUint32(24, 2, true);
    expect(() => openRasterEntries(data).read("data/shape.png")).toThrow();
    const corrupt = storedZip(records);
    centralRecord(corrupt, 1).setUint32(16, 0, true);
    expect(() => openRasterEntries(corrupt)).toThrow(/damaged/);
  });

  it("rejects duplicate paths, unsafe references, invalid XML declarations and damaged ZIP structures", () => {
    for (const name of ["stack.xml", "../bad", "/absolute", "data/../x", "https://example.invalid"]) {
      expect(() => openRasterEntries(storedZip([...records, { name, data: encode("test") }]))).toThrow();
    }
    const declared = storedZip(records.map((entry) => entry.name === "stack.xml" ? { ...entry, data: encode("<!DOCTYPE image>" + xml) } : entry));
    expect(() => openRasterEntries(declared)).toThrow(/declarations/);
    const truncated = storedZip(records).subarray(0, 50);
    expect(() => openRasterEntries(truncated)).toThrow(/damaged/);
    const badOffset = storedZip(records);
    centralRecord(badOffset, 2).setUint32(42, 0xffffffff, true);
    expect(() => openRasterEntries(badOffset)).toThrow(/damaged/);
  });

  it("checks PNG header and pixel budget before browser decoding", () => {
    const png = Buffer.from("89504e470d0a1a0a0000000d494844520000001400000012080600000000000000", "hex");
    expect(pngDimensions(png)).toEqual({ width: 20, height: 18 });
    png.writeUInt32BE(0xffffffff, 16);
    expect(() => pngDimensions(png)).toThrow(/megapixels/);
    expect(() => pngDimensions(new Uint8Array(64))).toThrow(/PNG/);
    expect(() => rasterDimensions(8192, 8192)).toThrow(/megapixels/);
    expect(() => rasterDimensions(0, 10)).toThrow(/megapixels/);
  });
});
