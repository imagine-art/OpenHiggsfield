import type { Depth } from '@openhiggsfield/on-device';
import { MOVES } from '@openhiggsfield/catalog';
import { createStore, get, set } from 'idb-keyval';
import type { Media } from '../../kit/media.ts';

export interface CameraDraft {
  photo?: Pick<Media,'blob'|'name'|'assetId'>;
  tab:'moves' | 'effects';
  move:string;
  effect:string;
  look:string;
  seconds:number;
  strength:number;
  blur:number;
  finish:string;
  aspect:string;
  position:number;
  depth?:Depth;
}

export const start: CameraDraft = {
  tab:'moves', move:'dolly-in', effect:'', look:'', strength:1, seconds:4,
  blur:0, finish:'clean', aspect:'photo', position:.5
};
export function withPhoto(draft: CameraDraft, file?: CameraDraft['photo']): CameraDraft {
  return { ...draft, photo:file && {blob:file.blob,name:file.name,assetId:file.assetId}, depth:undefined, position:.5 };
}
export function applyMove(draft: CameraDraft, move: string | null): CameraDraft {
  return move && MOVES.some(m => m.id === move) ? {...draft, move, tab:'moves'} : draft;
}
let storage: ReturnType<typeof createStore> | undefined;
const store = () => storage ??= createStore('openhiggsfield-camera', 'drafts');
export const readCamera = () => get<CameraDraft>('current',store());
export const saveCamera = (draft: CameraDraft) => set('current',draft,store());
