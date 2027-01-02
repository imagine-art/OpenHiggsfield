/**
 * Writes an animated GIF from a clip. One palette is chosen for the whole clip, so colours do not flicker,
 * and only the pixels that change are stored. The format is described in the GIF89a specification.
 */
import { mediaEvent } from './convert.ts';
import { showFrame } from './frames.ts';
import { movieSource } from './movie-source.ts';
import type { Progress } from './stage.ts';

export type GifLoop = 'forever' | 'bounce' | 'once';
export interface GifSettings {
  /** Seconds in the clip. */
  from: number; length: number;
  /** The longer side in pixels. A smaller clip keeps its size. */
  size: number;
  /** Hundredths of a second between frames. GIF players cannot time anything finer, and slow down below 2. */
  delay: number;
  loop: GifLoop;
}
export const GIF_LONGEST = 15;
export interface Gif { blob: Blob; width: number; height: number; frames: number; seconds: number }

/** One index is kept for "unchanged", so 255 colours are left. */
const CLEAR = 255;
/** Differences up to this much in every channel are compression noise, which would otherwise be stored again in each frame. */
const STILL = 6;

/** Splits the colours that occur into boxes with little variation, and takes the mean of each. */
export function choosePalette(frames: readonly Uint8ClampedArray[], limit = CLEAR): Uint8Array {
  // 5 bits a channel: enough to group colours. The means are taken from the full values.
  const count = new Float64Array(32768), sums = [0, 1, 2].map(() => new Float64Array(32768));
  for (const data of frames) for (let i = 0; i < data.length; i += 4) {
    const cell = (data[i]! >> 3) << 10 | (data[i + 1]! >> 3) << 5 | data[i + 2]! >> 3;
    count[cell]!++; for (let c = 0; c < 3; c++) sums[c]![cell]! += data[i + c]!;
  }
  interface Box { cells: number[]; axis: number; spread: number; mean: number[] }
  const box = (cells: number[]): Box => {
    let n = 0; const mean = [0, 0, 0], spread = [0, 0, 0];
    for (const cell of cells) { n += count[cell]!; for (let c = 0; c < 3; c++) mean[c]! += sums[c]![cell]!; }
    for (let c = 0; c < 3; c++) mean[c]! /= n || 1;
    for (const cell of cells) for (let c = 0; c < 3; c++) spread[c]! += count[cell]! * (sums[c]![cell]! / count[cell]! - mean[c]!) ** 2;
    const axis = spread.indexOf(Math.max(...spread));
    return { cells, axis, spread: spread[axis]!, mean };
  };
  const used: number[] = []; count.forEach((n, cell) => { if (n) used.push(cell); });
  const boxes = [box(used)];
  while (boxes.length < limit) {
    let worst = -1;
    boxes.forEach((b, i) => { if (b.cells.length > 1 && b.spread > 0 && (worst < 0 || b.spread > boxes[worst]!.spread)) worst = i; });
    if (worst < 0) break;
    const { cells, axis, mean } = boxes[worst]!;
    const at = (cell: number) => sums[axis]![cell]! / count[cell]!;
    const low = cells.filter(cell => at(cell) <= mean[axis]!), high = cells.filter(cell => at(cell) > mean[axis]!);
    if (!low.length || !high.length) { boxes[worst]!.spread = 0; continue; }
    boxes.splice(worst, 1, box(low), box(high));
  }
  return Uint8Array.from(boxes.flatMap(b => b.mean.map(Math.round)));
}

/** Nearest colour, remembered for every 6-bit colour that comes up. */
function matcher(palette: Uint8Array) {
  const known = new Int16Array(262144).fill(-1), size = palette.length / 3;
  return (r: number, g: number, b: number) => {
    const cell = (r >> 2) << 12 | (g >> 2) << 6 | b >> 2;
    if (known[cell]! >= 0) return known[cell]!;
    let best = 0, least = Infinity;
    for (let i = 0; i < size; i++) {
      const dr = palette[i * 3]! - r, dg = palette[i * 3 + 1]! - g, db = palette[i * 3 + 2]! - b;
      const far = 2 * dr * dr + 4 * dg * dg + db * db; // The eye is most sensitive to green.
      if (far < least) { least = far; best = i; }
    }
    return known[cell] = best;
  };
}
/** An 8 × 8 pattern that does not move, so still areas stay still. Values run from -0.5 to 0.5. */
const PATTERN = Float32Array.from({ length: 64 }, (_, i) => {
  let v = 0;
  for (let bit = 0, x = i & 7, y = i >> 3; bit < 3; bit++, x >>= 1, y >>= 1) v = v << 2 | ((x ^ y) & 1) << 1 | y & 1;
  return (v + .5) / 64 - .5;
});

/** The variable-width LZW of GIF, cut into blocks of up to 255 bytes. */
export function compress(pixels: Uint8Array): Uint8Array {
  const out: number[] = [8]; const block: number[] = [];
  let bits = 0, held = 0, width = 9, next = 258;
  const flush = () => { if (block.length) { out.push(block.length); for (const b of block) out.push(b); block.length = 0; } };
  const write = (code: number) => {
    bits |= code << held; held += width;
    while (held >= 8) { block.push(bits & 255); bits >>>= 8; held -= 8; if (block.length === 255) flush(); }
  };
  let table = new Map<number, number>();
  write(256);
  let run = pixels[0]!;
  for (let i = 1; i < pixels.length; i++) {
    const key = run << 8 | pixels[i]!, found = table.get(key);
    if (found !== undefined) { run = found; continue; }
    write(run);
    if (next === 4096) { write(256); table = new Map(); next = 258; width = 9; }
    else { if (next === 1 << width) width++; table.set(key, next++); }
    run = pixels[i]!;
  }
  write(run);
  // The reader has added one more entry by now and may already expect wider codes.
  if (next === 1 << width && width < 12) width++;
  write(257);
  if (held) block.push(bits & 255);
  flush(); out.push(0);
  return Uint8Array.from(out);
}

export class GifWriter {
  private readonly parts: Uint8Array<ArrayBuffer>[] = [];
  private readonly nearest: (r: number, g: number, b: number) => number;
  private readonly seen: Uint8ClampedArray;
  private waiting?: { x: number; y: number; w: number; h: number; pixels: Uint8Array; delay: number };
  private readonly width: number; private readonly height: number;
  frames = 0;
  constructor(width: number, height: number, palette: Uint8Array, loop: boolean) {
    this.width = width; this.height = height;
    this.nearest = matcher(palette); this.seen = new Uint8ClampedArray(width * height * 4);
    const table = new Uint8Array(768); table.set(palette);
    this.parts.push(Uint8Array.from([71, 73, 70, 56, 57, 97, width & 255, width >> 8, height & 255, height >> 8, 0xf7, 0, 0]), table);
    // The Netscape extension is what players look for. Without it a GIF plays once.
    if (loop) this.parts.push(Uint8Array.from([0x21, 0xff, 11, ...new TextEncoder().encode('NETSCAPE2.0'), 3, 1, 0, 0, 0]));
  }
  /** `delay` is in hundredths of a second. */
  add(data: Uint8ClampedArray, delay: number) {
    const { width, height, seen } = this, first = !this.waiting && !this.frames;
    const changed = new Uint8Array(width * height);
    let left = width, top = height, right = -1, bottom = -1;
    for (let p = 0, i = 0; p < changed.length; p++, i += 4) {
      if (!first && Math.abs(data[i]! - seen[i]!) <= STILL && Math.abs(data[i + 1]! - seen[i + 1]!) <= STILL && Math.abs(data[i + 2]! - seen[i + 2]!) <= STILL) continue;
      changed[p] = 1; seen[i] = data[i]!; seen[i + 1] = data[i + 1]!; seen[i + 2] = data[i + 2]!;
      const x = p % width, y = (p - x) / width;
      if (x < left) left = x; if (x > right) right = x; if (y < top) top = y; if (y > bottom) bottom = y;
    }
    // A frame without changes only makes the one before it last longer.
    if (right < 0) { this.waiting!.delay += delay; return; }
    this.flush();
    const w = right - left + 1, h = bottom - top + 1, pixels = new Uint8Array(w * h).fill(CLEAR);
    for (let y = 0, to = 0; y < h; y++) for (let x = 0; x < w; x++, to++) {
      const p = (top + y) * width + left + x, i = p * 4;
      if (!changed[p]) continue;
      const shift = 12 * PATTERN[(top + y & 7) * 8 + (left + x & 7)]!;
      const level = (v: number) => Math.max(0, Math.min(255, Math.round(v + shift)));
      pixels[to] = this.nearest(level(data[i]!), level(data[i + 1]!), level(data[i + 2]!));
    }
    this.waiting = { x: left, y: top, w, h, pixels, delay };
  }
  private flush() {
    const f = this.waiting;
    if (!f) return;
    const pair = (v: number) => [v & 255, v >> 8];
    this.parts.push(Uint8Array.from([0x21, 0xf9, 4, 0b101, ...pair(Math.min(65535, f.delay)), CLEAR, 0, 0x2c, ...pair(f.x), ...pair(f.y), ...pair(f.w), ...pair(f.h), 0]), compress(f.pixels) as Uint8Array<ArrayBuffer>);
    this.frames++; this.waiting = undefined;
  }
  finish() { this.flush(); return new Blob([...this.parts, Uint8Array.of(0x3b)], { type: 'image/gif' }); }
}

/** When each frame is taken from the clip, in playing order. */
export function gifTimes({ from, length, delay, loop }: Pick<GifSettings, 'from' | 'length' | 'delay' | 'loop'>) {
  const count = Math.max(2, Math.round(length * 100 / delay));
  const there = Array.from({ length: count }, (_, i) => from + (i + .5) * length / count);
  // On the way back, the two turning points are not shown twice.
  return loop === 'bounce' ? [...there, ...there.slice(1, -1).reverse()] : there;
}
export function gifSize(width: number, height: number, longest: number) {
  const scale = Math.min(1, longest / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

export async function clipToGif(file: Blob, settings: GifSettings, signal: AbortSignal, report: Progress): Promise<Gif> {
  signal.throwIfAborted();
  if (!(settings.length > 0) || settings.length > GIF_LONGEST + .001) throw Error(`Choose up to ${GIF_LONGEST} seconds.`);
  const video = document.createElement('video'), url = URL.createObjectURL(file);
  video.preload = 'auto'; video.playsInline = true; video.muted = true;
  try {
    const ready = mediaEvent(video, 'loadeddata', signal);
    video.src = url;
    await ready;
    const source = await movieSource(file, signal);
    const { width, height } = gifSize(video.videoWidth, video.videoHeight, settings.size);
    const ctx = Object.assign(document.createElement('canvas'), { width, height }).getContext('2d', { willReadFrequently: true });
    if (!ctx || !video.videoWidth) throw Error('This browser cannot draw that clip. Try an MP4.');
    ctx.imageSmoothingQuality = 'high';
    const end = source?.duration ?? video.duration;
    const look = async (seconds: number) => {
      if (source) {
        // With the exact frame times, wait for the right picture instead of trusting the seek.
        let index = source.times.findIndex(t => t > seconds) - 1;
        if (index < 0) index = seconds < source.times[0]! ? 0 : source.times.length - 1;
        await showFrame(video, source.times, index, source.duration, signal);
      } else if (Math.abs(video.currentTime - seconds) > 1e-4) {
        const seek = mediaEvent(video, 'seeked', signal);
        video.currentTime = Math.min(seconds, Number.isFinite(end) ? Math.max(0, end - .001) : seconds);
        await seek;
      }
      signal.throwIfAborted();
      ctx.drawImage(video, 0, 0, width, height);
      return ctx.getImageData(0, 0, width, height).data;
    };
    const times = gifTimes(settings), samples: Uint8ClampedArray[] = [];
    const picks = Math.min(10, times.length);
    for (let i = 0; i < picks; i++) {
      report(.15 * i / picks, 'Choosing colours…');
      samples.push(await look(settings.from + (i + .5) * settings.length / picks));
    }
    const gif = new GifWriter(width, height, choosePalette(samples), settings.loop !== 'once');
    for (const [i, time] of times.entries()) {
      gif.add(await look(time), settings.delay);
      report(.15 + .85 * (i + 1) / times.length, `Frame ${i + 1} of ${times.length}`);
      if (i % 4 === 0) await new Promise(done => setTimeout(done));
    }
    const blob = gif.finish();
    return { blob, width, height, frames: gif.frames, seconds: times.length * settings.delay / 100 };
  } finally { video.removeAttribute('src'); video.load(); URL.revokeObjectURL(url); }
}
