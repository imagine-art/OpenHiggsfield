import type { Mark } from '@openhiggsfield/studio-core';
import { strFromU8, unzipSync } from 'fflate';
import { layer, readImage, type Layer, type Scene } from './stack.ts';

const invalid = () => Error('Open a complete layered file saved by this studio. Other OpenRaster files can be opened in an OpenRaster editor.');
const number = (x: unknown, min: number, max: number) => {
  if (typeof x !== 'number' || !Number.isFinite(x) || x < min || x > max) throw invalid();
  return x;
};
const text = (s: unknown) => {
  if (typeof s !== 'string' || s.length > 80) throw invalid();
  return s;
};
const colour = (s: unknown) => {
  if (!/^#[0-9a-f]{6}$/i.test(text(s))) throw invalid();
  return text(s);
};
const record = (o: unknown) => {
  if (!o || typeof o !== 'object' || Array.isArray(o)) throw invalid();
  return o as Record<string, unknown>;
};
function strokes(input: unknown): Mark[] {
  if (!Array.isArray(input)) throw invalid();
  return input.map(item => {
    const m = record(item);
    if (m.tool !== 'brush' && m.tool !== 'eraser' || !Array.isArray(m.points) || !m.points.length) throw invalid();
    return {
      tool: m.tool, size: number(m.size, 4, 300), colour: '#ffffff',
      points: m.points.map(v => {
        const p = record(v);
        return { x: number(p.x, 0, 1), y: number(p.y, 0, 1) };
      }),
    };
  });
}

/** Only read this app's own uncompressed PNG entries and JSON extension. Ignore external paths and XML. */
export async function readProject(file: Blob): Promise<{ scene: Scene; original: Layer }> {
  if (file.size > 200 * 1024 * 1024) throw Error('Choose a project under 200 MB.');
  const bytes = new Uint8Array(await file.arrayBuffer());
  const names = new Set<string>();
  let remaining = bytes.length;
  let files: ReturnType<typeof unzipSync>;
  try {
    files = unzipSync(bytes, { filter({ name, compression, size, originalSize }) {
      if (!/^(mimetype|openhiggsfield\/scene\.json|(?:data\/layer|openhiggsfield\/source)\d{1,3}\.png)$/.test(name)) return false;
      if (compression !== 0 || size !== originalSize || names.has(name) || (remaining -= size) < 0 || names.size > 210) throw invalid();
      names.add(name);
      return true;
    } });
  } catch { throw invalid(); }
  const metadata = files['openhiggsfield/scene.json'];
  if (!files.mimetype || strFromU8(files.mimetype) !== 'image/openraster' || !metadata || metadata.length > 4 * 1024 * 1024) throw invalid();
  let data: Record<string, unknown>;
  try { data = record(JSON.parse(strFromU8(metadata))); } catch { throw invalid(); }
  if (data.version !== 1 || !Array.isArray(data.layers) || !data.layers.length || data.layers.length > 100) throw invalid();
  const back = data.back === 'none' ? 'none' : colour(data.back);
  const layers: Layer[] = [];
  let pixels = 0;
  for (const [i, value] of data.layers.entries()) {
    const item = record(value);
    const scale = number(item.scale, 0.05, 4);
    const mask = strokes(item.mask ?? []);
    const settings = item.tone ? record(item.tone) : undefined;
    const tone = settings ? {
      hue:number(settings.hue,-180,180),light:number(settings.light,-100,100),
      saturation:number(settings.saturation,-100,100),
    } : undefined;
    const angle = item.angle === undefined ? undefined : number(item.angle, -180, 180);
    for (const key of ['flipX', 'flipY'] as const) if (item[key] !== undefined && typeof item[key] !== 'boolean') throw invalid();
    const flipX = item.flipX === true, flipY = item.flipY === true;
    const src = files[scale !== 1 || mask.length || tone || angle || flipX || flipY ? `openhiggsfield/source${i}.png` : `data/layer${i}.png`];
    if (!src || src.length < 33 || typeof item.visible !== 'boolean') throw invalid();
    const header = new DataView(src.buffer, src.byteOffset, 24);
    if (header.getUint32(0) !== 0x89504e47 || header.getUint32(4) !== 0x0d0a1a0a || header.getUint32(12) !== 0x49484452) throw invalid();
    const width = number(header.getUint32(16), 1, 16384), height = number(header.getUint32(20), 1, 16384);
    if ((pixels += width * height) > 48e6 || width * height > 32e6) throw invalid();
    const image = await readImage(new Blob([new Uint8Array(src)], { type: 'image/png' }));
    if (image.width !== width || image.height !== height) throw invalid();
    const l = layer(image, text(item.name), number(item.x, -1e8, 1e8), number(item.y, -1e8, 1e8));
    if (item.type) {
      const type = record(item.type);
      l.type = { words: text(type.words), colour: colour(type.colour) };
    }
    layers.push({ ...l, scale, angle, flipX, flipY, mask, tone, opacity: number(item.opacity, 0, 1), visible: item.visible });
  }
  const original = layers[number(data.base, 0, layers.length - 1)];
  const selected = layers[number(data.selected, 0, layers.length - 1)];
  if (!original || original.type || !selected) throw invalid();
  return { original, scene: { layers, id: selected.id, back } };
}
