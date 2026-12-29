// Small TypeScript port of rojo-rbx/rbx-dom rbx_xml/src/serializer.rs and
// types/{colors,cframe}.rs for Model and Part only. MIT, see rbxDom in notices.ts.
import { rbxDom } from './notices.ts';

const frameTags = ['X', 'Y', 'Z', 'R00', 'R01', 'R02', 'R10', 'R11', 'R12', 'R20', 'R21', 'R22'];

function coordinateFrame(x: number, y: number) {
  const values = [x, y, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1];
  const components = frameTags.map((tag, i) => `<${tag}>${values[i]}</${tag}>`).join('');
  return `<CoordinateFrame name="CFrame">${components}</CoordinateFrame>`;
}

function packedColor(r: number, g: number, b: number) {
  // Fill the high byte per rbx-dom docs/xml.md. JS bitwise operators yield signed integers.
  return 0xff000000 + (r << 16) + (g << 8) + b;
}

function xmlName(value: string) {
  const safe = value.replace(/[\p{Cc}\p{Cs}\uFFFE\uFFFF]/gu, ' ').trim();
  return Array.from(safe || 'Mosaic').slice(0, 64).join('')
    .replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}

function item(type: 'Part' | 'Model', referent: number, name: string, properties = '', children = '') {
  return `<Item class="${type}" referent="${referent}"><Properties><string name="Name">${xmlName(name)}</string>`
    + properties + '</Properties>' + children + '</Item>';
}

const tileProperties = '<bool name="Anchored">true</bool><bool name="CanCollide">false</bool>'
  + '<bool name="CastShadow">false</bool><bool name="CanTouch">false</bool>'
  + '<token name="shape">1</token><token name="Material">272</token>'
  + '<Vector3 name="size"><X>1</X><Y>1</Y><Z>0.25</Z></Vector3>';

export function model(width: number, height: number, pixels: Uint8ClampedArray, title: string) {
  const parts: string[] = [];
  for (let row = 0; row < height; row++) {
    for (let col = 0; col < width; col++) {
      const offset = (row * width + col) * 4;
      const alpha = pixels[offset + 3]!;
      if (!alpha) continue;
      const color = packedColor(pixels[offset]!, pixels[offset + 1]!, pixels[offset + 2]!);
      const properties = tileProperties + coordinateFrame(col - (width - 1) / 2, height - row - 0.5)
        + `<Color3uint8 name="Color3uint8">${color}</Color3uint8>`
        + `<float name="Transparency">${1 - alpha / 255}</float>`;
      parts.push(item('Part', parts.length + 1, `Tile ${row + 1}, ${col + 1}`, properties));
    }
  }
  if (!parts.length) throw new Error('This image is fully transparent. Choose an image with visible pixels.');
  const group = item('Model', 0, title, '', parts.join(''));
  return {
    'mosaic.rbxmx': `<roblox version="4">${group}</roblox>`,
    'rbx-dom-LICENSE.txt': rbxDom,
  };
}
