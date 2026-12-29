// @vitest-environment jsdom
import { Buffer } from 'node:buffer';
import { gunzipSync } from 'node:zlib';
import { expect, it } from 'vitest';
import type { HostInput } from '../types.ts';
import games from './index.ts';

const minecraft = games.find(host => host.id === 'minecraft')!;
const roblox = games.find(host => host.id === 'roblox')!;
const artwork: HostInput = {
  width: 3, height: 2, kind: 'image', title: 'Sky & </string><Script>🌄', seconds: 0,
  filename: 'artwork.png', bytes: new Uint8Array(),
  pixels: new Uint8ClampedArray([
    0, 0, 0, 255, 255, 255, 255, 255, 0, 0, 0, 0,
    142, 33, 33, 128, 45, 47, 143, 255, 96, 64, 32, 127,
  ]),
};

it('writes a vertical Sponge schematic matching the preview with air in the gaps', async () => {
  const preview = minecraft.preview!(artwork.pixels!);
  expect([...preview]).toEqual([
    8, 10, 15, 255, 207, 213, 214, 255, 0, 0, 0, 0,
    142, 33, 33, 255, 45, 47, 143, 255, 0, 0, 0, 0,
  ]);
  expect(artwork.pixels![3]).toBe(255);
  expect(artwork.pixels![0]).toBe(0);
  const files = await minecraft.build(artwork);
  expect(files['GlassPixel-LICENSE.txt']).toContain('2026 imhols');
  expect(files['materials.txt']).toContain('4 concrete blocks');
  const nbt = gunzipSync(files['mural.schem'] as Uint8Array);
  function value(type: number, name: string) {
    const key = Buffer.from([type, 0, name.length, ...Buffer.from(name)]);
    const index = nbt.indexOf(key);
    expect(index).toBeGreaterThanOrEqual(0);
    return nbt.subarray(index + key.length);
  }
  expect(nbt[0]).toBe(10);
  expect(value(3, 'Version').readInt32BE()).toBe(2);
  expect(value(2, 'Width').readUInt16BE()).toBe(3);
  expect(value(2, 'Height').readUInt16BE()).toBe(2);
  expect(value(2, 'Length').readUInt16BE()).toBe(1);
  expect(value(11, 'Offset').readInt32BE()).toBe(3);
  expect(value(3, 'WEOffsetZ').readInt32BE()).toBe(-2);
  const blocks = value(7, 'BlockData');
  expect(blocks.readInt32BE()).toBe(6);
  const id = (name: string) => value(3, 'minecraft:' + name).readInt32BE();
  expect([...blocks.subarray(4, 10)]).toEqual([
    id('red_concrete'), id('blue_concrete'), id('air'),
    id('black_concrete'), id('white_concrete'), id('air'),
  ]);
});

it('writes one editable Roblox model and preserves partial transparency, pixel positions and safe text', async () => {
  const files = await roblox.build(artwork);
  expect(files['rbx-dom-LICENSE.txt']).toContain('The Rojo Developers');
  const doc = new DOMParser().parseFromString(String(files['mosaic.rbxmx']), 'application/xml');
  expect(doc.documentElement.getAttribute('version')).toBe('4');
  expect(doc.querySelector('Script')).toBeNull();
  expect(doc.querySelector('Item[class="Model"] > Properties > string')?.textContent).toBe(artwork.title);
  const tiles = [...doc.querySelectorAll('Item[class="Model"] > Item[class="Part"]')];
  expect(tiles).toHaveLength(5);
  expect(new Set(tiles.map(tile => tile.getAttribute('referent'))).size).toBe(5);
  for (const tile of tiles) {
    expect(tile.querySelector('bool[name="Anchored"]')?.textContent).toBe('true');
    expect(tile.querySelector('bool[name="CanCollide"]')?.textContent).toBe('false');
  }
  expect(tiles[0]!.querySelector('CoordinateFrame > X')?.textContent).toBe('-1');
  expect(tiles[0]!.querySelector('CoordinateFrame > Y')?.textContent).toBe('1.5');
  expect(tiles[4]!.querySelector('CoordinateFrame > X')?.textContent).toBe('1');
  expect(tiles[4]!.querySelector('CoordinateFrame > Y')?.textContent).toBe('0.5');
  expect(tiles[4]!.querySelector('Color3uint8')?.textContent).toBe(String(0xff604020));
  expect(Number(tiles[4]!.querySelector('float[name="Transparency"]')?.textContent)).toBeCloseTo(1 - 127 / 255);
});

it.each(games)('rejects missing, blank and oversized images for $name', async host => {
  await expect(host.build({ ...artwork, pixels: undefined })).rejects.toThrow();
  await expect(host.build({ ...artwork, pixels: new Uint8ClampedArray(24) })).rejects.toThrow();
  const width = host.maxSide! + 1;
  const pixels = new Uint8ClampedArray(width * artwork.height * 4).fill(255);
  await expect(host.build({ ...artwork, width, pixels })).rejects.toThrow();
  await expect(host.build({ ...artwork, kind: 'video', filename: 'artwork.mp4' })).rejects.toThrow();
});
