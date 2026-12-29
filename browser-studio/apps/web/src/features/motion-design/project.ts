import { createStore, del, set, update, values } from 'idb-keyval';
import { sharedDraft } from '../../kit/shared-draft.ts';
import { bars, first, stack, type Design, type Key } from './paint.ts';

export interface Scene extends Design { id: string; mark?: { blob: Blob; name: string } }
export interface Composition { name: string; fps: number; aspect: string; scenes: Scene[]; parent?: string }
export interface Version { id: string; number: number; saved: number; project: Composition; thumbnail: string }

export function scene(design: Design = first): Scene {
  return { ...design, id: crypto.randomUUID(), layers: design.layers ?? stack() };
}
export function initial(design = first): Composition {
  return { name: 'Studio notes', fps: design.fps, aspect: design.aspect, scenes: [scene(design)] };
}
export const templates: Record<string, Design> = {
  'Title card': first,
  'Data story': { ...first, mode: 'chart', text: 'Where we ride', label: 'ROUTE SURVEY   /   KM',
    rows: 'Canal,48\nHarbour,27\nMeadow,64\nTown,31', background: '#132b38', accent: '#56ebca' },
  'Identity': { ...first, mode: 'logo', text: 'Pale sun', label: 'FIELD RECORDINGS', background: '#3b1831', accent: '#ff8263' },
};
export const chartExample = scene(templates['Data story']!);
export function issue(d: Design) {
  if (!d.text.trim() || d.text.split('\n').length>6) return 'Enter one to six lines of type.';
  if (d.mode === 'chart') try { bars(d.rows); } catch (e) { return (e as Error).message; }
  return '';
}

export const frames = (p: Composition) => p.scenes.reduce((n, d) => n + d.seconds * p.fps, 0);
export const startOf = (p: Composition, i: number) => p.scenes.slice(0,i).reduce((n,d) => n + d.seconds * p.fps, 0);
export function minSeconds(scene: Scene, fps: number) {
  return Math.max(2, ...(scene.layers ?? []).map(layer => Math.ceil((layer.keys?.length ?? 0) / fps)));
}
// Keep the original times in the draft when changing duration or frame rate.
// Snap for the editor and Theatre together, reserving one frame per later key
// so two close keys never become a single, unselectable marker.
export function frameKeys(keys: Key[], count: number) {
  let previous = -1;
  return keys.map((key, i) => {
    const nearest = Math.round(key.time * (count - 1));
    previous = Math.min(count - keys.length + i, Math.max(previous + 1, nearest));
    return { ...key, time: previous / (count - 1) };
  });
}
/** The last frame before a cut belongs entirely to the outgoing scene. */
export function locate(p: Composition, at: number) {
  let frame = Math.max(0, Math.min(frames(p)-1, Math.floor(at)));
  for (const [i,d] of p.scenes.entries()) {
    const count = p.fps * d.seconds;
    if (frame < count) return { index: i, scene: d, frame, t: frame / (count-1) };
    frame -= count;
  }
  throw Error('Add a scene first.');
}

// Keep the editable fields as the source of truth. Old projects without
// explicit layers get the original stack once, before compiling their tracks.
function editable(project:Composition): Composition {
  return {...project, scenes:project.scenes.map(d=>d.layers ? d : {...d,layers:stack()})};
}

// A draft can be replaced. Versions have unique keys and retain their own copy
// of each source logo, independent of the library and subsequent edits.
let storage: ReturnType<typeof createStore> | undefined;
const store = () => storage ??= createStore('openhiggsfield-motion', 'designs');
export type Tab = 'design' | 'layers' | 'curve' | 'versions';
export interface MotionDraft {
  project: Composition; at: number; panel: Tab; selection?: string;
  past?: Composition[]; future?: Composition[];
}
function read(stored: unknown): MotionDraft {
  const saved = stored as MotionDraft | Composition;
  if ('project' in saved) return {
    ...saved, project:editable(saved.project), past:(saved.past ?? []).map(editable), future:(saved.future ?? []).map(editable),
  };
  return { project: editable(saved), panel:'design', at: Math.floor(saved.scenes[0]!.seconds * saved.fps * .55) };
}
// The playhead, panel and selected layer belong to one tab.
export const designDraft = () => sharedDraft<MotionDraft>(store, 'openhiggsfield-motion', 'draft', {
  read, same:(a,b) => a.project === b.project && a.past === b.past && a.future === b.future,
});
export async function keepVersion(input: Omit<Version,'number'>): Promise<Version> {
  let number = 0;
  await update<{ seq: number }>('sequence', old => ({ seq: number = (old?.seq ?? 0) + 1 }), store());
  const version = { ...input, number };
  await set(version.id, version, store());
  return version;
}
export const dropVersion = (id: string) => del(id, store());
export async function history() {
  return (await values<Version | Composition | { seq: number }>(store()))
    .filter((v): v is Version => 'saved' in v).map(v=>({...v,project:editable(v.project)})).sort((a,b) => b.number-a.number);
}
