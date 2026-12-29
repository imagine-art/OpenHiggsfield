import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { Doc, UndoManager } from 'yjs';

export function useUndoKeys(undo: () => void, redo: () => void, enabled = true) {
  useEffect(() => {
    if (!enabled) return;
    const key = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing || event.altKey || !(event.metaKey || event.ctrlKey)) return;
      if (document.querySelector('dialog[open], [aria-modal="true"]')) return;
      if (event.target instanceof HTMLElement && (event.target.isContentEditable ||
        event.target.closest('textarea, input:not([type="range"]):not([type="checkbox"])'))) return;
      const name = event.key.toLowerCase();
      if (name !== 'z' && name !== 'y') return;
      event.preventDefault();
      if (event.shiftKey || name === 'y') redo();
      else undo();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [enabled, undo, redo]);
}

export function useHistoryButtons(manager: UndoManager, apply: () => void, enabled = true) {
  const subscribe = useCallback((notify: () => void) => {
    manager.on('stack-item-added', notify);
    manager.on('stack-item-popped', notify);
    manager.on('stack-cleared', notify);
    return () => {
      manager.off('stack-item-added', notify);
      manager.off('stack-item-popped', notify);
      manager.off('stack-cleared', notify);
    };
  }, [manager]);
  const flags = useSyncExternalStore(subscribe, () => Number(manager.canUndo()) + 2 * Number(manager.canRedo()), () => 0);
  const undo = () => { if (manager.undo()) apply(); };
  const redo = () => { if (manager.redo()) apply(); };
  useUndoKeys(undo, redo, enabled);
  return { undo, redo, canUndo: !!(flags & 1), canRedo: !!(flags & 2) };
}

/**
 * Yjs manages immutable local revisions. No provider sees these documents, so
 * snapshots may contain local Blob references. Call record(next) alongside
 * the normal save. Only undo/redo call apply. Reset after loading another file.
 */
export function useDocumentHistory<T>(initial: T, apply: (value: T) => void, enabled = true) {
  const [history] = useState(() => {
    const doc = new Doc();
    const snapshots = doc.getMap<{ value: T }>('revisions');
    snapshots.set('current', { value: initial });
    const manager = new UndoManager(snapshots);
    let previous: unknown;
    return {
      manager,
      value: () => snapshots.get('current')!.value,
      record(value: T, group?: unknown) {
        if (Object.is(value, snapshots.get('current')!.value)) return;
        if (group === undefined || group !== previous) manager.stopCapturing();
        snapshots.set('current', { value });
        previous = group;
      },
      reset(value: T) {
        snapshots.set('current', { value });
        manager.clear();
        manager.stopCapturing();
        previous = undefined;
      },
    };
  });
  const buttons = useHistoryButtons(history.manager, () => apply(history.value()), enabled);
  return { ...buttons, record: history.record, reset: history.reset };
}
