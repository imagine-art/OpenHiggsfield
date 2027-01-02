import { describe, expect, it } from 'vitest';
import { choosePalette, compress, gifSize, gifTimes, GifWriter } from '../src/gif.ts';

/** A reader written from the specification, sharing nothing with the writer. */
function inflate(data: Uint8Array, start: number) {
  const least = data[start]!; let at = start + 1; const bytes: number[] = [];
  while (data[at]) { bytes.push(...data.subarray(at + 1, at + 1 + data[at]!)); at += data[at]! + 1; }
  const out: number[] = [], clear = 1 << least;
  let width = least + 1, table: number[][] = [], last: number[] | undefined, bit = 0;
  for (;;) {
    let code = 0;
    for (let i = 0; i < width; i++, bit++) code |= ((bytes[bit >> 3]! >> (bit & 7)) & 1) << i;
    if (bit > bytes.length * 8) throw Error('The data ends early');
    if (code === clear) { table = Array.from({ length: clear + 2 }, (_, i) => i < clear ? [i] : []); width = least + 1; last = undefined; continue; }
    if (code === clear + 1) return { out, next: at + 1 };
    const entry = table[code] ?? (last && code === table.length ? [...last, last[0]!] : undefined);
    if (!entry) throw Error('Unknown code ' + code);
    for (const v of entry) out.push(v);
    if (last && table.length < 4096) table.push([...last, entry[0]!]);
    if (table.length === 1 << width && width < 12) width++;
    last = entry;
  }
}
async function read(blob: Blob) {
  const d = new Uint8Array(await blob.arrayBuffer()), word = (i: number) => d[i]! | d[i + 1]! << 8;
  const width = word(6), height = word(8), colours = d.subarray(13, 13 + 768);
  const screen = new Uint8Array(width * height * 3), frames: { delay: number; box: number[]; screen: Uint8Array }[] = [];
  let at = 13 + 768, loops = false, delay = 0;
  while (d[at] !== 0x3b) {
    if (d[at] === 0x21 && d[at + 1] === 0xff) { loops = true; at += 19; continue; }
    if (d[at] === 0x21) { delay = word(at + 4); at += 8; continue; }
    const box = [1, 3, 5, 7].map(o => word(at + o)), [x, y, w] = box as [number, number, number];
    const { out, next } = inflate(d, at + 10);
    expect(out).toHaveLength(w * box[3]!);
    out.forEach((v, i) => { if (v !== 255) screen.set(colours.subarray(v * 3, v * 3 + 3), ((y + Math.floor(i / w)) * width + x + i % w) * 3); });
    frames.push({ delay, box, screen: screen.slice() }); at = next;
  }
  return { width, height, loops, frames };
}
const fill = (w: number, h: number, colour: (x: number, y: number) => number[]) =>
  Uint8ClampedArray.from({ length: w * h * 4 }, (_, i) => i % 4 === 3 ? 255 : colour((i >> 2) % w, Math.floor((i >> 2) / w))[i % 4]!);

describe('compression', () => {
  it('returns every pixel, through wider codes and a full table', () => {
    let seed = 3;
    for (const n of [1, 2, 255, 256, 257, 3000, 40000]) for (const kinds of [1, 4, 255]) {
      const pixels = Uint8Array.from({ length: n }, () => (seed = seed * 16807 % 2147483647) % kinds);
      expect(Uint8Array.from(inflate(compress(pixels), 0).out)).toEqual(pixels);
    }
  });
  it('ends correctly at every length around a change of code width', () => {
    for (let n = 240; n < 800; n++) {
      const pixels = Uint8Array.from({ length: n }, (_, i) => (i * i * 7 + (i >> 3)) % 251);
      expect(inflate(compress(pixels), 0).out).toHaveLength(n);
    }
  });
});
describe('colours', () => {
  it('keeps a few colours exactly and never returns more than asked', () => {
    const flat = fill(8, 8, x => x < 4 ? [200, 30, 30] : [10, 20, 240]);
    expect([...choosePalette([flat])].sort()).toEqual([200, 30, 30, 10, 20, 240].sort());
    expect(choosePalette([fill(64, 64, (x, y) => [x * 4, y * 4, (x + y) * 2])]).length).toBe(255 * 3);
  });
});
describe('writing', () => {
  const scene = (at: number) => fill(40, 20, (x, y) => x >= at && x < at + 5 && y > 4 && y < 9 ? [230, 40, 40] : [20, 60 + x, 90]);
  it('stores the changed area only, and plays back the same pictures', async () => {
    const shots = [scene(0), scene(10), scene(20)], gif = new GifWriter(40, 20, choosePalette(shots), true);
    shots.forEach(s => gif.add(s, 5));
    const made = await read(gif.finish());
    expect(made).toMatchObject({ width: 40, height: 20, loops: true });
    expect(made.frames.map(f => f.box)).toEqual([[0, 0, 40, 20], [0, 5, 15, 4], [10, 5, 15, 4]]);
    made.frames.forEach((f, n) => f.screen.forEach((v, i) => expect(Math.abs(v - shots[n]![Math.floor(i / 3) * 4 + i % 3]!)).toBeLessThan(14)));
  });
  it('makes a frame last longer when nothing moves, and ignores compression noise', async () => {
    const noisy = scene(0).map((v, i) => i % 4 === 3 ? v : v + i % 5), gif = new GifWriter(40, 20, choosePalette([scene(0)]), false);
    gif.add(scene(0), 7); gif.add(noisy, 7); gif.add(scene(9), 7);
    const made = await read(gif.finish());
    expect(made.loops).toBe(false);
    expect(made.frames.map(f => f.delay)).toEqual([14, 7]);
  });
});
it('takes frames from the middle of each step and turns round without a pause', () => {
  expect(gifTimes({ from: 2, length: 1, delay: 25, loop: 'forever' })).toEqual([2.125, 2.375, 2.625, 2.875]);
  expect(gifTimes({ from: 2, length: 1, delay: 25, loop: 'bounce' })).toEqual([2.125, 2.375, 2.625, 2.875, 2.625, 2.375]);
  expect(gifTimes({ from: 0, length: .01, delay: 10, loop: 'once' })).toHaveLength(2);
});
it('scales the longer side and never enlarges', () => {
  expect(gifSize(1920, 1080, 480)).toEqual({ width: 480, height: 270 });
  expect(gifSize(1080, 1920, 480)).toEqual({ width: 270, height: 480 });
  expect(gifSize(300, 200, 480)).toEqual({ width: 300, height: 200 });
});
