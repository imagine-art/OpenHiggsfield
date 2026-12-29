import { expect, it, vi } from 'vitest';
import { archive } from '../../kit/archive.ts';
import { alphaBounds, composite, frame, layer, reorder, transform } from './stack.ts';

const image = { width: 40, height: 20 } as HTMLCanvasElement;
it('ignores nearly transparent pixels and crops tightly including the last pixel', () => {
  const pixels = new Uint8ClampedArray(24); pixels[3] = 20;
  expect(() => alphaBounds(pixels, 3)).toThrow(/No object/);
  pixels[7] = 128; pixels[23] = 255;
  expect(alphaBounds(pixels, 3)).toEqual({ x: 1, y: 0, width: 2, height: 2 });
});
it('moves in picture pixels and scales around the object centre', () => {
  const l = layer(image, 'Object', 30, 20); const path = [{ x: 0, y: 0 }, { x: 0.5, y: 0 }];
  expect(frame(transform(l, 'move', path, 100, 200))).toEqual({ x: 60, y: 10, width: 40, height: 20 });
  expect(frame(transform(l, 'scale', path, 100, 200))).toEqual({ x: -10, y: 0, width: 80, height: 40 });
  expect(l.scale).toBe(1);
});
it('composites visible layers bottom to top with their own opacity after reorder', () => {
  const a = layer(image, 'A', 20, 10); const b = { ...a, name: 'B', x: 50, opacity: 0.5 };
  const all = [a, b, { ...a, visible: false }]; const next = reorder(all, 0, 1);
  const calls: number[][] = []; const g = { save: vi.fn(), restore: vi.fn(), globalAlpha: 1, drawImage(_: unknown, x: number) { calls.push([x, this.globalAlpha]); } };
  composite(g as unknown as CanvasRenderingContext2D, next);
  expect(calls).toEqual([[0, 1], [30, 0.5]]); expect(all[0]).toBe(a); expect(reorder(all, 0, -1)).toBe(all);
});
it('writes stored ZIP entries with a CRC, offsets and a central directory', async () => {
  const blob = await archive([['a', new Blob(['123456789'])], ['b', new Blob(['data'])]]);
  const view = new DataView(await blob.arrayBuffer()); const u32 = (at: number) => view.getUint32(at, true);
  expect(u32(0)).toBe(0x04034b50); expect(u32(14)).toBe(0xcbf43926); expect(u32(40)).toBe(0x04034b50);
  const end = blob.size - 22; expect(u32(end)).toBe(0x06054b50); expect(view.getUint16(end + 10, true)).toBe(2);
  const directory = u32(end + 16); expect(u32(directory)).toBe(0x02014b50); expect(u32(directory + 47 + 42)).toBe(40);
});

it('uses Konva colour controls on the image channels while preserving alpha',async()=>{
  const {colourPixels}=await import('./colour.ts');
  const data=new Uint8ClampedArray([60,90,120,104, 70,90,15,0]);
  const pixels={data} as ImageData;
  colourPixels(pixels,{light:50,saturation:0,hue:0});
  expect(data[0]).toBeGreaterThan(100);
  expect([data[3],data[7]]).toEqual([104,0]);
  const old=data.slice();
  colourPixels(pixels,{light:0,saturation:80,hue:-100});
  expect(data).not.toEqual(old);
  expect([data[3],data[7]]).toEqual([104,0]);
});
