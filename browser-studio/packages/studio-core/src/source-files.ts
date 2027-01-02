/** What an editable project file carries, so people can check it before sending it. */
import type { MediaKind, Project } from '@openhiggsfield/contracts';
import { references } from './bundle.ts';
import { asset, type Clip, type Edit } from './library.ts';
import { speedOf } from './edit.ts';
import { takesOf } from './project.ts';

/** One appearance of a source on a timeline, in seconds of the original. */
export interface SourceUse { from: number; to: number; silent?: boolean; hidden?: boolean }
/** trimmed: more is sent than the edit plays. unused: on no timeline. earlier: in a take or saved data, not a current shot. */
export type SourceNote = 'trimmed' | 'muted' | 'hidden' | 'unused' | 'earlier';
/** A file without a size is missing on this device. */
export interface SourceFile { id: string; name: string; kind?: MediaKind; size?: number; notes: SourceNote[] }

// Frame rounding and container durations differ slightly from the clip lengths people chose.
const SLACK = 0.1;
export function notesFor(kind: MediaKind | undefined, full: number, uses: SourceUse[]): SourceNote[] {
  if (!uses.length) return ['unused'];
  const notes: SourceNote[] = [];
  if (kind !== 'image') {
    let end = 0, trimmed = false;
    for (const use of uses.toSorted((a, b) => a.from - b.from)) {
      if (use.from > end + SLACK) trimmed = true;
      end = Math.max(end, use.to);
    }
    if (trimmed || full > end + SLACK) notes.push('trimmed');
    if (uses.every(use => use.silent)) notes.push('muted');
  }
  if (uses.every(use => use.hidden)) notes.push('hidden');
  return notes;
}
const kindOf = (blob?: Blob) => (['image', 'video', 'audio'] as const).find(kind => blob?.type.startsWith(kind + '/'));

/** The files that exportEditBundle writes, in the same order. */
export async function editSources(edit: Edit): Promise<SourceFile[]> {
  const found = new Map<string, { name: string; kind: MediaKind; full: number; uses: SourceUse[] }>();
  const add = (id: string, name: string, kind: MediaKind, full: number, use: SourceUse) => {
    const row = found.get(id) ?? { name, kind, full, uses: [] };
    row.full = Math.max(row.full, full);
    row.uses.push(use);
    found.set(id, row);
  };
  const clip = (c: Clip) => add(c.assetId, c.name, c.kind, c.full, { from: c.from, to: c.from + c.length * speedOf(c), silent: c.volume === 0 });
  edit.clips.forEach(clip);
  edit.sounds.forEach(clip);
  for (const { render, length } of edit.moments ?? [])
    if (render) add(render.assetId, render.label, 'video', render.full, { from: render.from, to: render.from + length });
  return Promise.all([...found].map(async ([id, { name, kind, full, uses }]) => (
    { id, name, kind, size: (await asset(id))?.size || undefined, notes: notesFor(kind, full, uses) }
  )));
}

/** The files that exportBundle writes. Pictures and clips of the current shots come first. */
export async function projectSources(project: Project): Promise<SourceFile[]> {
  const names = new Map<string, { name: string; notes: SourceNote[] }>();
  const add = (id: string | undefined, name: string, notes: SourceNote[] = []) => { if (id && !names.has(id)) names.set(id, { name, notes }); };
  const shotName = (title: string, i: number) => title || 'Shot ' + (i + 1);
  for (const c of project.characters) add(c.imageId, c.name || 'Character');
  project.shots.forEach((shot, i) => {
    for (const id of [shot.imageId, shot.videoId, shot.guideId]) add(id, shotName(shot.title, i));
  });
  project.shots.forEach((shot, i) => {
    for (const take of takesOf(shot))
      for (const id of [take.imageId, take.videoId, take.guideId]) add(id, shotName(shot.title, i) + ' · ' + take.label, ['earlier']);
  });
  const kinds = references(project);
  for (const id of kinds.keys()) add(id, 'Other saved file', ['earlier']);
  return Promise.all([...names].map(async ([id, row]) => {
    const blob = await asset(id);
    return { id, ...row, kind: kindOf(blob) ?? kinds.get(id), size: blob?.size || undefined };
  }));
}
