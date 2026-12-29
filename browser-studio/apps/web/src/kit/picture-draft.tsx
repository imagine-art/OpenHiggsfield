import { del, get, set } from 'idb-keyval';
import { Button, toast } from '@openhiggsfield/ui';
import { useEffect, useState } from 'react';
import { toMedia, type Media } from './media.ts';

export interface Steps<T> { past: T[]; current: T; future: T[] }
export const beginSteps = <T,>(current: T): Steps<T> => ({ current, past: [], future: [] });
export function reviseSteps<T>(steps: Steps<T>, edit: 'undo' | 'redo' | Partial<T>): Steps<T> {
  const { past, current, future } = steps;
  if (edit === 'undo') return past.length ? { past: past.slice(0,-1), current: past.at(-1)!, future: [current, ...future] } : steps;
  if (edit === 'redo') return future.length ? { past: [...past,current], current: future[0]!, future: future.slice(1) } : steps;
  return { past: [...past.slice(-39), current], current: { ...current, ...edit }, future: [] };
}

export function usePictureSteps<T>(initial: T) {
  const [steps, replace] = useState(() => beginSteps(initial));
  return {
    steps, replace,
    change: (edit: Partial<T>) => replace(old => reviseSteps(old, edit)),
    controls: <>
      <Button size="small" disabled={!steps.past.length} onClick={() => replace(reviseSteps(steps, 'undo'))}>Undo</Button>
      <Button size="small" disabled={!steps.future.length} onClick={() => replace(reviseSteps(steps, 'redo'))}>Redo</Button>
    </>
  };
}

// Never store object URLs. IndexedDB clones the original file and settings
// together, even when the Library entry is removed later.
export function PictureDraft<T>({ name, file, state, restore }: {
  name: 'upscale' | 'reframe' | 'retouch'; file?: Media; state?: T; restore: (file: Media, state: T) => void;
}) {
  const key = 'openhiggsfield.picture.' + name + '.1';
  const [exists, remember] = useState(false);
  const [busy, wait] = useState(false);
  useEffect(() => {
    let active = true;
    void get(key).then(result => { if (active) remember(!!result); }).catch(() => {
      if (active) toast('Could not read saved drafts. Allow browser storage and reload.', {bad:true});
    });
    return () => { active = false; };
  }, [key]);
  async function act(what: 'save' | 'open' | 'remove') {
    wait(true);
    try {
      if (what === 'save' && file) {
        const { blob, name, assetId } = file;
        await set(key, { blob, name, assetId, state });
        remember(true);
        toast('Draft saved in this browser.');
      } else if (what === 'remove') {
        await del(key); remember(false);
      } else {
        const saved = await get<{ blob: Blob; name: string; assetId?: string; state: T }>(key);
        if (!saved) throw Error('This draft was removed.');
        restore(toMedia(saved.blob, saved.name, saved.assetId), saved.state);
      }
    } catch {
      toast(what === 'save' ? 'The draft could not be saved. Free some browser storage and retry.' : 'The saved draft is unavailable. Choose a file to continue.', {bad:true});
    } finally { wait(false); }
  }
  return <>
    {file && state && <Button size="small" disabled={busy} onClick={() => void act('save')}>{exists ? 'Update draft' : 'Save draft'}</Button>}
    {exists && <>
      <Button size="small" disabled={busy} onClick={() => void act('open')}>Reopen draft</Button>
      <Button size="small" tone="plain" disabled={busy} onClick={() => { if (confirm('Delete the saved draft from this browser?')) void act('remove'); }}>Delete draft</Button>
    </>}
  </>;
}
