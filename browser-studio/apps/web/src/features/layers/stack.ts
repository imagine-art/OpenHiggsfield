import { newId, type Mark, type Point } from '@openhiggsfield/studio-core';
import { colourLayer, type Tone } from './colour.ts';
import { picture } from '../../kit/media.ts';
import { paint, png, surface } from '../../kit/paint.ts';

export interface Lettering { words: string; colour: string }
export interface Layer {
  id: string; name: string; image: HTMLCanvasElement; x: number; y: number;
  scale: number; opacity: number; visible: boolean;
  /** Degrees clockwise around the centre, after any flip. */
  angle?: number; flipX?: boolean; flipY?: boolean;
  mask?: Mark[]; type?: Lettering; tone?: Tone;
}
export interface Scene { layers: Layer[]; id: string; back: string }
export type Tool = 'box' | 'brush' | 'move' | 'scale' | 'turn' | 'mask';
type Progress = (at: number, words: string) => void;
export const layer = (image: HTMLCanvasElement, name: string, x = 0, y = 0): Layer => ({ id: newId('layer'), image, name, x, y, scale: 1, opacity: 1, visible: true });

/** Keep type editable even after lettering is rasterized for the standard OpenRaster layer. */
export function typeset(type: Lettering, width: number, height: number) {
  const size = Math.max(8, Math.round(Math.min(width, height) / 9));
  const g = surface(Math.max(1, Math.round(width * 0.94)), Math.ceil(size * 1.6));
  g.font = `bold ${size}px sans-serif`;
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = type.colour;
  g.fillText(type.words, g.canvas.width / 2, g.canvas.height / 2, g.canvas.width);
  return { type, image: g.canvas };
}

/** The mask is stored as reversible brush strokes in this layer's local coordinates. */
export function masked(l: Layer, matte = false) {
  const image=matte ? l.image : colourLayer(l.image,l.tone);
  if (!matte && !l.mask?.length) return image;
  const { width, height } = l.image;
  const g = surface(width, height);
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, width, height);
  if (l.mask?.length) paint(g, l.mask);
  g.globalCompositeOperation = 'source-in'; g.drawImage(image, 0, 0);
  if (matte) {
    g.globalCompositeOperation = 'source-in'; g.fillRect(0, 0, width, height);
    g.globalCompositeOperation = 'destination-over'; g.fillStyle = '#000'; g.fillRect(0, 0, width, height);
  }
  return g.canvas;
}
export async function readImage(blob: Blob, width?: number, height?: number) {
  const b = await picture(blob);
  try {
    const w=width ?? b.width, h=height ?? b.height;
    if (Math.max(w,h)>16384 || w*h>32e6) throw Error('Choose an image up to 32 megapixels and 16,384 pixels per side.');
    const g = surface(w,h); g.drawImage(b, 0, 0, g.canvas.width, g.canvas.height); return g.canvas;
  } finally { b.close(); }
}
const sized = (l: Layer) => ({ width: Math.max(1, Math.round(l.image.width * l.scale)), height: Math.max(1, Math.round(l.image.height * l.scale)) });
export const turned = (l: Layer) => !!(l.angle || l.flipX || l.flipY);
/** Quarter turns are exact, so that they keep every pixel sharp. */
function direction(angle = 0) {
  const quarter = angle / 90; const r = angle * Math.PI / 180;
  if (!Number.isInteger(quarter)) return { cos: Math.cos(r), sin: Math.sin(r) };
  const i = ((quarter % 4) + 4) % 4;
  return { cos: [1, 0, -1, 0][i]!, sin: [0, 1, 0, -1][i]! };
}
/** The upright area a layer covers, including the corners of a turned one. */
export function frame(l: Layer) {
  const size = sized(l); const { cos, sin } = direction(l.angle);
  const width = Math.ceil(Math.abs(size.width * cos) + Math.abs(size.height * sin) - 1e-6);
  const height = Math.ceil(Math.abs(size.width * sin) + Math.abs(size.height * cos) - 1e-6);
  return { x: Math.round(l.x - width / 2), y: Math.round(l.y - height / 2), width, height };
}
/** The four corners of the layer itself, in picture pixels. */
export function corners(l: Layer): Point[] {
  const { width, height } = sized(l); const { cos, sin } = direction(l.angle); const f = frame(l);
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => ({
    x: f.x + f.width / 2 + (x! * width * cos - y! * height * sin) / 2, y: f.y + f.height / 2 + (x! * width * sin + y! * height * cos) / 2,
  }));
}
/** Draws pixels of this layer in place. `left` and `top` are the picture pixels at the origin of `g`. */
export function draw(g: CanvasRenderingContext2D, l: Layer, image: HTMLCanvasElement, left = 0, top = 0) {
  const f = frame(l);
  if (!turned(l)) { g.drawImage(image, f.x - left, f.y - top, f.width, f.height); return; }
  const { width, height } = sized(l); const { cos, sin } = direction(l.angle); const x = l.flipX ? -1 : 1; const y = l.flipY ? -1 : 1;
  g.save();
  g.transform(cos * x, sin * x, -sin * y, cos * y, f.x - left + f.width / 2, f.y - top + f.height / 2);
  g.drawImage(image, -width / 2, -height / 2, width, height);
  g.restore();
}
/** Turned or flipped pixels as a picture of their own, for files that only know upright layers. */
export function upright(l: Layer, image: HTMLCanvasElement) {
  const f = frame(l); const g = surface(f.width, f.height);
  g.imageSmoothingQuality = 'high'; draw(g, l, image, f.x, f.y); return g.canvas;
}
/** From -180 up to 180. */
export const wrapAngle = (degrees: number) => Math.round((180 - ((180 - degrees) % 360 + 360) % 360) * 10) / 10;
/** Mirrors what is on screen, so a turned layer leans the other way afterwards. */
export const flip = (l: Layer, axis: 'flipX' | 'flipY'): Partial<Layer> => ({ [axis]: !l[axis], angle: wrapAngle(-(l.angle ?? 0)) });
export function transform(l: Layer, tool: Tool, path: Point[], width: number, height: number) {
  const a = path[0]; const b = path.at(-1); if (!a || !b) return l;
  if (tool === 'scale') return { ...l, scale: Math.min(4, Math.max(0.05, l.scale * 2 ** ((b.x - a.x - b.y + a.y) * 2))) };
  if (tool === 'turn') {
    const bearing = (p: Point) => Math.atan2(p.y * height - l.y, p.x * width - l.x) * 180 / Math.PI;
    const angle = wrapAngle((l.angle ?? 0) + bearing(b) - bearing(a)); const near = Math.round(angle / 45) * 45;
    return { ...l, angle: Math.abs(angle - near) <= 3 ? wrapAngle(near) : angle };
  }
  return { ...l, x: l.x + (b.x - a.x) * width, y: l.y + (b.y - a.y) * height };
}
export function reorder(layers: Layer[], from: number, by: number) {
  const to = from + by; if (!layers[from] || !layers[to]) return layers;
  const next = [...layers]; next.splice(to, 0, next.splice(from, 1)[0]!); return next;
}
/** Stack order is top first, as in the list and in OpenRaster. */
export function composite(g: CanvasRenderingContext2D, layers: Layer[]) {
  g.save(); g.imageSmoothingQuality = 'high';
  for (const l of layers.toReversed()) {
    if (!l.visible) continue;
    g.globalAlpha = l.opacity; draw(g, l, masked(l));
  }
  g.restore();
}
export function alphaBounds(data: Uint8ClampedArray, width: number) {
  let x = width; let y = Infinity; let right = -1; let bottom = -1;
  for (let i = 0; i < data.length / 4; i++) {
    if (data[4 * i + 3]! <= 20) continue;
    const col = i % width; const row = Math.floor(i / width);
    x = Math.min(x, col); y = Math.min(y, row); right = Math.max(right, col); bottom = row;
  }
  if (right < 0) throw new Error('No object found. Try a closer box or paint the object.');
  return { x, y, width: right - x + 1, height: bottom - y + 1 };
}
function area(g: CanvasRenderingContext2D) {
  const { width, height } = g.canvas; return alphaBounds(g.getImageData(0, 0, width, height).data, width);
}
function crop(source: HTMLCanvasElement, rect: ReturnType<typeof area>) {
  const { x, y, width, height } = rect; const g = surface(width, height);
  g.drawImage(source, x, y, width, height, 0, 0, width, height); return g.canvas;
}

/** Work in base pixels. Only the overlap of the crop's matte and the selection can leave a hole. */
export async function extract(base: Layer, marks: Mark[], mode: 'lift' | 'erase' | 'subject', subject: 'any' | 'person' | 'exact' | 'quick', tell: Progress, signal?:AbortSignal) {
  signal?.throwIfAborted();
  const { cutOut, eraseArea } = await import('@openhiggsfield/on-device');
  const { width, height } = base.image; const mask = surface(width, height);
  if (mode === 'subject') mask.fillRect(0, 0, width, height); else paint(mask, marks, true);
  let object: Layer | undefined;
  if (mode !== 'erase') {
    const box = area(mask); const source = crop(base.image, box);
    const matte = subject === 'exact' ? source : await readImage(await cutOut(await png(source), { fine: subject === 'any', ...(subject==='quick'?{quick:true}:{}), onProgress: tell, ...(signal && {signal}) }), box.width, box.height);
    mask.globalCompositeOperation = 'source-in'; mask.drawImage(matte, box.x, box.y);
    const f = area(mask);
    // The selection is made on the upright base picture. Put the object where the turned base shows it.
    const { cos, sin } = direction(base.angle);
    const dx = (f.x + f.width / 2 - width / 2) * base.scale * (base.flipX ? -1 : 1); const dy = (f.y + f.height / 2 - height / 2) * base.scale * (base.flipY ? -1 : 1);
    object = layer(crop(mask.canvas, f), 'Subject', base.x + dx * cos - dy * sin, base.y + dx * sin + dy * cos);
    object.angle = base.angle; object.flipX = base.flipX; object.flipY = base.flipY;
    object.scale = base.scale; object.opacity = base.opacity; object.tone=base.tone;
    if (base.mask?.length) {
      // Don't reveal previously hidden pixels when cutting another layer from the base.
      object.image = crop(masked({ ...base, image: mask.canvas, tone:undefined }), f);
    }
    if (mode === 'subject') return { object, background: { ...base, visible: false }, fallback: false };
  }
  if (mode === 'erase') area(mask);
  signal?.throwIfAborted();
  const original = await png(base.image); let fallback = false;
  const fill = (method:'detail'|'texture') => signal ? eraseArea(original,mask.canvas,tell,method,signal) : eraseArea(original,mask.canvas,tell,method);
  const texture = () => fill('texture');
  const filled = subject === 'exact' ? await texture() : await fill('detail').catch(() => {
    signal?.throwIfAborted();
    fallback = true; tell(0, 'Trying a lighter texture fill.');
    return texture();
  });
  signal?.throwIfAborted();
  // Erase can return a smaller picture. Keep all pixels outside the hole at original resolution.
  const patch = surface(width, height); patch.drawImage(await readImage(filled, width, height), 0, 0);
  patch.globalCompositeOperation = 'destination-in'; patch.drawImage(mask.canvas, 0, 0);
  const result = surface(width, height); result.drawImage(base.image, 0, 0); result.drawImage(patch.canvas, 0, 0);
  return { object, background: { ...base, image: result.canvas }, fallback };
}
