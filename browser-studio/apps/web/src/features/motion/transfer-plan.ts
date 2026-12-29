import type { MediaInput } from '@openhiggsfield/contracts';
import { newId, type FramingPoint } from '@openhiggsfield/studio-core';

export const modes = { transfer: 'Transfer motion', cast: 'Cast an animation', animation: 'Animate a clip' };
export type Mode = keyof typeof modes;
export const targets = {
  subject: 'Replace a person', object: 'Replace an object', outfit: 'Change clothing',
  place: 'Replace the setting', style: 'Change the look',
};
export const looks = {
  ink: ['Night ink', 'Hand-drawn animation, indigo shadows, fine pen outlines and pools of warm lamplight.', 'night-crossing'],
  paper: ['Paper layers', 'Cut paper animation, overlapping torn shapes and shadows on pale fibres.', 'amber-dunes'],
  paint: ['Studio washes', 'Painted animation, flowing gouache textures and soft orange light.', 'ember-tide'],
  chalk: ['Chalk lines', 'Animated chalk outlines on a rich violet ground, bold white highlights.', 'violet-gate'],
} as const;
export interface FileInput extends MediaInput { name: string }
export type Mark = FramingPoint & { hide?: boolean };
export interface Role {
  id: string; picture: FileInput; name: string; marks: Mark[]; path: FramingPoint[];
  width: number; height: number;
}
export type Clip = FileInput & { example?: boolean };
export interface Draft {
  mode: Mode; target: keyof typeof targets; roles: Role[]; look: keyof typeof looks; prompt: string;
  clip?: Clip; audio: 'original' | 'silent' | 'new'; replacement?: FileInput; scale: '480' | '1080';
  source: 'comfyui' | 'fal'; seed: number; cuts?: number[]; revision: string; result?: string;
}
export interface History { now: Draft; undo: Draft[]; redo: Draft[] }
export function blank(mode: Mode): Draft {
  return { mode, target: mode === 'animation' ? 'style' : 'subject', roles: [], look: 'ink', prompt: '',
    audio: 'original', scale: '480', source: 'comfyui', seed: crypto.getRandomValues(new Uint32Array(1))[0]! >>> 1,
    revision: newId('transfer') };
}
export function makeRole(picture: FileInput, index: number): Role {
  return { id: newId('role'), picture, name: 'Role ' + (index + 1), marks: [], path: [], width: 32, height: 65 };
}
export function revise(h: History, patch: Partial<Draft>): History {
  // A change to soundtrack or export dimensions reuses the same model takes.
  const fresh = Object.keys(patch).some(k => !['audio', 'replacement', 'scale'].includes(k));
  const now = { ...h.now, result: undefined, ...patch, revision: fresh ? newId('transfer') : h.now.revision };
  return { undo: [...h.undo, h.now].slice(-30), now, redo: [] };
}
export function travel(h: History, direction: 'undo' | 'redo'): History {
  const next = h[direction].at(-1);
  if (!next) return h;
  const other = direction === 'undo' ? 'redo' : 'undo';
  return { ...h, now: next, [direction]: h[direction].slice(0, -1), [other]: [...h[other], h.now] };
}
export function swapSource(clip?: Clip): Partial<Draft> {
  return { clip, cuts: undefined, ...(clip?.example ? { audio: 'silent' as const } : { audio: 'original' as const }) };
}
export const clearPaths = (roles: Role[]) => roles.map(r => ({ ...r, marks: [], path: [] }));
export function markAt(marks: Mark[], point: Mark) {
  return [...marks.filter(p => Math.abs(p.time - point.time) > .001), point].sort((a,b) => a.time - b.time);
}
export function anchorPoints(role: Role) {
  const seen = role.marks.filter(p => !p.hide);
  if (!seen.length || seen[0]!.time === 0) return seen;
  // The flow tracker needs a frame-zero anchor. Selection is disabled until the
  // first real mark and tracking restarts with the actual patch on that frame.
  return [{ ...seen[0]!, time: 0 }, ...seen];
}
export function position(role: Role, time: number) {
  const mark = role.marks.findLast(p => p.time <= time);
  if (!mark || mark.hide) return;
  const past = role.path.findLast(p => p.time <= time);
  if (!past || past.time < mark.time) return mark;
  if (past.lost) return;
  const next = role.path.find(p => p.time > time);
  if (!next || next.lost || next.cut || next.manual) return past;
  const t = (time - past.time) / (next.time - past.time);
  return { x: past.x + (next.x - past.x) * t, y: past.y + (next.y - past.y) * t };
}
export interface Window { start: number; end: number; frames: number; fps: number }
export function windows(seconds: number, cuts: number[], cloud: boolean): Window[] {
  if (!Number.isFinite(seconds) || seconds < 4 || seconds > 44.001) throw Error('Choose a clip between 4 and 44 seconds.');
  if (cloud) {
    // Keep the whole performance together. The endpoint accepts 3–15 seconds.
    if (seconds > 15) throw Error('Choose a clip of 15 seconds or less, or use the local model.');
    return [{ start: 0, end: seconds, frames: Math.ceil(seconds * 24), fps: 24 }];
  }
  const list: Window[] = [];
  let start = 0;
  for (const cut of [...cuts].sort((a,b) => a-b).concat(seconds)) {
    if (cut <= start || cut > seconds || !Number.isFinite(cut)) continue;
    // Equal subdivisions avoid a tiny tail. Repeat the last source frame to
    // reach 4n+1, then discard that padding on the original time line.
    const count = Math.max(1, Math.ceil((cut - start) / 5));
    const length = (cut - start) / count;
    for (let i=0; i<count; i++) {
      const end = i+1 === count ? cut : start + length;
      list.push({ start, end, frames: 4 * Math.ceil(length * 4) + 1, fps: 16 });
      start = end;
    }
  }
  return list;
}
export const sourceTime = (part: Window, seconds: number) => Math.max(part.start, Math.min(part.end - .001, part.start + seconds));
export const layers = (d: Draft) => d.target === 'style' ? [undefined] : d.roles;
export function visible(role: Role | undefined, part: Window) {
  if (!role) return true;
  for (let i=0; i<part.frames; i++) if (position(role, sourceTime(part, i/part.fps))) return true;
  return false;
}
export function instruction(d: Draft, role?: Role) {
  const scene = d.source === 'fal' ? '@Video1' : 'the clip';
  const reference = d.source === 'fal' ? '@Image1' : 'the picture';
  const keep = 'Match the camera, poses, movement and timing of ' + scene + '.';
  const target = role?.marks.find(p => !p.hide);
  const location = target && d.source === 'fal' ? ' near ' + Math.round(target.x) + '% across and ' + Math.round(target.y) + '% down at ' + target.time + 's' : '';
  const who = (role?.name || 'the marked subject') + location;
  const style = d.mode === 'cast' ? 'Match the drawing style of the animation.' : '';
  const change = d.target === 'style'
    ? looks[d.look][1] + (d.roles.length ? ' Use the visual references in ' + reference + '.' : '')
    : d.target === 'place' ? 'Keep ' + who + ' unchanged. Set the action in the location from ' + reference + '.'
    : d.target === 'outfit' ? 'Dress ' + who + ' in the clothing from ' + reference + '. Keep their face unchanged.'
    : 'Replace ' + who + ' with the ' + (d.target === 'object' ? 'object' : 'character') + ' from ' + reference + '.';
  return [keep, change, style, d.mode === 'cast' && d.clip?.example ? '' : d.prompt.trim()].filter(Boolean).join(' ');
}
export function problem(d: Draft, duration: number) {
  const max = d.source === 'fal' ? 15 : d.mode === 'transfer' ? 30 : 44;
  if (!d.clip) return 'Add a clip or start with an example.';
  if (!Number.isFinite(duration) || duration < 4 || duration > max + .001) return 'Choose a clip between 4 and ' + max + ' seconds.';
  if (d.target !== 'style') {
    if (!d.roles.length) return 'Add at least one reference picture.';
    if (d.target === 'place' && d.roles.length > 1) return 'Keep one location picture. Remove the others or change the mode.';
    if (d.roles.length > 4) return 'Keep up to four roles. Remove extra pictures or return to the style board.';
    const missing = d.roles.find(r => !r.path.length || !r.marks.some(p => !p.hide));
    if (missing) return 'Select ' + (missing.name || 'the subject') + ' in the preview and follow its motion.';
  }
  if (d.audio === 'new' && !d.replacement) return 'Add a replacement recording.';
  return '';
}
