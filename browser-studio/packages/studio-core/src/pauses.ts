/** Cutting time out of a whole timeline: every track closes up together, so what was in sync stays in sync. */
import { lengthOf, MIN, pack, syncAnimatic } from './edit.ts';
import type { Clip, Edit } from './library.ts';
import { newId } from './store.ts';

export interface TimeRange { start: number; end: number }
export interface PauseCut extends TimeRange {
  /** The same while the margin around a pause changes, so a choice survives moving a slider. */
  id: string;
  /** What would disappear with this pause. */
  loses?: 'shot' | 'title' | 'caption' | 'effect' | 'layer';
}

// Whole milliseconds, so that hundreds of cuts add up without drift.
const ms = (seconds: number) => Math.round(seconds * 1000);
const extent = (item: { start: number; length: number }): TimeRange => ({ start: ms(item.start), end: ms(item.start + item.length) });
const touches = (a: TimeRange, b: TimeRange) => a.start < b.end && b.start < a.end;
const covers = (a: TimeRange, b: TimeRange) => b.end > b.start && a.start <= b.start && b.end <= a.end;

function without(range: TimeRange, holes: TimeRange[]) {
  let parts = [range];
  for (const hole of holes) parts = parts.flatMap(part => !touches(part, hole) ? [part] : [
    { start: part.start, end: hole.start }, { start: hole.end, end: part.end },
  ].filter(p => p.end > p.start));
  return parts;
}

/** Turns quiet stretches into cuts that leave a margin of `keep` seconds and never damage a transition or a rendered section. */
export function planPauses(edit: Edit, quiet: TimeRange[], keep: number): PauseCut[] {
  const total = ms(lengthOf(edit)); const margin = ms(keep); const shortest = ms(MIN);
  const clips = edit.clips.map(extent);
  const fixed = clips.slice(1).map((clip, i) => ({ start: clip.start, end: clips[i]!.end })).filter(r => r.end > r.start)
    .concat((edit.moments ?? []).filter(m => m.render).map(extent));
  const effects = (edit.moments ?? []).filter(m => !m.render).map(extent);
  const titles = edit.titles.map(extent); const captions = (edit.captions ?? []).map(extent);
  const cuts: PauseCut[] = [];
  let last = -Infinity;
  for (const range of quiet) {
    const from = ms(range.start); const to = Math.min(total, ms(range.end));
    // Silence before the first word and after the last one needs no margin on the outside.
    const wanted = { start: from <= 0 ? 0 : from + margin, end: to >= total ? total : to - margin };
    for (const [i, part] of without(wanted, fixed).entries()) {
      let { start, end } = part;
      // The editor cannot hold a picture shorter than MIN, so leave none behind.
      if (start - last < shortest) start = last + shortest;
      for (const clip of clips) if (start > clip.start && start < clip.end) start = Math.max(start, clip.start + shortest);
      for (const clip of clips) if (end > clip.start && end < clip.end) end = Math.min(end, clip.end - shortest);
      if (end - start < 100) continue;
      const cut = { start, end };
      const loses = clips.some(c => covers(cut, c)) ? 'shot' as const : titles.some(t => touches(cut, t)) ? 'title' as const
        : captions.some(c => covers(cut, c)) ? 'caption' as const : effects.some(m => covers(cut, m)) ? 'effect' as const
        : edit.layers?.some(l => covers(cut, extent(l))) ? 'layer' as const : undefined;
      cuts.push({ id: from + '/' + i, start: start / 1000, end: end / 1000, ...(loses && { loses }) });
      last = end;
    }
  }
  return cuts;
}

/** Where a time ends up once the cuts are gone. */
export function timeAfter(cuts: TimeRange[], seconds: number) {
  const at = ms(seconds);
  return (at - cuts.reduce((sum, c) => sum + Math.max(0, Math.min(at, ms(c.end)) - ms(c.start)), 0)) / 1000;
}

/**
 * Removes the cuts from every track. Pictures and the sounds in `heard` are cut at the same places.
 * Other sounds, such as music, play on without a cut and finish at the same point of the film as before.
 */
export function removePauses(edit: Edit, cuts: TimeRange[], heard: ReadonlySet<string>): Edit {
  if (!cuts.length) return edit;
  const holes = cuts.map(c => ({ start: ms(c.start), end: ms(c.end) }));
  const move = <T extends { start: number; length: number }>(item: T): T => {
    const start = timeAfter(cuts, item.start);
    return { ...item, start, length: ms(timeAfter(cuts, item.start + item.length) - start) / 1000 };
  };
  const pieces = <T extends Clip>(clip: T): T[] => {
    const whole = extent(clip); const parts = without(whole, holes);
    return parts.map((part, i) => ({
      ...clip,
      // The first piece keeps the name that a transition or a linked sound refers to.
      id: i ? newId('clip') : clip.id,
      start: timeAfter(cuts, part.start / 1000), length: (part.end - part.start) / 1000,
      from: (ms(clip.from) + part.start - whole.start) / 1000,
      transition: i === parts.length - 1 ? clip.transition : undefined,
      fadeIn: i ? undefined : clip.fadeIn, fadeOut: i === parts.length - 1 ? clip.fadeOut : undefined,
    }));
  };
  const changed = new Set(edit.clips.filter(c => holes.some(h => touches(h, extent(c)))).map(c => c.id));
  // A picture that is now in pieces can no longer time what was linked to it.
  const free = (shotId?: string) => !!shotId && changed.has(shotId);
  const clips = edit.clips.flatMap(clip => clip.kind === 'image' ? [move(clip)].filter(c => c.length > 0) : pieces(clip));
  const sounds = edit.sounds.flatMap((sound): Clip[] => {
    const cut = heard.has(sound.id) && holes.some(h => touches(h, extent(sound)));
    if (sound.follow && !cut && !free(sound.follow.shotId))
      return [sound.follow.shotId ? sound : { ...sound, follow: { delay: timeAfter(cuts, sound.follow.delay) } }];
    if (sound.length <= 0) return [];
    const loose = { ...sound, follow: undefined };
    if (cut) return pieces(loose);
    const moved = move(loose);
    // An effect that sits wholly inside a pause is still wanted. Let it play where the pause was.
    return [moved.length > 0 ? moved : { ...moved, length: sound.length }];
  });
  const captions = edit.captions?.map(cue => move(free(cue.shotId) ? { ...cue, shotId: undefined } : cue)).filter(c => c.length > 0);
  const titles = edit.titles.map(move).filter(t => t.length > 0);
  const moments = edit.moments?.map(move).filter(m => m.length >= 0.05);
  // A video layer is cut with the film under it, so someone talking in a corner stays in sync.
  const layers = edit.layers?.flatMap(l => l.kind === 'video' ? pieces(l) : [move(l)]).filter(l => l.length >= 0.05);
  return syncAnimatic({ ...edit, clips: pack(clips), sounds, titles,
    ...(captions && { captions }), ...(moments && { moments }), ...(layers && { layers }), updatedAt: Date.now() });
}
