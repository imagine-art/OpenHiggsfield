import { pathOf, poseAt, type Pose } from '@openhiggsfield/catalog';
import { Renderer, REST_FOV, type Cam, type Finish } from './vendor/massless/renderer.js';
import { EffectEngine, EFFECTS } from './vendor/massless/effects.js';
import { backgroundLayer, depthStats, heuristicDepth, refine, toCanvas } from './vendor/massless/depth.js';
import { runJob } from './vendor/massless/image-ai.js';

type Picture = ImageBitmap | HTMLCanvasElement | HTMLImageElement;
/** How far away every part of a picture is. */
export interface Depth { data: Uint8Array; w: number; h: number; bg: Uint8Array; bgColor: ImageData; stats: { subject: number; near: number; far: number }; measured: boolean }
export type Progress = (fraction: number, text: string) => void;

export const LOCAL_EFFECTS = EFFECTS.map(({ id, name, hint, duration, needsMatte, looks }) => ({ id, name, about: hint, seconds: duration, needsSubject: needsMatte !== false, looks }));

/** Film finishes put on the frame while it is drawn. */
export const FINISHES: { id: string; name: string; fx: Finish }[] = [
  { id: 'clean', name: 'Clean', fx: { grain: 0.05, vignette: 0.12 } },
  { id: 'film', name: '35mm film', fx: { grain: 0.32, weave: 0.18, fade: 0.05, halation: 0.18, vignette: 0.3, sat: 0.94, warm: 0.12 } },
  { id: 'anamorphic', name: 'Anamorphic', fx: { grain: 0.12, halation: 0.25, streak: 0.7, ovalBokeh: 1, ca: 0.2, vignette: 0.3 } },
  { id: 'blockbuster', name: 'Teal and orange', fx: { grain: 0.1, tealOrange: 0.6, contrast: 1.08, vignette: 0.3 } },
  { id: 'bleach', name: 'Bleach bypass', fx: { grain: 0.3, sat: 0.45, contrast: 1.22, vignette: 0.35 } },
  { id: 'mono', name: 'Black and white', fx: { grain: 0.35, mono: 1, contrast: 1.12, vignette: 0.35 } },
  { id: 'dream', name: 'Soft glow', fx: { grain: 0.08, soft: 0.6, halation: 0.6, fade: 0.08, warm: 0.12 } },
  { id: 'tape', name: 'VHS tape', fx: { grain: 0.25, vhs: 0.85, fade: 0.12, sat: 0.85, weave: 0.1 } },
];

function layers(image: Picture, map: { data: Uint8Array; w: number; h: number }, measured: boolean): Depth {
  const { bgDepth, bgColor } = backgroundLayer(image, map.data, map.w, map.h);
  return { ...map, bg: bgDepth, bgColor, stats: depthStats(map.data, map.w, map.h), measured };
}
/** A quick guess from the layout of the picture. Good enough to start with, and never fails. */
export const guessDepth = (image: Picture) => layers(image, heuristicDepth(image), false);
/** The real thing: a small open model that runs in this browser. The first use downloads it. */
export async function measureDepth(image: Picture, onProgress?: Progress, signal?: AbortSignal): Promise<Depth> {
  signal?.throwIfAborted();
  const small = toCanvas(image, 518); const side = (v: number) => Math.max(14, Math.round(v / 14) * 14);
  const canvas = document.createElement('canvas'); canvas.width = side(small.width); canvas.height = side(small.height);
  const context = canvas.getContext('2d', { willReadFrequently: true })!; context.drawImage(image, 0, 0, canvas.width, canvas.height);
  const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
  const map = await runJob<{ data: Uint8Array; w: number; h: number }>('depth', { rgba: data, w: canvas.width, h: canvas.height }, { transfer: [data.buffer], signal, ...(onProgress ? { onProgress } : {}) });
  signal?.throwIfAborted();
  return layers(image, refine(map.data, map.w, map.h), true);
}

const rad = (d: number) => (d * Math.PI) / 180;
const clamp = (v: number, limit: number) => Math.min(limit, Math.max(-limit, v));
/** A photo has nothing behind it, so big turns are held to what still looks right. */
export function camFor(pose: Pose, D: number, subject: number, stats: Depth['stats'], blur: number): Cam {
  const reach = D * subject; const pivot = [0, 0, D - reach];
  const orbit = rad(clamp(pose.orbit * 0.5, 15)); const lift = rad(clamp(pose.lift * 0.4, 13));
  const away = reach * (1 - clamp(pose.forward, 0.62) * 0.72);
  const eye = [Math.sin(orbit) * Math.cos(lift) * away + clamp(pose.side, 0.5) * 0.42 * reach, Math.sin(lift) * away + clamp(pose.up, 0.4) * 0.4 * reach, pivot[2]! + Math.cos(orbit) * Math.cos(lift) * away];
  const turned = Math.abs(orbit) + Math.abs(lift) > 0.0001;
  const aim = turned ? [pivot[0]! + clamp(pose.side, 0.5) * 0.42 * reach, pivot[1]!, pivot[2]!] : [eye[0]!, eye[1]!, eye[2]! - D];
  const far = Math.hypot(aim[0]! - eye[0]!, aim[1]! - eye[1]!, aim[2]! - eye[2]!);
  const target = [aim[0]! + Math.tan(rad(clamp(pose.pan, 9))) * far, aim[1]! + Math.tan(rad(clamp(pose.tilt, 7))) * far, aim[2]!];
  const fov = (2 * Math.atan(Math.tan(rad(REST_FOV) / 2) * Math.min(1.12, pose.zoom)) * 180) / Math.PI;
  return { eye, target, fov, roll: rad(clamp(pose.roll, 12)), focus: stats.subject + (stats.far - stats.subject) * pose.focus, blur };
}

/** One canvas that shows a photo through a moving camera. */
export class PhotoStage {
  private renderer: Renderer; private effects: EffectEngine | undefined;
  private image: Picture | undefined; private depth: Depth | undefined; private zooms = new Map<string, number>();
  readonly canvas: HTMLCanvasElement;
  constructor(canvas: HTMLCanvasElement) { this.canvas = canvas; this.renderer = new Renderer(canvas); }
  load(image: Picture, depth: Depth) {
    this.image = image; this.depth = depth; this.zooms.clear();
    this.renderer.setImage(image); this.renderer.setDepthRange(0.6, 1.45);
    this.renderer.setDepth(depth.data, depth.w, depth.h, depth.bg); this.renderer.setBackgroundColor(depth.bgColor);
  }
  resize(width: number, height: number) { this.renderer.setSize(width, height); this.zooms.clear(); }
  private cam(move: string, t: number, strength: number, blur: number) { const r = this.renderer; const stats = this.depth!.stats; return camFor(poseAt(move, t, strength), r.restDistance, r.sFor(stats.subject), stats, blur); }
  /** Tightens the lens just enough that the edge of the photo never comes into view. */
  private hold(move: string, strength: number, blur: number) {
    const key = `${move}|${strength}`; let zoom = this.zooms.get(key);
    if (!zoom) { zoom = this.renderer.requiredZoom(Array.from({ length: 25 }, (_, i) => this.cam(move, i / 24, strength, blur)), this.canvas.width / this.canvas.height); this.zooms.set(key, zoom); }
    return zoom;
  }
  drawMove(move: string, t: number, options: { strength?: number; blur?: number; finish?: Finish; time?: number } = {}) {
    if (!this.depth) return;
    const { strength = 1, blur = 0, finish = {}, time = t * (pathOf(move).seconds ?? 5) } = options;
    const cam = this.cam(move, t, strength, blur); const zoom = this.hold(move, strength, blur);
    this.renderer.render({ ...cam, fov: (2 * Math.atan(Math.tan(rad(cam.fov) / 2) / zoom) * 180) / Math.PI }, finish, time);
  }
  /** Gets a picture ready for effects that need to know the subject. Takes a moment, once per photo. */
  prepareEffects() { this.effects ??= new EffectEngine(this.renderer); if (this.image && this.depth) this.effects.prepare(this.image, this.depth); }
  drawEffect(id: string, look: string, t: number, options: { strength?: number; finish?: Finish; time?: number; seconds?: number } = {}) {
    if (!this.depth) return;
    this.effects ??= new EffectEngine(this.renderer);
    const { strength = 1, finish = {}, seconds = 5, time = t * seconds } = options; const s = this.depth.stats; const r = this.renderer;
    this.effects.draw(id, look, t, { D: r.restDistance, sSub: r.sFor(s.subject), focusSub: s.subject, focusNear: s.near, focusFar: s.far, k: strength, blur: 0 }, finish, time, seconds);
  }
  dispose() { this.renderer.gl.getExtension('WEBGL_lose_context')?.loseContext(); }
}
