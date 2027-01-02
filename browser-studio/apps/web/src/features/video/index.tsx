import { Launch } from '../../kit/launch.tsx';
import type { ModelSpec } from '@openhiggsfield/contracts';
import { CameraControls, cameraFrom, cameraPrompt } from './camera.tsx';
import { Frames } from './frames.tsx';
import { Extend } from './extend.tsx';
import { ShotDraft, useShotFileLifetime, VideoSource, type DraftSource } from './draft.tsx';
import { DraftInput, FinalButton } from './final.tsx';
import { AddReferences, ReferenceStrip } from '../../kit/composer.tsx';
import { Segments } from '@openhiggsfield/ui';
import { Film } from 'lucide-react';
import { useState } from 'react';
import { featureById, type PageProps } from '../../features.ts';
import { ElementButton, GenerateButton, PromptBox, SettingChips, InputStatus, CountStepper } from '../../kit/composer.tsx';
import { useDraft } from '../../kit/draft.ts';
import { finishesDraft, makesVideo } from '../../kit/video-create.ts';
import { MediaSlot } from '../../kit/media-pick.tsx';
import { linkedSettings, useLinkedInput } from '../../kit/linked-input.ts';
import { ModelChip } from '../../kit/model-pick.tsx';
import { Results, useMade } from '../../kit/results.tsx';
import { go } from '../../kit/router.ts';
import { Art } from '../../kit/scene.tsx';
import { PortraitStudio } from './lip-sync.tsx';
import { SideBySide } from './side-by-side.tsx';
import { Steady } from './steady.tsx';
import { ClipTools, LipSync, VideoTools } from './tools.tsx';
import './video.css';

const EDITS: { id: string; name: string; about: string; prompt: string; asks?: string }[] = [
  { id: 'change', name: 'Edit video', about: 'Change anything with words', prompt: '{text}', asks: 'Make it snow, and give her a yellow coat' }, { id: 'extend', name: 'Extend', about: 'Keep the shot going', prompt: 'Continue this shot seamlessly from its last frame. {text}', asks: 'She opens the door and walks in' },
  { id: 'reframe', name: 'Reframe', about: 'A new shape for another screen', prompt: 'Reframe this clip to the chosen shape. Fill new areas naturally. Keep the subject in frame and unchanged. {text}' }, { id: 'background', name: 'Remove background', about: 'Plain green behind the subject', prompt: 'Replace the background of this clip with a flat pure green. Keep clean edges around the subject and all of its motion. {text}' },
  { id: 'depth', name: 'Depth map', about: 'Near is white, far is black', prompt: 'Turn this clip into its depth map: near things white, far things black, smooth greys between. Same motion and framing. {text}' },
];
const creates = (m: ModelSpec) => makesVideo(m) || finishesDraft(m);
const takesVideo = (m: ModelSpec) => Boolean(m.slots.video && m.promptKey);
const recreates = (m: ModelSpec) => Boolean(m.slots.video && (m.slots.references || m.slots.start));

export default function VideoPage({ path, query }: PageProps) {
  // Existing bookmarks point at the video editor. This model has no text
  // input and needs the dedicated enlargement form and comparison player.
  if (query.get('model') === 'comfyui/upscale-video') {
    const Upscale = featureById('upscale')!.page;
    const params = new URLSearchParams(query);
    params.set('kind','video');
    const clip = query.get('video');
    if (clip) params.set('use',clip);
    return <Upscale path={[]} query={params}/>;
  }
  if (path[0] === 'extend') return <Extend query={query}/>;
  if (path[0] === 'side-by-side') return <SideBySide key={query.toString()} query={query}/>;
  if (path[0] === 'steady') return <Steady key={query.toString()} query={query}/>;
  const frame = ['imagineart-frame-1.0', 'imagineart/imagineart-frame-1.0'].includes(query.get('model') ?? '');
  if (path[0] === 'lip-sync' || frame) return <PortraitStudio key={query.toString()} id={query.get('ref') ?? query.get('start')} frame={frame}/>;
  return <Composer key={path[0] + '?' + query.toString()} path={path} query={query}/>;
}
function Composer({ path, query }: PageProps) {
  const tab = path[0] === 'edit' || path[0] === 'recreate' ? path[0] : 'create'; const [job, setJob] = useState('change'); const [camera, setCamera] = useState(() => cameraFrom(query)); const [mode, setMode] = useState<'frames' | 'references'>('frames');
  const [source, setSource] = useState<DraftSource>();
  const draft = useDraft({ kind: 'video', from: 'video', keep: 'video/' + tab, initial: linkedSettings(query), mode: tab === 'create' ? mode : undefined, prompt: query.get('prompt') ?? '', ...(query.get('model') ? { model: query.get('model')! } : {}), filter: tab === 'create' ? creates : tab === 'edit' ? takesVideo : recreates });
  useLinkedInput(query, draft, tab === 'create' ? ['start', 'end', 'ref', 'video'] : ['ref', 'video']);
  useShotFileLifetime(draft);
  const made = useMade((c) => c.kind === 'video'); const m = draft.model; const edit = EDITS.find((e) => e.id === job)!;
  const final = m && finishesDraft(m) ? m : undefined;
  const missing = tab !== 'create' && !draft.slots.video ? 'Choose a clip first.' :
    tab === 'recreate' && !draft.references.length ? 'Choose a character first.' : '';
  const blocked = draft.conflict || missing;
  const send = () => { if (blocked) return; const p = draft.prompt.trim(); if (tab === 'edit') return void draft.send(edit.prompt.replace('{text}', p).trim()); if (tab === 'recreate') return void draft.send(`Replace the person in the video with the character in the reference picture. Keep the motion, timing, camera and place. ${p}`.trim()); return void draft.send(cameraPrompt(p, camera)); };
  const [advanced, setAdvanced] = useState(false);
  if (tab === 'edit' && job === 'extend') return <Extend query={query} initial={draft.slots.video} close={() => setJob('change')} />;
  if (!advanced && !final && !path.length && !query.size && !made.length && tab === 'create') return <Launch video draft={draft} expand={() => setAdvanced(true)} />;
  return <div className="split video-studio">
    <aside className="side"><div className="side-body">
      <Segments label="What to do" look="tabs" value={tab} options={[['create', 'Create video'], ['edit', 'Edit video'], ['recreate', 'Recreate']]} onChange={(t) => go(t === 'create' ? 'ai/video' : `video/${t}`)} />
      <div className="side-preview hover-play"><Art name={m?.name ?? 'video'} about={m?.maker ?? ''} move={camera.moves[0] || 'dolly-in'} /><span><small>{m?.maker}</small><strong>{m?.name ?? 'No model fits yet'}</strong></span></div>
      <ModelChip draft={draft} look="row" />
      <VideoSource draft={draft} />
      <ShotDraft draft={draft} tab={tab} workspace={{ camera, mode, job, draftSource:source }} restore={saved => {
        setCamera(saved.camera); setMode(saved.mode ?? 'frames'); setJob(saved.job ?? 'change');
        setSource(saved.draftSource);
      }} />
      {final ? <DraftInput draft={draft} made={made} source={source} change={setSource} /> : <>
      <InputStatus draft={draft} />
      {tab === 'create' && <Frames draft={draft} changeMode={setMode} />}
      {tab === 'create' && <div className="row wrap"><a className="chip" href="#/video/extend">Extend a clip</a>
        <a className="chip" href="#/video/lip-sync?model=imagineart%2Fimagineart-frame-1.0">Frame 1.0 · Talking portrait</a>
        <a className="chip" href="#/upscale?kind=video">Upscale video</a>
        <a className="chip" href="#/video/steady">Steady a clip</a>
        <a className="chip" href="#/video/side-by-side">Clips side by side</a>
        <button className="chip" type="button" onClick={() => draft.setPrompt('The camera glides past a moored sailboat as the first sun breaks through the fog.')}>Try a harbor shot</button>
      </div>}
      {tab === 'recreate' && <a className="chip" href="#/genjutsu">Transfer motion and animate</a>}
      {tab === 'edit' && (m?.slots.references || draft.references.length > 0) && <div className="ref-box">
        <ReferenceStrip draft={draft} />
        <div className="row wrap"><AddReferences draft={draft}/><span className="small dim">
          {draft.references.length} / {m?.slots.references?.max ?? 0} reference pictures
        </span></div>
      </div>}
      {tab === 'edit' && (m?.slots.start || draft.slots.start) &&
        <MediaSlot accept="image" label="Start frame" value={draft.slots.start} onChange={(x) => draft.setSlot('start', x)} />}
      {tab === 'edit' && (m?.slots.end || draft.slots.end) &&
        <MediaSlot accept="image" label="End frame" value={draft.slots.end} onChange={(x) => draft.setSlot('end', x)} />}
      {tab !== 'create' && (m?.slots.audio || draft.slots.audio) &&
        <MediaSlot accept="audio" label="Sound to follow" value={draft.slots.audio} onChange={(x) => draft.setSlot('audio', x)} />}
      {tab === 'edit' && <><div className="edit-list">{EDITS.map((e) => <button key={e.id} type="button" aria-pressed={e.id === job} onClick={() => setJob(e.id)}><Film size={15} /><span><strong>{e.name}</strong><small>{e.about}</small></span></button>)}<ClipTools clip={draft.slots.video}/></div><MediaSlot accept="video" label="Your clip" value={draft.slots.video} onChange={(x) => draft.setSlot('video', x)} /></>}
      {tab === 'recreate' && <div className="slots-2"><MediaSlot accept="video" label="Clip to copy" hint="The motion" value={draft.slots.video} onChange={(x) => draft.setSlot('video', x)} /><MediaSlot accept="image" label="Your character" hint="With permission" value={draft.references[0]} onChange={(x) => draft.setReferences(x ? [x] : [])} /></div>}
      <div className="prompt-box"><PromptBox draft={draft} rows={4} onSend={send} placeholder={tab === 'edit' ? (edit.asks ?? 'Anything else? (optional)') : tab === 'recreate' ? 'Anything else? (optional)' : 'What happens in the shot?'} /><div className="row wrap"><ElementButton draft={draft} />{tab === 'create' && <CameraControls plan={camera} change={setCamera} />}</div>
        {tab === 'create' && camera.moves.length > 0 && <details className="camera-directions small"><summary>Camera instructions</summary><p>{cameraPrompt('', camera)}</p><small>These directions go into the prompt. The path can vary between takes.</small></details>}
      </div>
      <div className="row wrap"><SettingChips draft={draft} /><CountStepper draft={draft} /></div>
      {tab === 'edit' && <VideoTools clip={draft.slots.video} />}{tab === 'recreate' && <LipSync portrait={draft.references[0]} />}
      </>}
    </div><div className="side-foot">{!final && missing && <small className="dim" role="status">{missing}</small>}{final
      ? <FinalButton draft={draft} model={final} source={source} />
      : <GenerateButton draft={draft} onClick={send} blocked={blocked} />}</div></aside>
    <div className="main"><a className="btn btn-soft video-assets" href="#/assets">View Library</a>{made.length ? <><h1 className="section-title">Your videos</h1><div style={{ height: 14 }} /><Results list={made} /></> : <div className="how">
      <span className="small dim">How it works</span>
      <h1 className="display page-title">Make your AI video in three steps</h1>
      <p className="dim">From references to a finished video</p>
      <div className="grid grid-3 keep-1">{[
        ['Choose a reference', 'Pick a photo from your library or bring a clip to edit.', 'start-end', '#/assets', 'Open library'],
        ['Direct the shot', 'Pair camera moves and choose how the scene unfolds.', 'after-hours', '#/motion', 'Try camera moves'],
        ['Review and export', 'Trim the best take, add a soundtrack and export the cut.', 'amber-dunes', '#/editing-room', 'Open Editing Room']
      ].map(([title, about, cover, href, action], i) =>
        <a key={cover} href={href} className="how-card"><img alt="" src={`./reel/${cover}.avif`} /><b>{i + 1}</b>
          <h3>{title}</h3><p>{about}</p><span>{action} ↗</span></a>)}
      </div>
    </div>}</div>
  </div>;
}
