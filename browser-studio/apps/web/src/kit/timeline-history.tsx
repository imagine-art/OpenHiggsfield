import { Button } from '@openhiggsfield/ui';
import { useEffect, useRef, useState } from 'react';
import { usePictureHistory } from './picture-history.ts';
import { useUndoKeys } from './use-document-history.ts';

// Each command gets its own checkpoint. Successive changes within a field
// (typing a word or dragging a range) travel as a single edit.
export function useTimelineHistory<T>(initial: T, enabled: boolean, pause?: () => void) {
  const [history, actions] = usePictureHistory(initial, {useCheckpoints: true, limit: 32});
  const last = useRef<{field: Element; time: number} | undefined>(undefined);
  const separate = () => { last.current = undefined; };
  const update = (next: T) => {
    const field = document.activeElement;
    const time = Date.now();
    const typing = field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement;
    const repeat = typing && last.current?.field === field && time - last.current.time < 700;
    last.current = typing ? {field, time} : undefined;
    actions.set(next, !repeat);
  };
  const undo = () => { separate(); pause?.(); actions.undo(); };
  const redo = () => { separate(); pause?.(); actions.redo(); };
  useUndoKeys(undo, redo, enabled);
  return { ...actions, history, current: history.present, update, undo, redo, separate };
}

type SaveState = 'saving' | 'saved' | 'failed';
// Only report the newest write. An older completion cannot clear an error
// from the latest save or declare a draft saved while its media is still writing.
export function useDraftSave<T>(value: T, ready: boolean, save: (value:T) => Promise<void>) {
  const [state, show] = useState<SaveState>('saving');
  const last = useRef(0);
  function persist() {
    if (!ready) return;
    const request = ++last.current;
    show('saving');
    void save(value).then(() => {
      if (request === last.current) show('saved');
    }).catch(() => {
      if (request === last.current) show('failed');
    });
  }
  useEffect(persist, [value, ready, save]);
  useEffect(() => {
    if (!ready) return;
    function key(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's' && !e.defaultPrevented && !e.altKey) {
        e.preventDefault(); persist();
      }
    }
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });
  return {state, persist};
}

export function DraftActions({controls, save}: {
  controls: {undo: () => void; redo: () => void; canUndo: boolean; canRedo: boolean};
  save: {state: SaveState; persist: () => void};
}) {
  return <div className="row wrap">
    <Button size="small" disabled={!controls.canUndo} onClick={controls.undo}>Undo</Button>
    <Button size="small" disabled={!controls.canRedo} onClick={controls.redo}>Redo</Button>
    <Button size="small" disabled={save.state === 'saving'} onClick={save.persist}>Save draft</Button>
    {save.state === 'failed' ?
      <small role="alert">Draft unsaved. Free browser storage and save again before leaving.</small> :
      <small className="dim" role="status">{save.state === 'saved' ? 'Draft saved here' : 'Saving draft…'}</small>}
  </div>;
}
