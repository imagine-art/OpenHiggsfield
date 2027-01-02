import { sampleClip } from '../../kit/reel.ts';
import { toast } from '@openhiggsfield/ui';
import { useEffect, useRef, useState } from 'react';
import { CountStepper, GenerateButton, InputStatus, PromptBox, SettingChips } from '../../kit/composer.tsx';
import { useDraft } from '../../kit/draft.ts';
import { linkedSettings } from '../../kit/linked-input.ts';
import { fromCreation, input, save, toMedia, type Media } from '../../kit/media.ts';
import { MediaSlot } from '../../kit/media-pick.tsx';
import { ModelChip } from '../../kit/model-pick.tsx';
import { Results, useMade } from '../../kit/results.tsx';
import { go } from '../../kit/router.ts';
import { CameraControls, cameraFrom, cameraPrompt } from './camera.tsx';
import { acceptsStill, ending, joinClips } from './continuation.ts';
import { ShotDraft, useShotFileLifetime, VideoSource } from './draft.tsx';

type Still = Awaited<ReturnType<typeof ending>> & { ref: Media; source: Media; offset: number };

export function Extend({ query, initial, close }: { query: URLSearchParams; initial?: Media; close?: () => void }) {
  const [camera, move] = useState(() => cameraFrom(query));
  const draft = useDraft({ kind:'video', from:'video/extend', initial: linkedSettings(query),
    filter: acceptsStill, prompt: query.get('prompt') ?? '', model:query.get('model') ?? undefined });
  useShotFileLifetime(draft);
  const [source, setSource] = useState<Media>();
  const [tail, setTail] = useState<Media>();
  const [offset, setOffset] = useState(0);
  const [still, show] = useState<Still>();
  const [error, fail] = useState('');
  const [joining, busy] = useState(false);
  const [opening, load] = useState(false);
  const pending = useRef(0);
  const results = useMade((c) => c.kind === 'video' && c.from === 'video/extend');
  const file = query.get('video') ?? query.get('use');
  async function chooseTail(id: string) {
    load(true);
    try {
      const saved = await fromCreation(id);
      if (!saved || saved.kind !== 'video') throw Error();
      setTail(saved);
    } catch { fail('The continuation could not be opened. Pick another clip.'); }
    finally { load(false); }
  }
  async function example() {
    const revision = ++pending.current;
    load(true);
    try {
      const reply = await fetch(sampleClip('after-hours'));
      if (!reply.ok) throw Error();
      const blob = await reply.blob();
      if (revision !== pending.current) return;
      pick(toMedia(blob, 'Street at dusk.mp4'));
      draft.setPrompt('The car rounds the corner as the street lamps turn on.');
    } catch { fail('The example could not be opened. Choose a clip instead.'); }
    finally { load(false); }
  }
  function pick(next?: Media) {
    pending.current++;
    fail('');
    setSource(next);
    setOffset(0);
  }
  useEffect(() => {
    if (initial) {
      setSource(toMedia(initial.blob, initial.name, initial.assetId));
      return;
    }
    if (!file) return;
    const revision = ++pending.current;
    void fromCreation(file).then((clip) => {
      if (revision !== pending.current || clip?.kind !== 'video') {
        if (clip) URL.revokeObjectURL(clip.url);
        if (revision === pending.current) fail('Select a video from this browser’s Library.');
      } else setSource(clip);
    }).catch(() => { if (revision === pending.current) fail('Choose the clip again.'); });
    return () => { pending.current++; };
  }, [file, initial]);
  useEffect(() => () => { if (source) URL.revokeObjectURL(source.url); }, [source]);
  useEffect(() => () => { if (tail) URL.revokeObjectURL(tail.url); }, [tail]);
  useEffect(() => {
    show(undefined);
    if (!source) return;
    const task = new AbortController();
    let image: Media | undefined;
    void ending(source.blob, offset, task.signal).then((result) => {
      if (task.signal.aborted) return;
      image = toMedia(result.image, 'continuation.jpg');
      show({ ...result, ref:image, source, offset });
    }).catch((e) => { if (!task.signal.aborted) fail((e as Error).message); });
    return () => { task.abort(); if (image) URL.revokeObjectURL(image.url); };
  }, [source, offset]);

  const active = still && still.source === source && still.offset === offset ? still : undefined;
  const blocked = !active ? 'Choose a clip and wait for the reference frame.' : !draft.model ? 'Choose a model with picture input.' : draft.conflict;
  function send() {
    if (!active || blocked || !draft.model) return;
    const ref = input(active.ref)!;
    const words = cameraPrompt(('Continue the movement from the supplied picture, keeping the same setting and light. ' + draft.prompt.trim()).trim(), camera);
    void draft.send(words, draft.model.slots.start ? { start:ref } : { references:[ref] });
  }
  async function join() {
    if (!source || !active || !tail || joining) return;
    busy(true);
    try {
      const aspect = active.width === active.height ? '1:1' : active.width > active.height ? '16:9' : '9:16';
      const id = await joinClips(source,tail,offset,aspect);
      go('editor/' + id);
    } catch (e) { toast((e as Error).message, { bad:true }); }
    finally { busy(false); }
  }
  return <div className="split video-studio video-extend">
    <aside className="side">
      <div className="side-body">
        {close && <button type="button" className="chip" onClick={close}>Return to edit</button>}
        <h1 className="section-title">Extend a clip</h1>
        <p className="dim small">Use the last picture to create a continuation, then join both clips in the editor.</p>
        {!source && <button type="button" className="chip" disabled={opening} onClick={() => void example()}>Try a street scene</button>}
        <ShotDraft tab="extend" draft={draft} workspace={{ camera, source, tail, offset }} restore={saved => {
          pending.current++; fail(''); move(saved.camera); setSource(saved.source); setTail(saved.tail); setOffset(saved.offset ?? 0);
        }} />
        <MediaSlot accept="video" label="Original clip" value={source} onChange={pick}/>
        {source && <label className="field">Continue from
          <select className="input" value={offset} onChange={e => { fail(''); setOffset(Number(e.target.value)); }}>
            <option value="0">Last frame</option>
            <option value="0.25">¼ second before the end</option>
            <option value="0.5">½ second before the end</option>
          </select>
        </label>}
        {error && <p className="note small" role="alert">{error}</p>}
        {source && !active && !error && <p role="status">Reading the last picture…</p>}
        {active && <div className="stack">
          <img className="last-picture" src={active.ref.url} alt="Continuation frame"/>
          <div className="row between wrap">
            <small>{active.seconds.toFixed(3)} s · {active.width} × {active.height}</small>
            <button type="button" className="chip" onClick={() => save(active.image,'continuation.jpg')}>Save frame</button>
          </div>
        </div>}
        <ModelChip draft={draft} look="row"/><InputStatus draft={draft}/>
        <VideoSource draft={draft}/>
        <p className="dim small">The model gets a still picture from your clip. {draft.model?.slots.start ? 'This model accepts a starting frame.' : 'A reference guides appearance. The first frame can differ.'}</p>
        {(draft.model?.slots.audio || draft.slots.audio) && <MediaSlot accept="audio" label="Continuation sound" value={draft.slots.audio} onChange={audio => draft.setSlot('audio', audio)} />}
        <div className="prompt-box"><PromptBox draft={draft} onSend={send} rows={3} placeholder="What happens next?"/>
          <div className="row wrap"><CameraControls plan={camera} change={move}/></div>
        </div>
        <div className="row wrap"><SettingChips draft={draft}/><CountStepper draft={draft}/></div>
      </div>
      <div className="side-foot"><GenerateButton draft={draft} onClick={send} blocked={blocked}>Generate continuation</GenerateButton></div>
    </aside>
    <div className="main">
      <section className="stack panel continuation">
        <h2 className="section-title">Join the two clips</h2>
        <p>Choose a continuation from your Library or upload one you already have. The editor keeps both original files and starts the second clip at your chosen cut.</p>
        <MediaSlot accept="video" label="Continuation clip" value={tail} onChange={setTail}/>
        {results.filter(item => item.status === 'done' && item.assetId).slice(0, 4).map(item =>
          <button type="button" className="chip cut" key={item.id} disabled={opening || joining} onClick={() => void chooseTail(item.id)}>
            Use take from {new Date(item.createdAt).toLocaleTimeString()} · {item.duration} s
          </button>)}
        <button type="button" className="btn btn-lime" disabled={!active || !tail || joining}
          onClick={() => void join()}>{joining ? 'Opening…' : 'Join in Editing Room'}</button>
      </section>
      {results.length > 0 && <Results list={results}/>}
      <a className="btn btn-soft" href="#/ai/video">Back to video</a>
    </div>
  </div>;
}
