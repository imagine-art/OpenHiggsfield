import { lengthOf, type Edit } from '@openhiggsfield/studio-core';

interface Position {
  time: number; zoom: number; moments: boolean; original: boolean;
  effect?: string; chosen?: string; scroll: number;
}

const key = (id: string) => 'openhiggsfield.editor.view.' + id;

export function readPosition(edit: Edit, query: URLSearchParams): Position {
  let view: Partial<Position> = {};
  try { view = JSON.parse(localStorage.getItem(key(edit.id)) ?? '{}') ?? {}; }
  catch { /* The film itself is stored independently in IndexedDB. */ }
  const target = edit.clips.find(c => c.id === query.get('clip'));
  const chosen = [...edit.clips, ...edit.sounds, ...edit.titles, ...edit.captions ?? [], ...edit.layers ?? []].find(c => c.id === view.chosen);
  const moments = !target && (query.get('tool') === 'moments' || view.moments === true);
  return {
    time: Number.isFinite(view.time) ? Math.min(lengthOf(edit), Math.max(0, view.time!)) : target?.start ?? 0,
    zoom: Number.isFinite(view.zoom) ? Math.min(180, Math.max(14, view.zoom!)) : 60,
    scroll: Number.isFinite(view.scroll) ? view.scroll! : 0,
    moments, original: !!edit.moments?.length && view.original === true,
    chosen: moments ? undefined : target?.id ?? chosen?.id,
    effect: edit.moments?.find(m => m.id === view.effect)?.id
  };
}
export function rememberPosition(id: string, view: Position) {
  localStorage.setItem(key(id), JSON.stringify(view));
}
