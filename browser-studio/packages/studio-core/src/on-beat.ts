/** Moving the cuts of a linked timeline onto the beat of its music, by trimming or extending each shot. */
import { changeClip, lengthOf, MIN, pack, syncAnimatic } from './edit.ts';
import type { Clip, Edit } from './library.ts';

export interface BeatGrid {
  bpm: number;
  /** A beat, in seconds from the start of the sound file, so that moving or trimming the sound keeps it right. */
  first: number;
  /** Cut on every 1st, 2nd, 4th… beat, counted from the first. */
  every: number;
}
export interface BeatCut {
  /** The shot that ends here. */
  id: string;
  /** When the picture changes, now and after the move. In a transition that is its middle. */
  before: number; after: number;
  length: number;
  /** The beat it lands on, counted from 1. */
  beat?: number;
  /** Why it is not on a beat. */
  off?: 'footage' | 'music' | 'rendered';
}
const round = (v: number) => Math.round(v * 1000) / 1000;
const overlap = (c?: Clip) => c?.transition?.length ?? 0;
const end = (c: { start: number; length: number }) => c.start + c.length;

/** Sounds with a beat of their own on the timeline. One that is linked to a shot would move along with the cuts. */
export const beatSources = (edit: Edit) => edit.sounds.filter(s => s.length > 0 && !s.follow?.shotId);

/** Where the sound's beats are on the timeline. */
export function beatTimes(sound: Clip, { bpm, first }: Pick<BeatGrid, 'bpm' | 'first'>) {
  const period = 60 / bpm; const zero = sound.start - sound.from + first;
  const times: { time: number; beat: number }[] = [];
  for (let k = Math.ceil((sound.start - zero) / period - 1e-6); zero + k * period < end(sound) && times.length < 20000; k++)
    times.push({ time: zero + k * period, beat: k + 1 });
  return times;
}

/** Each cut goes to the nearest beat that its footage can reach. Later cuts aim for their old times, so the film keeps its length. */
export function planBeatCuts(edit: Edit, sound: Clip, grid: BeatGrid): BeatCut[] {
  if (!(grid.bpm >= 20 && grid.bpm <= 400) || !Number.isFinite(grid.first)) throw Error('Enter a tempo between 20 and 400 beats per minute.');
  const beats = beatTimes(sound, grid).filter(b => (b.beat - 1) % grid.every === 0);
  const rendered = (edit.moments ?? []).filter(m => m.render);
  let start = 0;
  return edit.clips.map((clip, i) => {
    const leave = overlap(clip);
    const before = end(clip) - leave / 2;
    const cut = (length: number) => start + length - leave / 2;
    // A transition keeps its length, and the editor cannot hold a shot shorter than MIN.
    const shortest = Math.max(MIN, overlap(edit.clips[i - 1]) + leave);
    const longest = clip.kind === 'image' ? Infinity : changeClip(edit, clip.id, { length: clip.full * 100 }).clips[i]!.length;
    let length = Math.max(shortest, Math.min(longest, before - start + leave / 2));
    let beat: number | undefined; let off: BeatCut['off'];
    if (rendered.some(m => m.start < end(clip) && clip.start < end(m))) { length = clip.length; off = 'rendered'; }
    else if (before < sound.start || before > end(sound) + 0.05) off = 'music';
    else {
      let best: typeof beats[number] | undefined;
      for (const b of beats) if (b.time >= cut(shortest) - 1e-6 && b.time <= cut(longest) + 1e-6
        && (!best || Math.abs(b.time - before) < Math.abs(best.time - before))) best = b;
      if (best) { length = best.time - start + leave / 2; beat = best.beat; } else off = 'footage';
    }
    length = round(length);
    const after = round(cut(length));
    start = round(start + length - leave);
    return { id: clip.id, before: round(before), after, length, ...(beat !== undefined && { beat }), ...(off && { off }) };
  });
}

/** Captions written over footage that the plan trims away. */
export const captionsLost = (edit: Edit, sound: Clip, cuts: BeatCut[]) => (edit.captions?.length ?? 0) - (moveOntoBeat(edit, sound, cuts).captions?.length ?? 0);

/**
 * Gives every shot its planned length. Titles, captions, Moments and short sounds move with the shot they are on.
 * The music stays, and so does a sound that runs across several shots, such as a voiceover, with its captions.
 */
export function moveOntoBeat(edit: Edit, sound: Clip, cuts: BeatCut[]): Edit {
  const clips = pack(edit.clips.map((c, i) => ({ ...c, length: cuts[i]!.length })));
  const old = cuts.map(c => c.before); const fresh = cuts.map(c => c.after);
  const shot = (t: number) => { const i = old.findIndex(cut => t < cut - 1e-6); return i < 0 ? old.length - 1 : i; };
  const shift = (i: number) => clips[i]!.start - edit.clips[i]!.start;
  const last = old.length - 1;
  const filmEnd = lengthOf({ ...edit, room: undefined, sounds: [], titles: [], captions: [] });
  const open = (t: number) => t >= filmEnd - 1e-6 ? t + (fresh[last]! - old[last]!) : Math.min(t + shift(shot(t)), fresh[shot(t)]!);
  // What reaches the end of a shot still does when the shot gets longer.
  const close = (t: number) => {
    if (t > filmEnd + 1e-6) return open(t);
    const i = shot(t - 0.002);
    return t >= old[i]! - 0.01 ? fresh[i]! : Math.min(t + shift(i), fresh[i]!);
  };
  const move = <T extends { start: number; length: number }>(item: T): T => {
    const start = Math.max(0, open(item.start));
    return { ...item, start: round(start), length: round(close(end(item)) - start) };
  };
  // A short title is pulled back into its shot instead of flashing by.
  const hold = <T extends { start: number; length: number }>(item: T, least: number): T => {
    const moved = move(item); const length = Math.max(moved.length, Math.min(least, item.length));
    return { ...moved, start: round(Math.max(0, moved.start - (length - moved.length))), length: round(length) };
  };
  const across = (s: Clip) => !s.follow && (s.id === sound.id || shot(s.start) !== shot(end(s) - 0.002));
  const long = edit.sounds.filter(s => s.id !== sound.id && s.assetId !== sound.assetId && s.volume > 0 && across(s));
  const spoken = (c: { start: number; length: number }) => long.some(s => Math.min(end(s), end(c)) - Math.max(s.start, c.start) > c.length / 2);
  const sounds = edit.sounds.map(s => s.follow || across(s) ? s : { ...s, start: round(Math.max(0, s.start + shift(shot(s.start)))) });
  const captions = edit.captions?.map(c => c.shotId || spoken(c) ? c : move(c)).filter(c => c.length >= Math.min(MIN, 0.1) || c.shotId);
  return syncAnimatic({
    ...edit, clips, sounds, titles: edit.titles.map(t => hold(t, 1)),
    ...(captions && { captions }), ...(edit.moments && { moments: edit.moments.map(m => m.render ? { ...m, start: round(m.start + shift(shot(m.start))) } : hold(m, 0.05)) }),
    updatedAt: Date.now(),
  });
}
