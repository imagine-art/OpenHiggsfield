// OpenRaster is a ZIP containing stack.xml and PNG layers. Use fflate (MIT, see CREDITS.md)
// only after checking every central directory record and all declared sizes.
import { inflateSync } from "fflate";
import { crc32, MAX_NODES } from "./layers";

const MiB = 1024 * 1024;
export const MAX_ARCHIVE = 64 * MiB;
const maxExpanded = 96 * MiB;
const maxImage = 32 * MiB;
const maxStack = 256 * 1024;
const decoder = new TextDecoder("utf-8", { fatal: true });
type Entry = { offset: number; packed: number; size: number; crc: number; method: number };

function valid(ok: unknown, message = "This OpenRaster file is incomplete or damaged. Export it again."): asserts ok {
  if (!ok) throw new Error(message);
}

export function openRasterEntries(data: Uint8Array) {
  valid(data.length >= 22 && data.length <= MAX_ARCHIVE, "Choose an OpenRaster file up to 64 MB.");
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const u16 = (at: number) => view.getUint16(at, true);
  const u32 = (at: number) => view.getUint32(at, true);
  let end = data.length - 22;
  const first = Math.max(0, end - 65535);
  while (end >= first && (u32(end) !== 0x06054b50 || end + 22 + u16(end + 20) !== data.length)) --end;
  valid(end >= first);
  const count = u16(end + 10);
  const directory = u32(end + 16);
  valid(directory + u32(end + 12) === end && u32(end + 4) === 0 && count === u16(end + 8));
  valid(count > 0 && count <= MAX_NODES + 16, "Reduce the number of layers and export again.");
  const entries = new Map<string, Entry>();
  let total = 0;
  let at = directory;
  for (let i = 0; i < count; ++i) {
    valid(at + 46 <= end && u32(at) === 0x02014b50 && u16(at + 34) === 0);
    const method = u16(at + 10);
    const flags = u16(at + 8);
    valid(!(flags & 1) && (method === 0 || method === 8), "Use an unencrypted OpenRaster file with standard ZIP compression.");
    const length = u16(at + 28);
    const next = at + 46 + length + u16(at + 30) + u16(at + 32);
    valid(length > 0 && length <= 512 && next <= end);
    const name = decoder.decode(data.subarray(at + 46, at + 46 + length));
    valid(!entries.has(name) && !/[\\:\0]/.test(name) && !name.startsWith("/") && !name.split("/").includes(".."));
    const size = u32(at + 24);
    const packed = u32(at + 20);
    const bound = name === "stack.xml" ? maxStack : name === "mimetype" ? 64 : maxImage;
    total += size;
    valid(size <= bound && total <= maxExpanded, "This archive expands beyond the browser limit. Use smaller layers.");
    valid(method !== 0 || packed === size);
    const local = u32(at + 42);
    valid(local + 30 <= directory && u32(local) === 0x04034b50 && u16(local + 8) === method && u16(local + 6) === flags);
    valid(u16(local + 26) === length && local + 30 + length <= directory);
    valid(decoder.decode(data.subarray(local + 30, local + 30 + length)) === name);
    const offset = local + 30 + length + u16(local + 28);
    valid(offset + packed <= directory);
    entries.set(name, { offset, size, packed, method, crc: u32(at + 16) });
    at = next;
  }
  valid(at === end);
  const ranges = [...entries.values()].sort((a, b) => a.offset - b.offset);
  for (let i = 1; i < ranges.length; ++i) valid(ranges[i]!.offset >= ranges[i - 1]!.offset + ranges[i - 1]!.packed);

  function read(name: string) {
    const entry = entries.get(name);
    valid(entry, "The OpenRaster file is missing a layer or its layer list.");
    const { size, offset, packed, method, crc } = entry;
    const source = data.subarray(offset, offset + packed);
    // One extra byte detects a forged short size. fflate never grows a supplied output buffer.
    const bytes = method === 0 ? source : inflateSync(source, { out: new Uint8Array(size + 1) });
    valid(bytes.byteLength === size && crc32(bytes) === crc);
    return bytes;
  }
  valid(decoder.decode(read("mimetype")).trim() === "image/openraster", "Choose a valid .ora file.");
  const xml = decoder.decode(read("stack.xml"));
  valid(!/<!DOCTYPE|<!ENTITY/i.test(xml), "Unsupported document declarations. Save the image as a standard OpenRaster file.");
  return { read, xml };
}

export function rasterDimensions(width: number, height: number) {
  valid(
    Number.isSafeInteger(width) && Number.isSafeInteger(height) &&
    width >= 1 && height >= 1 && width <= 8192 && height <= 8192 && width * height <= 16_777_216,
    "Use a canvas and layers of at most 16 megapixels each, up to 8,192 pixels on either side.",
  );
  return { width, height };
}

/** Read PNG geometry before asking the browser to allocate decoded surfaces. */
export function pngDimensions(bytes: Uint8Array) {
  valid(bytes.byteLength >= 33);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
  valid(view.getUint32(0) === 0x89504e47 && view.getUint32(4) === 0x0d0a1a0a && view.getUint32(8) === 13 && view.getUint32(12) === 0x49484452,
    "OpenRaster import needs PNG layers.");
  return rasterDimensions(view.getUint32(16), view.getUint32(20));
}
