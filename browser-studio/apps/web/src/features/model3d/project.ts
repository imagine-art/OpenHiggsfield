import { del, get, keys, set, setMany } from 'idb-keyval';
import type { Layout, Tool } from './shot.ts';

export interface Asset { name: string; blob: Blob }
export type Source =
  | { type: 'vase' }
  | { type: 'relief'; photo: Asset }
  | { type: 'object'; mesh: Asset; origin: 'Import' | 'TripoSR' | 'Tripo' };
export interface Model {
  source: Source;
  texture?: Asset;
  tint: string;
  shine: number | null;
  width: number;
  height: number;
  depth: number;
  neck: number;
  bones: number;
  motion: 'still' | 'spin' | 'bend' | 'twist';
  degrees: number;
  seconds: number;
  scene?: Layout;
}
export interface View {
  position?: number[];
  target?: number[];
  wire: boolean;
  joints: boolean;
  time: number;
  play: boolean;
  selected?: string;
  tool?: Tool;
  snap?: boolean;
  sceneTime?: number;
  scenePlaying?: boolean;
}
export interface Studio {
  name: string;
  tab?: 'build' | 'surface' | 'animate' | 'scene';
  current: Model;
  past: Model[];
  future: Model[];
  view: View;
}

export const defaultView = (): View => ({ wire: false, joints: true, time: 0, play: false });
export function initial(source: Source = { type: 'vase' }): Model {
  return {
    source, tint: source.type === 'vase' ? '#46bfba' : '#ffffff', shine: null,
    width: 100, height: 100, depth: 28, neck: 55, bones: 0,
    motion: 'still', degrees: 25, seconds: 4,
  };
}
export function fresh(): Studio {
  return { name: 'Coastal kiln', current: initial(), past: [], future: [], view: defaultView() };
}
export function revise(doc: Studio, change: Partial<Model>, group = false): Studio {
  const current = { ...doc.current, ...change };
  const replaced = !!change.source;
  const view = replaced ? defaultView() : { ...doc.view };
  if (current.motion !== doc.current.motion) {
    view.time = 0;
    view.play = current.motion !== 'still';
  }
  view.time = Math.min(current.seconds, view.time);
  if (view.sceneTime !== undefined) view.sceneTime = Math.min(current.seconds, view.sceneTime);
  return {
    ...doc, current, view, future: [],
    past: group && doc.past.length ? doc.past : [...doc.past.slice(-19), doc.current],
  };
}
export function move(doc: Studio, direction: 'past' | 'future'): Studio {
  const current = doc[direction].at(-1);
  if (!current) return doc;
  const opposite = direction === 'past' ? 'future' : 'past';
  return {
    ...doc, current, [direction]: doc[direction].slice(0, -1), [opposite]: [...doc[opposite], doc.current],
    view: current.source !== doc.current.source ? defaultView() : {
      ...doc.view, time: Math.min(current.seconds, doc.view.time), play: false, sceneTime: undefined, scenePlaying: false,
    },
  };
}

// Blobs, the view and the complete, bounded undo stack share one atomic IndexedDB record.
const slot = 'studio-3d-desk-v1';
const prefix = slot + '/';
export const store = (doc: Studio) => set(slot, doc);
export const reopen = async () => (await get<Studio>(slot)) ?? fresh();
export const saveNamed = (doc: Studio) => setMany([[slot, doc], [prefix + doc.name.trim(), doc]]);
export const names = async () => (await keys()).flatMap(key =>
  typeof key === 'string' && key.startsWith(prefix) ? [key.slice(prefix.length)] : []).sort();
export const loadNamed = (name: string) => get<Studio>(prefix + name);
export const deleteNamed = (name: string) => del(prefix + name);
