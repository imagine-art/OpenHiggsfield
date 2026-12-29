import { newId } from './store.ts';
import type { Clip } from './library.ts';

export const momentKinds = ['light', 'colour', 'focus', 'camera', 'angle'] as const;
export type MomentKind = typeof momentKinds[number];
export type MomentBox = { left: number; top: number; width: number; height: number };
/** Rendered picture patches never replace, retime or mute the underlying audio. */
export interface MomentRender {
  assetId: string;
  label: string;
  full: number;
  from: number;
  box?: MomentBox;
}
/** Absolute timeline seconds, independent of cuts, trims and transitions. */
export interface Moment {
  id: string;
  kind: MomentKind | 'render';
  start: number;
  length: number;
  strength: number;
  x: number;
  y: number;
  fade: number;
  render?: MomentRender;
}
const clamp = (n: number, low: number, high: number) => Math.max(low, Math.min(n, high));
const round = (n: number) => Math.round(n * 1000) / 1000;

/** Clamp a dragged handle to the picture track, preserving the other handle. */
export function trimMoment(m: Moment, side: 'start' | 'end' | 'move', at: number, duration: number): Moment {
  const min = Math.min(0.05, duration);
  const length = Math.min(duration, m.length);
  if (side === 'move') return { ...m, start: round(clamp(at, 0, duration - length)), length: round(length) };
  const end = clamp(m.start + m.length, min, duration);
  const start = clamp(m.start, 0, end - min);
  if (side === 'start') {
    const value = round(clamp(at, m.render ? Math.max(0, start - m.render.from) : 0, end - min));
    return { ...m, start: value, length: round(end - value),
      ...(m.render && { render: { ...m.render, from: round(m.render.from + value - start) } }) };
  }
  const limit = m.render ? Math.min(duration, start + m.render.full - m.render.from) : duration;
  return { ...m, start: round(start), length: round(clamp(at, start + min, limit) - start) };
}
export function newMoment(kind: MomentKind, time: number, duration: number): Moment {
  const start = clamp(time, 0, Math.max(0, duration - 0.25));
  return { id: newId('moment'), kind, start: round(start), length: round(Math.min(3, duration - start)),
    strength: kind === 'colour' ? -100 : 50, x: 50, y: 50, fade: 0 };
}

export function renderedMoment(start: number, length: number, render: MomentRender): Moment {
  if (!render.assetId || !Number.isFinite(render.full) || render.full <= 0 || !Number.isFinite(start) || start < 0 ||
      !Number.isFinite(length) || length < .05 || render.from < 0 || render.from + length > render.full + .002)
    throw new Error('The result does not cover this selection. Choose a shorter range or render again.');
  return { id: newId('moment'), kind: 'render', start, length, render, strength: 100, x: 50, y: 50, fade: 0 };
}

export function momentClip(m: Moment): Clip | undefined {
  if (m.kind !== 'render' || !m.render) return;
  const { assetId, label, from, full } = m.render;
  return { id: m.id, assetId, name: label, kind: 'video', start: m.start, length: m.length, from, full, volume: 0 };
}

export function momentAt(m: Moment, time: number) {
  if (time < m.start || time >= m.start + m.length || m.length <= 0) return;
  const progress = (time - m.start) / m.length;
  const weight = m.fade ? Math.min(1, Math.min(progress, 1 - progress) * 100 / m.fade) : 1;
  const strength = m.strength / 100;
  const eased = progress * progress * (3 - 2 * progress);
  const power = m.kind === 'camera' ? (strength < 0 ? 1 - eased : eased) * Math.abs(strength) : strength;
  return { kind: m.kind, power: weight * power, x: m.x / 100, y: m.y / 100 };
}
