import { Doc, UndoManager } from 'yjs';
import { useState } from 'react';
import { Button } from '@openhiggsfield/ui';
import { Redo2, Undo2 } from 'lucide-react';

/** Keep media by stable asset ID. Only the editable metadata passes through Yjs. */
export function historyFor<T extends object>(first: T) {
  const entries = new Doc().getMap<T>('edit');
  entries.set('value', first);
  const changes = new UndoManager(entries, { captureTimeout: 450 });
  const current = () => entries.get('value')!;
  let previousField = '';
  return {
    current,
    change(value: T, field = '') {
      if (!field || previousField !== field) changes.stopCapturing();
      previousField = field;
      entries.set('value', value);
      return current();
    },
    undo() { changes.undo(); return current(); },
    redo() { changes.redo(); return current(); },
    canUndo: () => changes.canUndo(),
    canRedo: () => changes.canRedo(),
  };
}

export function useReferenceHistory<T extends object>(first: T, save?: (value: T) => void) {
  const [log] = useState(() => historyFor(first));
  const [value, show] = useState(first);
  function publish(next: T) { show(next); save?.(next); }
  function set(next: T | ((was:T) => T), field = '') {
    publish(log.change(typeof next === 'function' ? (next as (was:T) => T)(log.current()) : next, field));
  }
  const controls = <div role="group" aria-label="Edit history" className="row">
    <Button size="small" disabled={!log.canUndo()} onClick={() => publish(log.undo())}><Undo2 size={14}/>Undo</Button>
    <Button size="small" disabled={!log.canRedo()} onClick={() => publish(log.redo())}><Redo2 size={14}/>Redo</Button>
  </div>;
  return { value, set, controls };
}
