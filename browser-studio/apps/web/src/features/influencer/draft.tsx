import { Button, toast } from '@openhiggsfield/ui';
import { get, set, del } from 'idb-keyval';
import { useEffect, useState } from 'react';
import type { Draft } from '../../kit/draft.ts';
import { type Media, toMedia } from '../../kit/media.ts';
import type { Traits } from './traits.ts';

export type LocalFile = Pick<Media, 'name'|'blob'|'assetId'>;
export interface Design {
  traits: Traits;
  extra: string;
  photo?: LocalFile;
}
export interface SavedDesign extends Design {
  settings: Draft['settings'];
  model?: string;
  selected?: string;
  tab: 'examples'|'history';
}

export function localFile(media: Media | undefined) {
  if (!media) return;
  const { blob, name, assetId } = media;
  URL.revokeObjectURL(media.url);
  return { blob, name, assetId };
}
export function usePreview(file?: LocalFile) {
  const [current, show] = useState<Media>();
  useEffect(() => {
    const media = file && toMedia(file.blob, file.name, file.assetId);
    show(media);
    return () => { if (media) URL.revokeObjectURL(media.url); };
  }, [file]);
  return current?.blob === file?.blob ? current : undefined;
}

export function useSaved<T>(key: 'design'|'motion') {
  const id = 'openhiggsfield.persona.' + key;
  const [loaded, ready] = useState(false);
  const [busy, wait] = useState(false);
  const [saved, remember] = useState<T>();
  const [error, tell] = useState('');
  useEffect(() => {
    let live = true;
    void Promise.resolve().then(() => get<T>(id)).then(value => {
      if (live) remember(value);
    }, () => {
      if (live) tell('This browser could not read your draft. Check local storage access.');
    }).finally(() => { if (live) ready(true); });
    return () => { live = false; };
  }, [id]);
  async function save(value?: T) {
    wait(true);
    try {
      if (value === undefined) await del(id);
      else await set(id, value);
      remember(value);
      tell('');
      toast(value === undefined ? 'Saved draft removed.' : 'Draft saved in this browser.');
      return true;
    } catch {
      tell('Could not save the draft. Free up space and try again.');
      return false;
    } finally { wait(false); }
  }
  return { loaded, saved, busy, error, save };
}

export function DraftActions({ busy, exists, error, save, restore, remove }: {
  busy: boolean; exists: boolean; error: string;
  save: () => void; restore: () => void; remove: () => void;
}) {
  return <>
    <Button size="small" disabled={busy} onClick={save}>Save draft</Button>
    {exists && <>
      <Button size="small" disabled={busy} onClick={restore}>Reopen draft</Button>
      <Button size="small" disabled={busy} onClick={() => {
        if (confirm('Remove the saved draft from this browser? Your current edits stay open.')) remove();
      }}>Delete draft</Button>
    </>}
    {error && <p role="alert" className="bad-text">{error}</p>}
  </>;
}
