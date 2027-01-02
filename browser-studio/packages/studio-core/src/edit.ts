/** The timeline of the editing room. Only picture clips are packed. Unlinked tracks use absolute times. */
import type { Clip, Edit, TransitionKind } from './library.ts';
import { newId } from './store.ts';
export const MIN = 0.2; const round = (v: number) => Math.round(v * 1000) / 1000;
const overlap = (c?: Clip) => c?.transition?.length ?? 0;
export const SPEEDS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 4] as const;
export const speedOf = (c: Pick<Clip, 'kind' | 'speed'>) => c.kind === 'video' ? c.speed ?? 1 : 1;
/** The moment of the source that is seen at a moment of the timeline. */
export const sourceAt = (c: Clip, seconds: number) => c.from + (seconds - c.start) * speedOf(c);
/** A transition belongs to an ordered pair. Consume the tail and head once.
 * On a trim the earlier overlap has priority, so three pictures never play at once. */
export function pack(clips: Clip[]): Clip[] {
  let at = 0; let incoming = 0;
  return clips.map(({ transition, ...clip }, i) => {
    const next = clips[i + 1]; const c: Clip = { ...clip, start: round(at) };
    const length = transition && next?.id === transition.to ? round(Math.min(transition.length, c.length - incoming, next.length)) : 0;
    if (transition && length > 0) c.transition = { ...transition, length };
    incoming = overlap(c); at += c.length - incoming;
    return c;
  });
}
export function transitionLimit(e: Edit, i: number) {
  const a = e.clips[i]; const b = e.clips[i + 1];
  return a && b ? Math.max(0, round(Math.min(a.length - overlap(e.clips[i - 1]), b.length - overlap(b)))) : 0;
}
export function setTransition(e: Edit, i: number, kind?: TransitionKind, length = 0.5): Edit {
  const a = e.clips[i]; const b = e.clips[i + 1]; if (!a || !b) return e;
  const transition = kind ? { kind, length: Math.min(length, transitionLimit(e, i)), to: b.id } : undefined;
  return touch({ ...e, clips: e.clips.map((c) => c === a ? { ...c, transition } : c) });
}
/** Preview and offline audio use the same linear envelope. */
export function clipVolume(e: Edit, i: number, seconds: number) {
  const c = e.clips[i]!; const t = seconds - c.start; const enter = overlap(e.clips[i - 1]); const leave = overlap(c);
  return c.volume * Math.max(0, Math.min(1, enter ? t / enter : 1, leave ? (c.length - t) / leave : 1));
}
/** A sound can become shorter than its fades, for example when its shot is trimmed. They then share what is left. */
export function soundFades({ fadeIn = 0, fadeOut = 0, length }: Clip) {
  const share = Math.min(1, length / (fadeIn + fadeOut || 1));
  return { enter: fadeIn * share, leave: fadeOut * share };
}
export function soundVolume(c: Clip, seconds: number) {
  const t = seconds - c.start; const { enter, leave } = soundFades(c);
  return c.volume * Math.max(0, Math.min(1, enter ? t / enter : 1, leave ? (c.length - t) / leave : 1));
}
export function lengthOf(e: Edit) {
  if (e.room) return e.room.duration;
  let length = 0;
  for (const track of [e.clips, e.sounds, e.titles, e.captions ?? []]) for (const c of track) length = Math.max(length, c.start + c.length);
  return length;
}
export const newEdit = (name = 'Untitled edit'): Edit => ({ id: newId('edit'), name, aspect: '16:9', clips: [], sounds: [], titles: [], updatedAt: Date.now() });
/** Recalculate from the full source every time, so a lengthened shot restores previously trimmed audio. */
export function syncAnimatic(edit: Edit): Edit {
  const frames = new Map(edit.clips.map(c => [c.id, c]));
  const last = edit.clips.at(-1);
  const filmEnd = last ? round(last.start + last.length) : 0;
  const sounds = edit.sounds.flatMap((sound): Clip[] => {
    if (!sound.follow) return [sound];
    const { shotId, delay } = sound.follow;
    const shot = shotId ? frames.get(shotId) : undefined;
    if (shotId && !shot) return [];
    const window = shot?.length ?? filmEnd;
    const start = round((shot?.start ?? 0) + Math.min(delay, window));
    const length = round(Math.max(0, Math.min(sound.full - sound.from, window - delay)));
    return [{ ...sound, start, length }];
  });
  const captions = edit.captions?.flatMap(cue => {
    if (!cue.shotId) return [cue];
    const shot = frames.get(cue.shotId);
    return shot ? [{ ...cue, start: shot.start, length: shot.length }] : [];
  });
  return { ...edit, sounds, captions };
}
const touch = (e: Edit): Edit => syncAnimatic({ ...e, clips: pack(e.clips), updatedAt: Date.now() });
export const addClip = (e: Edit, clip: Omit<Clip, 'id' | 'start' | 'from' | 'volume'>): Edit => (clip.kind === 'audio' ? touch({ ...e, sounds: [...e.sounds, { ...clip, id: newId('clip'), start: 0, from: 0, volume: 1 }] }) : touch({ ...e, clips: [...e.clips, { ...clip, id: newId('clip'), start: 0, from: 0, volume: 1 }] }));
export function changeClip(e: Edit, id: string, patch: Partial<Clip>): Edit {
  const fix = (c: Clip): Clip => { if (c.id !== id) return c; const next = { ...c, ...patch };
    if (next.kind !== 'video' || next.speed === 1) delete next.speed;
    // A new speed keeps the same part of the source, so the clip takes more or less time.
    const speed = Math.min(4, Math.max(0.25, speedOf(next))); if (next.speed) next.speed = speed;
    if (patch.speed !== undefined && patch.length === undefined) next.length = c.length * speedOf(c) / speed;
    if (c.follow && (patch.start !== undefined || patch.length !== undefined || patch.from !== undefined)) delete next.follow;
    const from = Math.min(Math.max(0, next.from), Math.max(0, next.full - MIN * speed)); const room = next.kind === 'image' ? Infinity : speed === 1 ? next.full - from : Math.floor((next.full - from) / speed * 1000) / 1000; return { ...next, from: round(from), length: round(Math.min(room, Math.max(MIN, next.length))), start: round(Math.max(0, next.start)), volume: Math.min(1, Math.max(0, next.volume)) }; };
  return touch({ ...e, clips: e.clips.map(fix), sounds: e.sounds.map(fix) });
}
export function splitAt(e: Edit, id: string, seconds: number): Edit {
  const cut = (list: Clip[]) => list.flatMap((c, i) => {
    const at = round(seconds - c.start); const rest = round(c.length - at);
    if (c.id !== id || at < Math.max(MIN, overlap(list[i - 1])) || rest < Math.max(MIN, overlap(c))) return [c];
    return [{ ...c, follow: undefined, transition: undefined, fadeOut: undefined, length: at }, { ...c, follow: undefined, fadeIn: undefined, id: newId('clip'), start: round(seconds), from: c.kind === 'image' ? 0 : round(c.from + at * speedOf(c)), length: rest }];
  });
  const clips = cut(e.clips);
  // A split creates two independent pictures. Keep the original cue intact across the cut.
  const divided = clips.length !== e.clips.length;
  const index = clips.findIndex(c => c.id === id);
  const [first, second] = divided && index >= 0 ? [clips[index], clips[index + 1]] : [];
  const sounds = cut(e.sounds).map(c => {
    if (!first || !second || c.follow?.shotId !== id) return c;
    // A line that is waiting for a longer shot has nothing to keep in place. Unlinked it would be an
    // empty sound that never returns, so let it wait on the part that now follows.
    return c.length > 0 ? { ...c, follow: undefined }
      : { ...c, follow: { shotId: second.id, delay: round(Math.max(0, c.follow.delay - first.length)) } };
  });
  const captions = e.captions?.map(c => divided && c.shotId === id ? { ...c, shotId: undefined } : c);
  return touch({ ...e, clips, sounds, captions });
}
export function moveClip(e: Edit, id: string, by: number): Edit { const from = e.clips.findIndex((c) => c.id === id); if (from < 0) return e; const to = Math.min(e.clips.length - 1, Math.max(0, from + by)); const clips = [...e.clips]; clips.splice(to, 0, clips.splice(from, 1)[0]!); return touch({ ...e, clips }); }
export const removeItem = (e: Edit, id: string): Edit => touch({ ...e, clips: e.clips.filter((c) => c.id !== id), sounds: e.sounds.filter((c) => c.id !== id), captions: e.captions?.filter((t) => t.id !== id), titles: e.titles.filter((t) => t.id !== id) });
export const clipAt = (e: Edit, seconds: number) => e.clips.find((c) => seconds >= c.start && seconds < c.start + c.length);
