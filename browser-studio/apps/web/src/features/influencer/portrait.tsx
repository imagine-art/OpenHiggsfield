import { HistoryActions, SheetButton } from '../../kit/looks/sheet.tsx';
import { useDocumentHistory } from '../../kit/use-document-history.ts';
import { DraftActions, localFile, usePreview, useSaved, type LocalFile } from './draft.tsx';
import { asset, elements, newId } from '@openhiggsfield/studio-core';
import { Button, Field, toast } from '@openhiggsfield/ui';
import { useEffect, useState } from 'react';
import { MediaSlot } from '../../kit/media-pick.tsx';
import { fromCreation, type Media } from '../../kit/media.ts';
import { nameTaken } from '../../kit/mentions.ts';
import { libraryReference } from '../../kit/reference-media.ts';
import { go, to } from '../../kit/router.ts';

const destinations = [
  ['camera', 'Camera move', 'Animate the framing on this device.'],
  ['transfer', 'Transfer motion', 'Pick a video to guide your subject.'],
  ['recreate', 'Follow a video', 'Add a motion clip and open Recreate.'],
  ['speak', 'Lip sync', 'Add a recording to animate the mouth.'],
  ['video', 'Image to video', 'Use the portrait as the first frame.'],
  ['outfit', 'Try an outfit', 'Choose the clothes in the next step.'],
  ['product', 'Show a product', 'Pair the subject with a product photo.'],
] as const;
type Next = typeof destinations[number][0];
export function destination(mode: Next, id: string, move: string, video?: string) {
  if (mode === 'product' || mode === 'outfit')
    return to(mode === 'product' ? 'apps/commercial-faces' : 'apps/outfit-swap', { portrait: id });
  if (mode === 'speak') return to('video/lip-sync', { ref: id });
  if (mode === 'camera') return to('motion', { use: id, move });
  if (mode === 'transfer') return to('motion/transfer', { ref: id, video });
  if (mode === 'recreate') return to('video/recreate', { ref: id, video, model: 'comfyui/swap' });
  return to('video/create', { start: id, move, prompt: 'A subtle shift in expression and a natural turn toward the camera. Preserve facial features, clothing and light.' });
}

export async function saveCharacter(name: string, image: string, about: string) {
  await elements.load();
  if (!name.trim() || nameTaken(name, elements.items.get())) throw Error('Choose a unique name for this character.');
  await elements.save({ id: newId('el'), kind: 'character', name: name.trim(), about, wardrobe: '', imageIds: [image], createdAt: Date.now() });
  toast('Saved as an element.', { href: '#/character', link: 'See elements' });
}

async function storeMedia(media: Media) {
  const stale = media.assetId && !await asset(media.assetId);
  return libraryReference(stale ? { ...media, assetId:undefined } : media, 'portrait');
}

interface MotionDraft {
  photo?: LocalFile;
  clip?: LocalFile;
  mode: Next;
  move: string;
  name: string;
}

export function Portrait({ reference }: { reference?: string | null }) {
  const store = useSaved<MotionDraft>('motion');
  const [initial, set] = useState<MotionDraft>();
  const blank: MotionDraft = { mode:'camera', move:'dolly-in', name:'' };
  useEffect(() => {
    if (!reference) return;
    let live = true;
    void fromCreation(reference).then(media => {
      const photo = localFile(media);
      if (!live) return;
      if (!photo || media?.kind !== 'image') {
        toast('The portrait is missing. Choose another picture.', { bad:true });
        set(blank);
      } else set({ ...blank, photo });
    }, () => {
      if (live) { toast('Could not read the portrait. Choose it again.', { bad:true }); set(blank); }
    });
    return () => { live = false; };
  }, [reference]);
  if (!store.loaded || (reference && !initial)) return <p role="status" className="page">Opening your portrait…</p>;
  return <MotionEditor store={store} initial={initial ?? store.saved ?? blank}/>;
}

function MotionEditor({ store, initial }: { store: ReturnType<typeof useSaved<MotionDraft>>; initial: MotionDraft }) {
  const [draft, set] = useState(initial);
  const [ok, consent] = useState(false);
  const [busy, wait] = useState(false);
  const { mode, move, name } = draft;
  const needsClip = mode === 'recreate' || mode === 'transfer';
  const photo = usePreview(draft.photo);
  const clip = usePreview(draft.clip);
  const history = useDocumentHistory(initial, next => {
    if (next.photo !== draft.photo || next.clip !== draft.clip) consent(false);
    set(next);
  }, !busy);
  function change(patch: Partial<MotionDraft>, field?: string) {
    const next = { ...draft, ...patch };
    if (next.photo !== draft.photo || next.clip !== draft.clip) consent(false);
    history.record(next, field);
    set(next);
  }
  async function proceed(save = false) {
    if (!ok || !photo || busy || (!save && needsClip && !clip)) return;
    wait(true);
    try {
      const person = await storeMedia(photo);
      if (save) {
        await saveCharacter(name, person.assetId!, 'Portrait reference');
        set({ ...draft, name:'', photo:{ ...draft.photo!, assetId:person.assetId } });
      } else {
        const video = needsClip && clip ? await storeMedia(clip) : undefined;
        window.location.hash = destination(mode, person.id, move, video?.id);
      }
    } catch (e) { toast((e as Error).message, { bad:true }); }
    finally { wait(false); }
  }
  const label = destinations.find(item => item[0] === mode)![1];
  return <div className="page page-narrow">
    <div className="row between wrap"><h1 className="display page-title">Use a portrait</h1><Button onClick={() => go('influencer/studio')}>Design a character</Button></div>
    <p className="dim">Animate a portrait, try an outfit or pose with a product. Camera moves run on this device.</p>
    <fieldset className="portrait-work" disabled={busy}>
      <div className="panel stack">
        <MediaSlot accept="image" label="Choose portrait" hint="Upload or select from Library" value={photo} onChange={item => change({ photo:localFile(item) })}/>
        <label className="small"><input type="checkbox" checked={ok} onChange={e => consent(e.target.checked)}/> I have permission to use this portrait and any motion reference.</label>
        <Field label="Save a reusable character"><input className="input" placeholder="Character name" value={name} onChange={e => change({ name:e.target.value }, 'name')}/></Field>
        <Button disabled={busy || !photo || !ok || !name.trim()} onClick={() => void proceed(true)}>Save as element</Button>
        <div className="row wrap">
          <HistoryActions busy={busy} history={history}/>
          <DraftActions busy={store.busy} exists={!!store.saved} error={store.error} save={async () => {
            if (await store.save(draft)) window.history.replaceState(null,'','#/influencer/studio?mode=photo');
          }} restore={() => {
            if (!store.saved) return;
            set(store.saved);
            history.reset(store.saved);
            consent(false);
            window.history.replaceState(null,'','#/influencer/studio?mode=photo');
          }} remove={() => void store.save()}/>
          <SheetButton sheet={{ name:name || 'Portrait motion', details:label + (mode === 'camera' || mode === 'video' ? ' · ' + move : ''),
            settings:{mode,move,name}, imageIds:draft.photo ? ['upload'] : [] }} photo={draft.photo?.blob} clip={draft.clip?.blob}/>
        </div>
        {draft.clip && !needsClip && <p className="small dim">The motion reference stays in this draft and its export. Choose Follow a video to remove it.</p>}
      </div>
      <div className="stack panel">
        {destinations.map(([id, title, about]) => <button key={id} type="button" className="persona-action" aria-pressed={mode === id} onClick={() => {
          if (mode !== id) change({ mode:id });
        }}>
          <strong>{title}</strong><span>{about}</span>
        </button>)}
        {needsClip && <MediaSlot accept="video" label="Motion reference" value={clip} onChange={item => change({clip:localFile(item)})}/>}
        {(mode === 'camera' || mode === 'video') && <Field label="Camera move"><select className="input" value={move} onChange={e => change({move:e.target.value})}>
          <option value="dolly-in">Dolly in</option><option value="dolly-out">Dolly out</option><option value="arc-left">Arc left</option><option value="tracking">Tracking</option>
        </select></Field>}
        {mode !== 'camera' && <p className="small dim">This step needs a compatible model. <a href="#/sources"><u>Set up a model</u></a></p>}
        <p className="small dim">Continuing saves new uploads in this browser’s Library. Review settings before starting a render.</p>
        <Button tone="lime" disabled={busy || !photo || !ok || (needsClip && !clip)} onClick={() => void proceed()}>Continue</Button>
      </div>
    </fieldset>
  </div>;
}
