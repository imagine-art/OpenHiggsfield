import { Button, Dialog, Field, IconButton, Range, Segments, Spinner, toast } from '@openhiggsfield/ui';
import { Download, FolderOpen, Maximize, Pause, Play, Redo2, Save, Undo2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { PageProps } from '../../features.ts';
import { MediaButton } from '../../kit/media-pick.tsx';
import { save } from '../../kit/media.ts';
import { Create } from './create.tsx';
import { compose, dispose, exportGLB, inspect, loadInput, releaseInput, type Input } from './mesh.ts';
import { defaultView, deleteNamed, fresh, initial, loadNamed, move, names, reopen, revise, saveNamed, store, type Model, type Source, type Studio, type View } from './project.ts';
import { ScenePanel, SceneStage, type SceneEditor } from './scene.tsx';
import { exportScene, startScene } from './shot.ts';
import { Viewport } from './viewport.tsx';
import './studio.css';

type Loaded = { source: Source; texture: Model['texture']; input?: Input; error?: string };
type Result = Awaited<ReturnType<typeof exportGLB>>;
const filename = (name: string) => (name.trim().replace(/[^\p{L}\p{N}_-]+/gu, '-').slice(0, 70) || 'object') + '.glb';
function measurements(stats: ReturnType<typeof inspect>) {
  return [stats.faces.toLocaleString() + ' triangles', stats.bones + ' joints', stats.maps + (stats.maps === 1 ? ' texture' : ' textures')].join(' · ');
}

function FileViewer({ result, name, close }: { result: Result; name: string; close: () => void }) {
  const { clips } = result.preview;
  const [view, setView] = useState({ ...defaultView(), play: !!clips.length, joints: false });
  useEffect(() => () => dispose(result.preview.root, true), [result]);
  return <Dialog open width={720} title="Check your exported file" onClose={close}>
    <div className="stack">
      <div className="mesh-file">
        <Viewport preview={result.preview} view={view} title="Exported file viewer" update={next => setView(v => ({ ...v, ...next }))} />
      </div>
      <p>Reopened the binary file. Size, surfaces, joints and motion match the workspace.</p>
      <p className="dim small">{measurements(result.stats)} · {(result.data.byteLength / 1_000_000).toFixed(2)} MB</p>
      <div className="row wrap between">
        <span className="dim small">{clips[0] ? 'Playing ' + clips[0].name + ' · ' + clips[0].duration + ' s' : 'Still object'}</span>
        <Button tone="lime" onClick={() => save(new Blob([result.data], { type: 'model/gltf-binary' }), filename(name))}>
          <Download size={15} />Download GLB
        </Button>
      </div>
      <p className="dim small">To check it in Blender, use File → Import → glTF 2.0 and select this download.</p>
    </div>
  </Dialog>;
}

function Desk({ first, use }: { first: Studio; use: string | null }) {
  const [doc, setDoc] = useState(first);
  const [saved, setSaved] = useState<string[]>();
  const tab = doc.tab ?? 'surface';
  const editor = useRef<SceneEditor | undefined>(undefined);
  const clock = useRef(first.view.sceneTime);
  function setTab(tab: NonNullable<Studio['tab']>) {
    const camera = editor.current?.pending();
    setDoc(d => {
      if (d.tab !== 'scene') return { ...d, tab };
      const saved = camera ? revise(d, { scene: { ...(d.current.scene ?? layout), camera } }) : d;
      return { ...saved, tab, view: { ...saved.view, scenePlaying: false, sceneTime: camera ? undefined : clock.current } };
    });
  }
  useEffect(() => { if (use) setTab('build'); }, [use]);
  const [prepared, setPrepared] = useState<Loaded>();
  const [locked, setLocked] = useState(false);
  const [packing, setPacking] = useState(false);
  const [result, setResult] = useState<Result>();
  const [storageError, setStorageError] = useState('');
  const [mark, setMark] = useState(first.view.time);
  const file = useRef<HTMLInputElement>(null);
  const group = useRef('');
  const timestamp = useRef(0);
  const latest = useRef(doc);
  latest.current = doc;
  const playhead = useRef(first.view.time);
  const model = doc.current;
  const { source, texture } = model;
  const { view } = doc;
  const busy = locked || packing;
  const loaded = prepared?.source === source && prepared.texture === texture ? prepared : undefined;

  useEffect(() => {
    let active = true;
    let current: Input | undefined;
    void loadInput(source, texture).then(input => {
      if (!active) { releaseInput(input); return; }
      current = input;
      setPrepared({ source, texture, input });
    }).catch(() => {
      if (active) setPrepared({ source, texture, error: 'This file could not open. Choose a static GLB with embedded textures or a smaller image. Undo returns to the previous shape.' });
    });
    return () => { active = false; if (current) releaseInput(current); };
  }, [source, texture]);

  const drawn = useMemo(() => {
    if (!loaded?.input) return;
    try {
      const preview = compose(model, loaded.input);
      return { preview, stats: inspect(preview.root) };
    } catch { return; }
  }, [loaded, model.width, model.height, model.neck, model.depth, model.tint, model.shine,
    model.bones, model.motion, model.degrees, model.seconds]);
  const size = drawn?.stats.size.length() ?? 1;
  const layout = useMemo(() => model.scene ?? startScene(view, size), [model.scene, size, view.position, view.target]);
  const latestLayout = useRef(layout);
  latestLayout.current = layout;
  useEffect(() => () => { if (drawn) dispose(drawn.preview.root); }, [drawn]);
  useEffect(() => {
    playhead.current = view.time;
    setMark(view.time);
  }, [view.time, drawn]);
  function snapshot() {
    const current = latest.current;
    const scene = current.tab === 'scene';
    const camera = scene && editor.current?.pending();
    const updated = camera ? { ...current.current, scene: { ...latestLayout.current, camera } } : current.current;
    const view = { ...current.view, time: playhead.current };
    if (scene) view.sceneTime = camera ? undefined : clock.current;
    return { ...current, current: updated, view };
  }
  const persist = async (notify: boolean) => {
    try {
      if (notify && !latest.current.name.trim()) {
        toast('Name this workspace before saving a copy.', { bad: true });
        return;
      }
      if (notify) await saveNamed(snapshot());
      else await store(snapshot());
      setStorageError('');
      if (notify) toast('Saved in this browser. Find this copy under Open.');
    } catch {
      setStorageError('Your browser could not save this workspace. Download the object and free up storage.');
    }
  };
  async function openNamed(name: string) {
    try {
      const workspace = await loadNamed(name);
      if (!workspace) throw Error();
      group.current = '';
      setDoc(workspace);
      setSaved(undefined);
    } catch { toast('This workspace could not be opened. Check your browser storage.', { bad: true }); }
  }
  useEffect(() => {
    const timer = setTimeout(() => void persist(false), 350);
    return () => clearTimeout(timer);
  }, [doc]);
  useEffect(() => {
    const flush = () => { void store(snapshot()).catch(() => toast('Your last 3D changes could not be saved. Check your browser storage and save again.', { bad: true })); };
    window.addEventListener('pagehide', flush);
    return () => { window.removeEventListener('pagehide', flush); flush(); };
  }, []);
  function edit(change: Partial<Model>, slider = '') {
    const now = Date.now();
    const grouped = !!slider && group.current === slider && now - timestamp.current < 420;
    group.current = slider;
    timestamp.current = now;
    setDoc(d => revise(d, change, grouped));
  }
  function replace(next: Source) {
    edit({ ...initial(next), texture: undefined });
    setTab('surface');
  }
  function changeView(change: Partial<View>) {
    setDoc(d => ({ ...d, view: { ...d.view, ...change } }));
  }
  function history(direction: 'past' | 'future') {
    group.current = '';
    setDoc(d => move(d, direction));
  }
  useEffect(() => {
    const keys = (event: KeyboardEvent) => {
      if (busy || result || !(event.ctrlKey || event.metaKey) || event.altKey || document.querySelector('dialog[open]')) return;
      const key = event.key.toLowerCase();
      if (key === 's') { event.preventDefault(); void persist(true); return; }
      if ((event.target as HTMLElement).closest?.('input,textarea,select,[contenteditable=true]')) return;
      if (key !== 'z' && key !== 'y') return;
      event.preventDefault();
      history(event.shiftKey || key === 'y' ? 'future' : 'past');
    };
    window.addEventListener('keydown', keys);
    return () => window.removeEventListener('keydown', keys);
  }, [busy, result]);

  async function pack() {
    if (!loaded?.input || busy) return;
    setPacking(true);
    try {
      if (tab === 'scene') {
        const scene = snapshot().current.scene ?? layout;
        const blob = await exportScene(model, loaded.input, scene, editor.current?.aspect() || 16 / 9);
        save(blob, filename(doc.name + '-scene'));
      } else setResult(await exportGLB(model, loaded.input));
    }
    catch { toast('Could not export this file. Try fewer objects or smaller textures and export again.', { bad: true }); }
    finally { setPacking(false); }
  }
  const title = source.type === 'vase' ? 'Example · Glazed vase' : source.type === 'object' ? source.mesh.name : source.photo.name;
  const bending = model.motion === 'bend' || model.motion === 'twist';
  const error = loaded?.error || (loaded && !drawn && 'The object has no visible surface. Try a different file or undo.');
  const changeMotion = (motion: Model['motion']) => edit({
    motion, bones: motion === 'bend' || motion === 'twist' ? model.bones || 5 : model.bones,
  });
  const scene = { model, view, layout, size, editor, clock, edit, update: changeView };

  return <div className="mesh-desk">
    <header className="mesh-tools">
      <div className="mesh-title"><h1>3D Studio</h1><p className="dim">Make a 3D object from a picture or arrange a scene and move the camera.</p></div>
      <input className="input mesh-name" aria-label="Workspace name" value={doc.name} maxLength={70}
        onChange={e => setDoc({ ...doc, name: e.target.value })} />
      <div className="row">
        <IconButton label="Undo" disabled={!doc.past.length || busy} onClick={() => history('past')}><Undo2 size={16} /></IconButton>
        <IconButton label="Redo" disabled={!doc.future.length || busy} onClick={() => history('future')}><Redo2 size={16} /></IconButton>
        <Button disabled={busy} onClick={() => void names().then(setSaved).catch(() => toast('Check your browser storage.', { bad: true }))}>Open</Button>
        <Button onClick={() => void persist(true)}><Save size={15} />Save</Button>
        <Button tone="lime" onClick={() => void pack()} busy={packing} disabled={!drawn || locked}>{tab === 'scene' ? 'Export scene' : 'Export 3D'}</Button>
      </div>
    </header>
    {storageError && <p role="alert" className="mesh-error">{storageError}</p>}
    <div className="mesh-work">
      <div className="mesh-main">
        {tab === 'scene' && drawn && loaded?.input ? <SceneStage {...scene} input={loaded.input} /> : <>
        <div className="mesh-stage">
          {drawn ? <Viewport preview={drawn.preview} view={view} update={changeView}
            onTime={value => { playhead.current = value; setMark(value); }} /> :
            error ? <p className="mesh-view-error" role="alert">{error}</p> : <div className="mesh-view-error"><Spinner /> Opening object</div>}
          <div className="mesh-hud"><strong>{title}</strong>{drawn && <small>{measurements(drawn.stats)}</small>}</div>
          <small className="mesh-hint">Drag to turn · Pinch or scroll to zoom</small>
        </div>
        <div className="mesh-controls">
          <IconButton label="Fit object" onClick={() => changeView({ position: undefined, target: undefined })}><Maximize size={16} /></IconButton>
          <label className="row"><input type="checkbox" checked={view.wire} onChange={e => changeView({ wire: e.target.checked })} />Wireframe</label>
          {!!model.bones && <label className="row"><input type="checkbox" checked={view.joints} onChange={e => changeView({ joints: e.target.checked })} />Show joints</label>}
          {model.motion !== 'still' && <div className="mesh-play">
            <IconButton label={view.play ? 'Pause motion' : 'Play motion'} onClick={() => changeView({ play: !view.play, time: playhead.current })}>
              {view.play ? <Pause size={16} /> : <Play size={16} />}
            </IconButton>
            <input aria-label="Motion position" type="range" min={0} max={model.seconds} step={0.01} value={mark}
              onChange={e => changeView({ play: false, time: Number(e.target.value) })} />
            <span>{mark.toFixed(1)} s</span>
          </div>}
        </div>
        </>}
      </div>
      <aside className="mesh-side">
        <div className="stack">
          {tab !== 'scene' && <>
          <div className="row between">
            <Button tone="line" disabled={busy} onClick={() => file.current?.click()}><FolderOpen size={15} />Import GLB</Button>
            <input ref={file} type="file" hidden aria-label="Choose static GLB" accept=".glb,model/gltf-binary" onChange={e => {
              const blob = e.target.files?.[0];
              e.target.value = '';
              if (!blob) return;
              if (blob.size > 80_000_000) { toast('Choose a file smaller than 80 MB.', { bad: true }); return; }
              replace({ type: 'object', mesh: { blob, name: blob.name }, origin: 'Import' });
            }} />
            <Button tone="plain" disabled={busy} onClick={() => replace({ type: 'vase' })}>Try the vase</Button>
          </div>
          <p className="small dim">Import a still object with its pictures inside the file. The current draft saves automatically. Change its name to save a separate copy.</p>
          </>}
          <Segments label="Edit object" value={tab} onChange={setTab}
            options={[['build', 'Create'], ['surface', 'Finish'], ['animate', 'Animate'], ['scene', 'Scene']]} />
        </div>
        {tab === 'scene' && drawn && !locked && <ScenePanel {...scene} busy={busy} />}
        <div hidden={tab !== 'build' && !locked}><Create use={use} replace={replace} lock={setLocked} /></div>
        {tab === 'surface' && !locked && <fieldset className="stack mesh-fields" disabled={packing}>
          <Button tone="line" onClick={() => setTab('build')}>Make from a picture</Button>
          <h2>Shape</h2>
          {source.type === 'vase' && <Range label="Neck width" min={20} max={85} value={model.neck} onChange={neck => edit({ neck }, 'neck')} />}
          {source.type === 'relief' && <Range label="Relief depth" min={1} max={90} value={model.depth} onChange={depth => edit({ depth }, 'depth')} />}
          <Range label="Width" min={35} max={200} value={model.width} show={model.width + '%'} onChange={width => edit({ width }, 'width')} />
          <Range label="Height" min={35} max={200} value={model.height} show={model.height + '%'} onChange={height => edit({ height }, 'height')} />
          <h2>Surface</h2>
          <label className="row between">Tint<input aria-label="Tint" type="color" value={model.tint} onChange={e => edit({ tint: e.target.value }, 'tint')} /></label>
          <Range label="Shine" min={0} max={95} value={model.shine ?? 58} show={model.shine === null ? 'Original' : model.shine + '%'} onChange={shine => edit({ shine }, 'shine')} />
          <MediaButton label="Choose texture" accept="image" className="btn btn-soft" onPick={([photo]) => {
            if (!photo) return;
            edit({ texture: { blob: photo.blob, name: photo.name }, tint: '#ffffff' });
            URL.revokeObjectURL(photo.url);
          }}>{texture ? 'Replace texture' : 'Choose texture'}</MediaButton>
          {texture && <div className="row between"><span className="small dim mesh-cut">{texture.name}</span>
            <Button size="small" tone="plain" onClick={() => edit({ texture: undefined })}>Remove texture</Button></div>}
          <Button tone="plain" onClick={() => edit({ texture: undefined, shine: null, tint: initial(source).tint })}>Restore surface</Button>
        </fieldset>}
        {tab === 'animate' && !locked && <fieldset className="stack mesh-fields" disabled={packing}>
          <h2>Flexible joints</h2>
          <p className="dim small">Add a chain from base to tip. Bending and twisting use the joints, while spinning turns the whole object.</p>
          <label className="row"><input type="checkbox" checked={!!model.bones} onChange={e =>
            edit({ bones: e.target.checked ? 5 : 0, motion: !e.target.checked && bending ? 'still' : model.motion })} />Add joints</label>
          {!!model.bones && <Range label="Joint count" min={3} max={12} value={model.bones} onChange={bones => edit({ bones }, 'bones')} />}
          <Field label="Motion">
            <select className="input" value={model.motion} onChange={e => changeMotion(e.target.value as Model['motion'])}>
              <option value="still">Still</option><option value="spin">Spin</option>
              <option value="bend">Bend</option><option value="twist">Twist</option>
            </select>
          </Field>
          {bending && <Range label="Angle" min={5} max={90} value={model.degrees} show={model.degrees + '°'} onChange={degrees => edit({ degrees }, 'degrees')} />}
          {model.motion !== 'still' && <Range label="Loop length" min={1} max={15} step={0.5} value={model.seconds}
            show={model.seconds + ' s'} onChange={seconds => edit({ seconds }, 'seconds')} />}
          <p className="dim small">The downloaded object includes the joints and full motion loop. The viewing guides stay here.</p>
        </fieldset>}
      </aside>
    </div>
    {result && <FileViewer result={result} name={doc.name} close={() => setResult(undefined)} />}
    {saved && <Dialog open title="Saved 3D workspaces" onClose={() => setSaved(undefined)}>
      <div className="stack">
        <p className="dim small">Opening a saved copy replaces the current draft. Save your latest edits first.</p>
        {!saved.length && <p>Use Save to keep a named copy here.</p>}
        {saved.map(name => <div className="row between" key={name}>
          <button type="button" className="mesh-cut" onClick={() => void openNamed(name)}>{name}</button>
          <Button onClick={() => {
            if (window.confirm('Delete the saved copy of “' + name + '”?')) void deleteNamed(name)
              .then(() => setSaved(saved.filter(n => n !== name))).catch(() => toast('Could not delete this copy.', { bad: true }));
          }}>Delete</Button>
        </div>)}
      </div>
    </Dialog>}
  </div>;
}

export default function ModelStudio({ query }: PageProps) {
  const [first, setFirst] = useState<Studio>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    void reopen().then(setFirst).catch(() => setFailed(true));
  }, []);
  if (first) return <Desk first={first} use={query.get('use')} />;
  if (failed) return <div className="empty"><p role="alert">Your saved workspace could not open. Check browser storage or open a new workspace.</p>
    <Button onClick={() => setFirst(fresh())}>Start a new workspace</Button></div>;
  return <div className="empty"><Spinner />Opening 3D Studio</div>;
}
