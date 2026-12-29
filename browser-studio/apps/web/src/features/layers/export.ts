import { fileName } from '../../kit/media.ts';
import { png, surface } from '../../kit/paint.ts';
import { zipSync } from 'fflate';
import { composite, frame, masked, type Layer, type Scene } from './stack.ts';

// PNG entries already use DEFLATE. OpenRaster expects an uncompressed mimetype first.
export async function archive(files: [string, Blob][], type = 'application/zip') {
  const entries: Record<string, Uint8Array> = Object.create(null);
  for (const [name, file] of files) entries[name] = new Uint8Array(await file.arrayBuffer());
  const bytes = zipSync(entries, { level: 0 });
  return new Blob([bytes.buffer as ArrayBuffer], { type });
}
const escapeName = (s: string) => s.replace(/[\x00-\x1f]/g, ' ').replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
export type Format = 'png' | 'zip' | 'ora';
export async function exportLayers(layers: Layer[], width: number, height: number, format: Format, project?: { scene: Scene; base: string }) {
  const scene = surface(width, height); const files: [string, Blob][] = [];
  if (format === 'zip') {
    for (const [i, l] of layers.entries()) {
      scene.clearRect(0, 0, width, height); composite(scene, [{ ...l, visible: true }]);
      files.push([`${i + 1}-${fileName(l.name, 'image/png')}`, await png(scene.canvas)]);
    }
    return archive(files);
  }
  composite(scene, layers); const flat = await png(scene.canvas); if (format === 'png') return flat;
  if (project && (project.scene.layers.length > 100 ||
    project.scene.layers.some(l => l.image.width > 16384 || l.image.height > 16384 || l.image.width * l.image.height > 32e6) ||
    project.scene.layers.reduce((n, l) => n + l.image.width * l.image.height, 0) > 48e6))
    throw Error('This project is too large to reopen. Try fewer layers or a smaller source.');
  const mime = 'image/openraster'; files.push(['mimetype', new Blob([mime])], ['mergedimage.png', flat]);
  const factor = Math.min(1, 256 / Math.max(width, height));
  const thumb = surface(Math.max(1, Math.round(width * factor)), Math.max(1, Math.round(height * factor)));
  thumb.drawImage(scene.canvas, 0, 0, thumb.canvas.width, thumb.canvas.height); files.push(['Thumbnails/thumbnail.png', await png(thumb.canvas)]);
  const rows: string[] = [];
  for (const [i, l] of layers.entries()) {
    const f = frame(l); const src = `data/layer${i}.png`;
    if (f.width > 16384 || f.height > 16384 || f.width * f.height > 32e6) throw Error('Reduce the layer scale to save an editable file.');
    const g = surface(f.width, f.height);
    g.imageSmoothingQuality = 'high'; g.drawImage(masked(l), 0, 0, f.width, f.height); files.push([src, await png(g.canvas)]);
    if (project && (l.scale !== 1 || l.mask?.length || l.tone)) files.push([`openhiggsfield/source${i}.png`, await png(l.image)]);
    rows.push(`<layer name="${escapeName(l.name)}" src="${src}" x="${f.x}" y="${f.y}" opacity="${l.opacity}" visibility="${l.visible ? 'visible' : 'hidden'}" composite-op="svg:src-over"/>`);
  }
  files.push(['stack.xml', new Blob([`<?xml version="1.0" encoding="UTF-8"?><image version="0.0.3" w="${width}" h="${height}"><stack>${rows.join('')}</stack></image>`])]);
  if (project) {
    const { scene, base } = project;
    const data = {
      version: 1, back: scene.back, base: scene.layers.findIndex(l => l.id === base),
      selected: scene.layers.findIndex(l => l.id === scene.id),
      layers: scene.layers.map(({ name, x, y, scale, opacity, visible, mask, type, tone }) => ({ name, x, y, scale, opacity, visible, mask, type, tone })),
    };
    const metadata = new Blob([JSON.stringify(data)]);
    if (metadata.size > 4 * 1024 * 1024)
      throw Error('There are too many mask strokes. Use a larger brush and fewer strokes.');
    files.push(['openhiggsfield/scene.json', metadata]);
  }
  if (project && files.reduce((n, [, file]) => n + file.size, 0) > 200 * 1024 * 1024) throw Error('The project exceeds 200 MB. Reduce the picture size or number of layers.');
  const bundle = await archive(files, mime);
  if (project && bundle.size > 200 * 1024 * 1024) throw Error('The project exceeds 200 MB. Reduce the picture size or number of layers.');
  return bundle;
}
