import { describe, expect, it } from "vitest";
import { enlargeRgba, outputSize, type Scale } from "@/lib/upscale-lanczos";

// Independent direct two-dimensional calculation for opaque inputs. Check every channel
// across edge, interior and cache-boundary pixels using the transfer function directly.
function direct(src: Uint8ClampedArray, w: number, h: number, scale: Scale) {
  const result = new Uint8ClampedArray(src.length * scale ** 2);
  const kernel = (x: number) => 3 * Math.sin(Math.PI * x) * Math.sin(Math.PI * x / 3) / (Math.PI * x) ** 2;
  for (let y = 0; y < h * scale; y++) {
    const sy = (y + 0.5) / scale - 0.5;
    for (let x = 0; x < w * scale; x++) {
      const sx = (x + 0.5) / scale - 0.5;
      const sums = [0, 0, 0];
      let weights = 0;
      for (let j = Math.ceil(sy - 3); j <= sy + 3; j++) {
        for (let i = Math.ceil(sx - 3); i <= sx + 3; i++) {
          const weight = kernel(sx - i) * kernel(sy - j);
          const pixel = Math.min(h - 1, Math.max(0, j)) * w + Math.min(w - 1, Math.max(0, i));
          for (let channel = 0; channel < 3; channel++) {
            const unit = src[pixel * 4 + channel] / 255;
            sums[channel] += weight * (unit < 0.04045 ? unit / 12.92 : Math.pow((unit + 0.055) / 1.055, 2.4));
          }
          weights += weight;
        }
      }
      const offset = 4 * (y * w * scale + x);
      for (let channel = 0; channel < 3; channel++) {
        const v = sums[channel] / weights;
        result[offset + channel] = 255 * (v < 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055);
      }
      result[offset + 3] = 255;
    }
  }
  return result;
}

describe.each([2, 4] as const)("%i× local Lanczos enlargement", (scale) => {
  it("retains a single translucent color at every edge", () => {
    const pixel = [84, 118, 214, 164];
    const result = enlargeRgba(Uint8ClampedArray.from(pixel), 1, 1, scale);
    expect(result.width).toBe(scale);
    expect(result.height).toBe(scale);
    expect([...result.data]).toEqual(Array(scale ** 2).fill(pixel).flat());
  });

  it("does not leak hidden color into a translucent silhouette", () => {
    const source = Uint8ClampedArray.of(255, 0, 0, 0, 0, 255, 0, 255);
    const { data } = enlargeRgba(source, 2, 1, scale);
    expect(data.some((v, i) => i % 4 === 3 && v > 0 && v < 255)).toBe(true);
    for (let i = 0; i < data.length; i += 4) {
      expect(data[i]).toBe(0);
      expect(data[i + 1]).toBe(data[i + 3] ? 255 : 0);
    }
  });

  it("matches direct filtering within rounding tolerance and reports monotonic row progress", () => {
    const source = Uint8ClampedArray.from({ length: 7 * 13 * 4 }, (_, i) => i % 4 === 3 ? 255 : (i * 117) % 256);
    const original = source.slice();
    const progress: number[] = [];
    const result = enlargeRgba(source, 7, 13, scale, (p) => progress.push(p));
    expect(progress.at(-1)).toBe(100);
    expect(progress.every((p, i) => p > (progress[i - 1] ?? 0) && p <= 100)).toBe(true);
    expect(source).toEqual(original);
    expect(result.width).toBe(7 * scale);
    expect(result.height).toBe(13 * scale);
    const reference = direct(source, 7, 13, scale);
    expect(result.data.length).toBe(reference.length);
    expect(reference.every((channel, i) => Math.abs(result.data[i] - channel) <= 1)).toBe(true);
  });
});

it("bounds allocation, validates inputs and offers the lower scale when possible", () => {
  expect(outputSize(2048, 2048, 2)).toEqual({ width: 4096, height: 4096 });
  expect(() => outputSize(2048, 2048, 4)).toThrow(/try 2×/);
  expect(() => outputSize(4097, 1, 2)).toThrow(/smaller/);
  expect(() => outputSize(0, 1, 2)).toThrow(/readable/);
  expect(() => outputSize(2, 2, 1 as Scale)).toThrow(/2× or 4×/);
  expect(() => enlargeRgba(new Uint8ClampedArray(7), 2, 1, 2)).toThrow(/incomplete/);
});
