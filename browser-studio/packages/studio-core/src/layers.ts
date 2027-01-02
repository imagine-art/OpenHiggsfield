/** Pictures and videos that lie over a linked timeline, such as a logo or someone talking in a corner. */
import { lengthOf, MIN, soundVolume } from './edit.ts';
import type { Clip, Edit } from './library.ts';
import { newId } from './store.ts';

export type LayerShape = 'plain' | 'round' | 'circle';
export const LAYER_SHAPES: readonly LayerShape[] = ['plain', 'round', 'circle'];
/** All but `ratio` are percentages of the frame. */
export interface Placement {
  /** The middle of the layer. */
  x: number; y: number;
  width: number; opacity: number; shape: LayerShape;
  /** Width divided by height of the original. */
  ratio: number;
}
/** A clip with its own start time. `fadeIn` and `fadeOut` fade its picture and its sound. */
export interface Layer extends Clip { place: Placement }
export const MAX_LAYERS = 32;

const round = (v: number) => Math.round(v * 1000) / 1000;
const between = (v: number, low: number, high: number) => Math.min(high, Math.max(low, v));
const save = (e: Edit, layers: Layer[]): Edit => ({ ...e, layers, updatedAt: Date.now() });

function tidy(l: Layer): Layer {
  const from = l.kind === 'image' ? 0 : between(l.from, 0, Math.max(0, l.full - MIN));
  const p = l.place;
  return { ...l, from: round(from), start: round(Math.max(0, l.start)), volume: between(l.volume, 0, 1),
    length: round(between(l.length, MIN, l.kind === 'image' ? Infinity : Math.max(MIN, l.full - from))),
    place: { ...p, x: round(between(p.x, 0, 100)), y: round(between(p.y, 0, 100)), width: round(between(p.width, 5, 100)), opacity: between(p.opacity, 10, 100) } };
}

/** Starts at the playhead. Lasts until the end of the film, if the file is long enough. */
export function addLayer(e: Edit, file: Pick<Clip, 'assetId' | 'name' | 'full'> & { kind: 'image' | 'video'; ratio: number }, at: number): Edit {
  const { ratio, ...clip } = file;
  const left = lengthOf(e) - at; const rest = left >= 0.5 ? left : clip.kind === 'image' ? 3 : clip.full;
  const width = clip.kind === 'image' ? 20 : 30;
  const layer: Layer = { ...clip, id: newId('layer'), start: at, from: 0, volume: 1, length: clip.kind === 'image' ? rest : Math.min(rest, clip.full),
    // A logo starts at the top right, a second video at the bottom right.
    place: { x: 97 - width / 2, y: clip.kind === 'image' ? 15 : 76, width, opacity: 100, shape: clip.kind === 'image' ? 'plain' : 'round', ratio } };
  return save(e, [...e.layers ?? [], tidy(layer)]);
}
export function changeLayer(e: Edit, id: string, patch: Partial<Clip>, place?: Partial<Placement>): Edit {
  if (!e.layers?.some(l => l.id === id)) return e;
  return save(e, e.layers.map(l => l.id === id ? tidy({ ...l, ...patch, place: { ...l.place, ...place } }) : l));
}
export function splitLayer(e: Edit, id: string, seconds: number): Edit {
  const layer = e.layers?.find(l => l.id === id); const at = layer ? round(seconds - layer.start) : 0;
  if (!layer || at < MIN || layer.length - at < MIN) return e;
  return save(e, e.layers!.flatMap(l => l !== layer ? [l] : [
    { ...l, length: at, fadeOut: undefined },
    { ...l, id: newId('layer'), start: round(seconds), from: l.kind === 'image' ? 0 : round(l.from + at), length: round(l.length - at), fadeIn: undefined },
  ]));
}
/** Later layers are drawn on top. */
export function raiseLayer(e: Edit, id: string, by: 1 | -1): Edit {
  const from = e.layers?.findIndex(l => l.id === id) ?? -1; const to = from + by;
  if (from < 0 || to < 0 || to >= e.layers!.length) return e;
  const layers = [...e.layers!]; layers.splice(to, 0, layers.splice(from, 1)[0]!);
  return save(e, layers);
}
/** Where a layer lies in a frame of this size. A circle shows the middle of the original. */
export function layerBox({ place: p }: Layer, W: number, H: number) {
  const width = W * p.width / 100; const height = width / (p.shape === 'circle' ? 1 : p.ratio);
  return { left: W * p.x / 100 - width / 2, top: H * p.y / 100 - height / 2, width, height };
}
export const layerOpacity = (l: Layer, seconds: number) => soundVolume({ ...l, volume: l.place.opacity / 100 }, seconds);
export const layersAt = (e: Edit, seconds: number) => (e.layers ?? []).filter(l => seconds >= l.start && seconds < l.start + l.length);
/** The timeline rows, so that layers on screen together never cover each other there. Higher layers come first. */
export function layerRows(layers: Layer[]): Layer[][] {
  const rows: Layer[][] = [];
  for (const layer of layers) {
    // A layer may not drop below one that it covers on screen.
    const above = rows.findLastIndex(row => row.some(l => l.start < layer.start + layer.length && layer.start < l.start + l.length)) + 1;
    (rows[above] ??= []).push(layer);
  }
  return rows.reverse();
}
