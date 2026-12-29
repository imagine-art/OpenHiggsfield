import type { Project } from '@openhiggsfield/contracts';
import { toast } from '@openhiggsfield/ui';
import { del, get, set } from 'idb-keyval';
import { useEffect, useRef, useState } from 'react';
import type { PictureHistory } from '../../kit/picture-history.ts';
import { useTimelineHistory } from '../../kit/timeline-history.tsx';
import { useUndoKeys } from '../../kit/use-document-history.ts';

const key = (id: string) => 'openhiggsfield.cinema.history.' + id;
export async function forgetFilmHistory(id: string) {
  await del(key(id));
  for (const name of ['inspector','selected','position','make']) {
    localStorage.removeItem('openhiggsfield.cinema.' + name + '.' + id);
  }
}

// A project can also change through the library or a restored cloud version.
// Never apply revisions from a different cut. A new timestamp or playhead
// alone is harmless, for example after a manual save or a trip through Trash.
function content({updatedAt: _date, extras: {cinemaView: _view, ...extras}, ...project}: Project) {
  return JSON.stringify({ ...project, extras });
}

/** Local revisions stay out of exported and shared project files. */
export function useFilmHistory(project: Project, apply: (next: Project) => void, enabled: boolean) {
  const changes = useTimelineHistory(project, false);
  const { history } = changes;
  const edited = useRef(false);
  const revision = useRef(0);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let here = true;
    void get<PictureHistory<Project>>(key(project.id)).then(saved => {
      if (!here || !saved || edited.current || content(saved.present) !== content(project)) return;
      changes.reset(project, { ...saved, present: project });
    }).catch(() => {
      if (here) toast('Could not open the earlier edits. Your film is still available.', { bad: true });
    });
    return () => { here = false; };
  }, [project.id]);
  const save = async () => {
    if (!edited.current) return;
    const serial = ++revision.current;
    try {
      await set(key(project.id), history);
      if (revision.current === serial) setFailed(false);
    } catch {
      if (revision.current === serial) setFailed(true);
    }
  };
  useEffect(() => { void save(); }, [history]);
  const step = (forward: boolean) => {
    const next = forward ? history.future[0] : history.past.at(-1);
    if (!next) return;
    edited.current = true;
    if (forward) changes.redo(); else changes.undo();
    apply(next);
  };
  const undo = () => step(false);
  const redo = () => step(true);
  useUndoKeys(undo, redo, enabled);
  const record = (next: Project) => {
    edited.current = true;
    changes.update(next);
  };
  return {record, undo, redo, canUndo: changes.canUndo, canRedo: changes.canRedo,
    separate: changes.separate, failed, retry: save};
}
