import { del, get, set } from 'idb-keyval';
import { Button, toast } from '@openhiggsfield/ui';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { Draft } from '../../kit/draft.ts';
import { toMedia, type Media } from '../../kit/media.ts';
import { beginSteps, reviseSteps } from '../../kit/picture-draft.tsx';
import type { CameraPlan } from './camera.tsx';
import { askForSource, isOn } from '../../kit/studio.ts';
import { providerById } from '@openhiggsfield/providers';
import { finishesDraft } from '../../kit/video-create.ts';

export interface DraftSource { id: string; duration: string }
type Workspace = {
  camera: CameraPlan;
  mode?: 'frames' | 'references';
  job?: string;
  draftSource?: DraftSource;
  offset?: number;
  source?: Media;
  tail?: Media;
};
type Snapshot = Workspace & Pick<Draft, 'references' | 'slots' | 'settings' | 'prompt'> & { model?: string };
const slots = ['start', 'end', 'video', 'audio'] as const;
function files(value: Snapshot) {
  return [value.source, value.tail, ...slots.map(key => value.slots[key]), ...value.references];
}

export function sameDraft(a: Snapshot, b: Snapshot) {
  const one = files(a), two = files(b);
  if (one.length !== two.length || one.some((file, i) => file?.blob !== two[i]?.blob || file?.flat !== two[i]?.flat)) return false;
  return JSON.stringify(a) === JSON.stringify(b);
}

// A file may appear under two different names, or carry drawn instructions.
// Keep the actual blobs and annotations through undo, reload and media swaps.
export function copyDraft(value: Snapshot, open: boolean): Snapshot {
  function copy(file: Media): Media {
    return { ...file, url: open ? toMedia(file.blob, file.name).url : '' };
  }
  const result: Snapshot = { ...value, references: value.references.map(copy), slots: {} };
  for (const key of slots) if (value.slots[key]) result.slots[key] = copy(value.slots[key]);
  if (value.source) result.source = copy(value.source);
  if (value.tail) result.tail = copy(value.tail);
  return result;
}

export function useShotFileLifetime(draft: Draft) {
  const owned = useRef(new Set<string>());
  useEffect(() => {
    const current = new Set([...draft.references, ...Object.values(draft.slots)].map(file => file.url));
    for (const url of owned.current) if (!current.has(url)) URL.revokeObjectURL(url);
    owned.current = current;
  });
  useEffect(() => () => { for (const url of owned.current) URL.revokeObjectURL(url); }, []);
}

export function VideoSource({ draft }: { draft: Draft }) {
  const model = draft.model;
  const provider = model && providerById(model.provider);
  const local = !!provider?.local;
  const ready = provider && isOn(provider.id);
  return <>
    {local && <small className="dim">{model?.about}</small>}
    {!local && provider && model && <small className="dim">{provider.name} receives {finishesDraft(model) ? 'only the draft ID' : 'your inputs'} and may charge you. Review the request before sending.</small>}
    {!ready && <button type="button" className="chip" onClick={() => askForSource(local
      ? 'Connect your computer or choose a service with your own key.'
      : 'Add your own key for ' + (provider?.name ?? 'a video service') + ' in Sources.',provider?.id)}>
      {local ? 'Set up a video model' : 'Connect ' + (provider?.name ?? 'a service')}
    </button>}
    {provider?.id === 'comfyui' && <a className="small dim" href="#/gpu">Check local model files</a>}
  </>;
}

export function ShotDraft({ tab, draft, workspace, restore }: {
  tab: string; draft: Draft; workspace: Workspace; restore: (value: Workspace) => void;
}) {
  const key = 'openhiggsfield.shot.1.' + tab;
  const { model, prompt, settings, references, slots: media } = draft;
  const snapshot = copyDraft({ ...workspace, prompt, settings, references, slots: media,
    model: model && model.provider + '/' + model.id }, false);
  const [history, update] = useState(() => beginSteps(snapshot));
  const [exists, remember] = useState(false);
  const [busy, wait] = useState(false);
  const typed = useRef(0);
  useEffect(() => {
    let current = true;
    void get(key).then(data => { if (current) remember(!!data); }).catch(() => {
      if (current) toast('Could not read saved shots. Allow browser storage and reload.', {bad:true});
    });
    return () => { current = false; };
  }, [key]);
  // One gesture, including a frame swap or multiple slot changes, is one undo.
  useLayoutEffect(() => {
    const previous = history.current;
    if (sameDraft(previous, snapshot)) return;
    const writing = previous.prompt !== snapshot.prompt && sameDraft({ ...previous, prompt: snapshot.prompt }, snapshot);
    const now = Date.now();
    update(writing && now - typed.current < 450
      ? { ...history, current: snapshot, future: [] }
      : reviseSteps(history, snapshot));
    typed.current = writing ? now : 0;
  });
  function apply(next: typeof history) {
    const saved = next.current;
    const choice = draft.models.find(m => m.provider + '/' + m.id === saved.model);
    if (!choice && saved.model) {
      toast('Reconnect the saved model in Sources to reopen this shot.', { bad: true });
      return;
    }
    const restored = copyDraft(saved, true);
    typed.current = 0;
    update(next);
    if (choice) draft.choose(choice);
    draft.setPrompt(saved.prompt);
    draft.set(saved.settings);
    draft.setReferences(restored.references);
    for (const key of slots) draft.setSlot(key, restored.slots[key]);
    restore(restored);
  }
  async function store(action: 'save' | 'open' | 'remove') {
    wait(true);
    try {
      if (action === 'save') {
        await set(key, snapshot);
        remember(true);
        toast('Shot and files saved in this browser.');
      } else if (action === 'remove') {
        await del(key);
        remember(false);
        toast('Saved copy removed. The open shot is unchanged.');
      } else {
        const saved = await get<Snapshot>(key);
        if (!saved) throw Error();
        if (!sameDraft(saved, snapshot)) apply(reviseSteps(history, saved));
      }
    } catch {
      toast(action === 'save' ? 'Could not save this shot. Free some browser storage and retry.' :
        'Could not access the saved shot. Check this browser’s storage.', { bad: true });
    } finally { wait(false); }
  }
  return <div className="row wrap" aria-label="Shot history" role="group">
    <Button size="small" disabled={busy || !history.past.length} onClick={() => apply(reviseSteps(history, 'undo'))}>Undo</Button>
    <Button size="small" disabled={busy || !history.future.length} onClick={() => apply(reviseSteps(history, 'redo'))}>Redo</Button>
    <Button size="small" disabled={busy} onClick={() => void store('save')}>{exists ? 'Update draft' : 'Save draft'}</Button>
    {exists && <>
      <Button size="small" disabled={busy} onClick={() => void store('open')}>Reopen draft</Button>
      <Button size="small" disabled={busy} tone="plain" onClick={() => {
        if (confirm('Remove this saved shot from this browser? Your open shot and Library are unchanged.')) void store('remove');
      }}>Delete draft</Button>
    </>}
  </div>;
}
