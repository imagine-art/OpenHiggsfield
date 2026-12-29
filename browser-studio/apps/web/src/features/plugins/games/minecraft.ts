// Adapted from imhols/minecraft-glasspixel-generator (MIT, notices.ts).
// Concrete colors from src/data/palettes.ts, findClosestBlockRGB from
// src/core/colorMatcher.ts and vertical layout from src/core/schematicExporter.ts.
import { writeSchemNbt } from './schematic.ts';
import { glassPixel } from './notices.ts';

const concrete: [string, number, number, number][] = [
  ['black', 8, 10, 15],
  ['blue', 45, 47, 143],
  ['brown', 96, 60, 32],
  ['cyan', 21, 119, 136],
  ['gray', 55, 58, 62],
  ['green', 73, 91, 36],
  ['light_blue', 36, 137, 199],
  ['light_gray', 125, 125, 115],
  ['lime', 94, 169, 25],
  ['magenta', 169, 48, 159],
  ['orange', 224, 97, 1],
  ['pink', 214, 101, 143],
  ['purple', 100, 32, 156],
  ['red', 142, 33, 33],
  ['white', 207, 213, 214],
  ['yellow', 241, 175, 21],
];
const palette = ['minecraft:air', ...concrete.map(([name]) => `minecraft:${name}_concrete`)];

function blockAt(pixels: Uint8ClampedArray, offset: number) {
  if (pixels[offset + 3]! < 128) return 0;
  let best = 0;
  let bestDistance = Infinity;
  for (let i = 0; i < concrete.length; i++) {
    const [, r, g, b] = concrete[i]!;
    const dr = pixels[offset]! - r;
    const dg = pixels[offset + 1]! - g;
    const db = pixels[offset + 2]! - b;
    const distance = dr * dr + dg * dg + db * db;
    if (distance < bestDistance) {
      bestDistance = distance;
      best = i + 1;
    }
  }
  return best;
}

export function concretePreview(pixels: Uint8ClampedArray) {
  const preview = new Uint8ClampedArray(pixels.length);
  for (let i = 0; i < pixels.length; i += 4) {
    const index = blockAt(pixels, i);
    if (index === 0) continue;
    const [, r, g, b] = concrete[index - 1]!;
    preview.set([r, g, b, 255], i);
  }
  return preview;
}

export function mural(width: number, height: number, pixels: Uint8ClampedArray) {
  const blocks = new Uint8Array(width * height);
  const counts = new Uint16Array(palette.length);
  for (let y = 0; y < height; y++) {
    const imageRow = height - 1 - y;
    for (let x = 0; x < width; x++) {
      const index = blockAt(pixels, 4 * (imageRow * width + x));
      blocks[y * width + x] = index;
      counts[index] = counts[index]! + 1;
    }
  }
  const total = blocks.length - counts[0]!;
  if (!total) throw new Error('Every pixel is less than half opaque. Choose a more visible image.');
  const materials = [`${width} blocks wide × ${height} high × 1 deep`, `${total} concrete blocks`, ''];
  concrete.forEach(([name], i) => {
    const count = counts[i + 1];
    if (count) materials.push(`${count} × ${name.replaceAll('_', ' ')} concrete`);
  });
  return {
    'mural.schem': writeSchemNbt(width, height, palette, blocks),
    'materials.txt': materials.join('\n'),
    'GlassPixel-LICENSE.txt': glassPixel,
  };
}
