import { Button } from '@openhiggsfield/ui';
import { del, get, set } from 'idb-keyval';
import { useEffect, useRef, useState } from 'react';
import type { Media } from './media.ts';

/** IndexedDB keeps blobs, not reusable object URLs. Only save on request as
 * these sessions can include private recordings. Consent is never part of a draft. */
export function useSoundSession<T extends object>(key: string, first: T, media: readonly (keyof T)[], restore = true) {
  const [history, show] = useState<{ past:T[]; now:T; future:T[] }>({past:[],now:first,future:[]});
  const [message, tell] = useState('');
  const [saving, wait] = useState(false);
  const changed = useRef(false);
  const current = useRef(first);
  const urls = useRef(new Set<string>());
  const name = 'openhiggsfield.sound.' + key;
  useEffect(() => {
    let active = true;
    if (restore && typeof indexedDB !== 'undefined') void get<T>(name).then(saved => {
      if (!active || !saved || changed.current) return;
      for (const prop of media) {
        const file = saved[prop] as Media | undefined;
        if (file?.blob) file.url = URL.createObjectURL(file.blob);
      }
      current.current = saved;
      show({past:[],now:saved,future:[]});
      tell('Opened the saved draft.');
    }).catch(() => { if (active) tell('Could not open the draft. Check browser storage.'); });
    return () => { active=false; for (const url of urls.current) URL.revokeObjectURL(url); };
  }, [name, restore]);
  useEffect(() => {
    const kept = new Set<string>();
    for (const item of [...history.past, history.now, ...history.future]) {
      for (const prop of media) {
        const file = item[prop] as Media | undefined;
        if (file?.url) kept.add(file.url);
      }
    }
    for (const url of urls.current) if (!kept.has(url)) URL.revokeObjectURL(url);
    urls.current = kept;
  }, [history]);
  const { past, now, future } = history;
  function change(next: T, back: T[], forward: T[]) {
    current.current = next;
    changed.current = true;
    tell('Unsaved changes');
    show({past:back,now:next,future:forward});
  }
  function update(patch: Partial<T>) {
    change({...now,...patch}, [...past.slice(-29),now], []);
  }
  async function store(remove: boolean) {
    wait(true);
    const copy = {...now};
    for (const prop of media) if (copy[prop]) copy[prop] = {...copy[prop],url:''};
    try {
      if (remove) await del(name);
      else await set(name,copy);
      if (current.current === now) tell(remove ? 'Saved draft removed. The open copy is unchanged.' : 'Draft saved on this device.');
    } catch { tell('Could not update this draft. Check browser storage and try again.'); }
    finally { wait(false); }
  }
  const controls = <>
    <div className="row wrap">
      <Button disabled={!past.length || saving} onClick={() => change(past.at(-1)!,past.slice(0,-1),[now,...future])}>Undo</Button>
      <Button disabled={!future.length || saving} onClick={() => change(future[0]!,[...past,now],future.slice(1))}>Redo</Button>
      <Button disabled={saving} onClick={() => void store(false)}>Save draft</Button>
    </div>
    {message && <small className="dim" aria-live="polite">{message}</small>}
    <details><summary className="small">Draft privacy</summary>
      <p className="dim small">Saving keeps a copy of your media and settings in this browser. Return to this tool to reopen it.</p>
      <Button disabled={saving} onClick={() => void store(true)}>Delete saved draft</Button>
    </details>
  </>;
  return { now, update, controls };
}
