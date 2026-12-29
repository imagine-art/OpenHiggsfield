import { addCreation } from '@openhiggsfield/studio-core';
import { Button, Field, Range, Segments, toast } from '@openhiggsfield/ui';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { DraftActions, useDraftSave, useTimelineHistory } from '../../kit/timeline-history.tsx';
import { MediaSlot } from '../../kit/media-pick.tsx';
import { fileName, picture, save, toMedia, type Media } from '../../kit/media.ts';
import { ratioOf } from '../../kit/local.ts';
import { Results, useMade } from '../../kit/results.tsx';
import { Art } from '../../kit/scene.tsx';
import { newerDraft } from '../../kit/shared-draft.ts';
import { first, paint, type Design } from './paint.ts';
import {
  chartExample, designDraft, dropVersion, frames, history, initial, issue, keepVersion, locate, minSeconds,
  scene, startOf, templates, type Composition, type MotionDraft, type Scene, type Tab, type Version,
} from './project.ts';
import { useSequence, type Frame } from './sequence.ts';
import { Layers, Timing } from './controls.tsx';
import './style.css';

function Logo({ mark, change }: { mark?: Scene['mark']; change: (file?: Media) => void }) {
  const [file, select] = useState<Media>();
  useEffect(() => {
    if (!mark) { select(undefined); return; }
    const media = toMedia(mark.blob, mark.name);
    select(media);
    return () => URL.revokeObjectURL(media.url);
  }, [mark]);
  return <MediaSlot accept="image" label="Upload your logo" value={file} onChange={change} />;
}

// Share a single decode across duplicates and edits. Keep failures distinct
// from pending images so an unreadable logo can be replaced or removed.
function useLogos(project: Composition) {
  const cache = useRef(new Map<Blob, Promise<ImageBitmap | null>>()).current;
  const [logos, load] = useState(new Map<Blob, ImageBitmap | null>());
  useEffect(() => {
    const marks = new Set(project.scenes.flatMap(d => d.mode === 'logo' && d.mark ? [d.mark.blob] : []));
    for (const [blob, task] of cache) if (!marks.has(blob)) {
      cache.delete(blob);
      void task.then(image => image?.close());
      load(map => { const next = new Map(map); next.delete(blob); return next; });
    }
    for (const blob of marks) if (!cache.has(blob)) {
      const task = picture(blob).catch(() => {
        toast('A logo could not be opened. Choose a PNG, JPEG or WebP picture.', { bad: true });
        return null;
      });
      cache.set(blob, task);
      void task.then(image => {
        if (cache.get(blob) === task) load(map => new Map(map).set(blob, image));
      });
    }
  }, [project, cache]);
  useEffect(() => () => {
    for (const task of cache.values()) void task.then(image => image?.close());
    cache.clear();
  }, [cache]);
  return logos;
}

const previousDesign = () => {
  try { return JSON.parse(localStorage.getItem('openhiggsfield.motion.design.v1') ?? 'null') as Design | null; }
  catch { return null; }
};
export default function MotionDesign() {
  const [base] = useState(() => initial(previousDesign() ?? first));
  const [shared] = useState(designDraft);
  const [ready, open] = useState(false);
  const [versions, list] = useState<Version[]>([]);
  const [warning, warn] = useState('');
  const [panel, tab] = useState<Tab>('design');
  const [playing, play] = useState(false);
  const [position, seek] = useState(0);
  const [selection, pick] = useState<string>();
  const [progress, tell] = useState<number>();
  const [fontsReady, setFontsReady] = useState(false);
  useEffect(() => { void document.fonts.ready.then(() => setFontsReady(true)); }, []);
  const active = useRef<AbortController>(undefined);
  const canvas = useRef<HTMLCanvasElement>(null);
  const sample = useRef<HTMLCanvasElement>(null);
  const headline = useRef<HTMLTextAreaElement>(null);
  const timeline = useRef<HTMLInputElement>(null);
  const entry = location.hash.split('?')[0];
  const designer = entry === '#/ai-motion-designer';
  const intro = designer || entry === '#/ai-motion-design';
  const made = useMade(c => c.from === 'motion-design');
  const busy = progress !== undefined;
  const changes = useTimelineHistory(base, ready && !busy, () => play(false));
  const project = changes.current;
  const update = (next: Composition) => { play(false); changes.update(next); };
  const total = frames(project);
  const at = Math.min(total - 1, Math.max(0,position));
  useEffect(() => { if (position !== at) seek(at); }, [position,at]);
  // Don't write the whole project on each tick. Save the exact frame on
  // pause, explicit Save, navigation and when the tab goes into the background.
  const latestFrame = useRef(at);
  useLayoutEffect(() => { latestFrame.current = at; }, [at]);
  const paused = playing ? undefined : at;
  const { past, future } = changes.history;
  const session = useMemo(() => ({ project, at:paused ?? 0, panel, selection, past, future }),
    [project,paused,panel,selection,past,future]);
  const persist = useCallback(async (d:MotionDraft) => {
    if (!await shared.save({...d,at:latestFrame.current})) toast(newerDraft, { bad:true });
  }, [shared]);
  // An export needs the project to stay as it is. Changes from other tabs wait until it ends.
  const saving = useDraftSave(session, ready && !warning && !busy, persist);
  const running = useRef<MotionDraft>(undefined);
  useLayoutEffect(() => {
    running.current = ready && !warning && playing ? session : undefined;
  }, [session,playing,ready,warning]);
  useEffect(() => {
    const flush = () => {
      if (running.current) void persist(running.current).catch(() =>
        toast('Could not save your place. Free some browser storage and save again.', { bad:true }));
    };
    const hide = () => { if (document.hidden && running.current) { play(false); flush(); } };
    document.addEventListener('visibilitychange', hide);
    window.addEventListener('pagehide', flush);
    return () => {
      document.removeEventListener('visibilitychange', hide);
      window.removeEventListener('pagehide', flush);
      flush();
    };
  }, [persist]);
  const { index, scene: design, frame, t } = locate(project, at);
  const count = design.seconds * project.fps;
  const ratio = ratioOf(project.aspect);
  const logos = useLogos(project);
  const missing = project.scenes.some(d => d.mode === 'logo' && d.mark && !logos.has(d.mark.blob));
  const problems = useMemo(() => project.scenes.map(d => issue(d) || (d.mode === 'logo' && d.mark && logos.get(d.mark.blob) === null
    ? 'The logo could not be opened. Replace it with a PNG or JPEG, or remove it.' : '')), [project,logos]);
  const problem = problems.findIndex(Boolean);
  const error = problem < 0 ? '' : 'Scene ' + (problem+1) + ' · ' + problems[problem];
  const motion = useSequence(project, entry === '#/ai-motion-design', ready, playing && !busy && !error && !missing, at, seek);
  const unavailable = !!error || !!motion.error || missing || !motion.frame || !fontsReady;
  useEffect(() => { if (motion.error || error) play(false); }, [motion.error,error]);
  const jump = (n: number) => { play(false); seek(Math.max(0, Math.min(total - 1, n))); };
  const change = (patch: Partial<Scene>) => {
    play(false);
    const next = { ...project, scenes: project.scenes.with(index, { ...design, ...patch }) };
    if (patch.seconds) seek(startOf(next,index) + Math.round(t * (patch.seconds*project.fps-1)));
    update(next);
  };
  function arrange(next: Scene[], i: number) {
    const p = { ...project, scenes: next };
    play(false); update(p); seek(startOf(p,i)+Math.floor(.55*next[i]!.seconds*p.fps));
  }
  function swap(by: number) {
    const next = [...project.scenes];
    next.splice(index+by,0,...next.splice(index,1));
    arrange(next,index+by);
  }
  function restore(p: Composition) {
    play(false); update(p); seek(Math.floor(p.scenes[0]!.seconds*p.fps*.55)); tab('design');
  }
  useEffect(() => {
    let here = true;
    const stop = shared.follow(p => {
      play(false);
      changes.separate();
      changes.reset(p.project, { present:p.project, past:p.past ?? [], future:p.future ?? [] });
    }, () => !active.current);
    void Promise.all([shared.load(), history()]).then(([p, saved]) => {
      if (!here) return;
      changes.reset(p?.project ?? base, p && { present:p.project, past:p.past ?? [], future:p.future ?? [] });
      seek(p?.at ?? Math.floor(base.scenes[0]!.seconds * base.fps * .55));
      tab(p?.panel ?? 'design');
      pick(p?.selection);
      list(saved);
      play(!p && !matchMedia('(prefers-reduced-motion: reduce)').matches);
    }).catch(() => {
      if (here) warn('The saved designs could not be opened. Check storage and reload before editing.');
    }).finally(() => { if (here) open(true); });
    return () => { here = false; stop(); active.current?.abort(); };
  }, [shared]);
  function draw(target: HTMLCanvasElement, pose:Frame) {
    const point = locate(project, pose.at);
    const logo = point.scene.mark && logos.get(point.scene.mark.blob);
    paint(target,point.scene,point.t,pose.layers,logo ?? undefined);
  }
  useLayoutEffect(() => {
    if (!motion.frame || !ready) return;
    if (canvas.current && !problems[index] && !(design.mode === 'logo' && design.mark && !logos.has(design.mark.blob)))
      draw(canvas.current,motion.frame);
    if (sample.current && motion.frame.example) paint(sample.current,chartExample,t,motion.frame.example);
  }, [ready,project,motion.frame,logos,fontsReady]);
  function focusEditor(target:'headline'|'timeline') {
    play(false);
    if (target === 'headline') tab('design');
    requestAnimationFrame(() => {
      const field = target === 'headline' ? headline.current : timeline.current;
      field?.focus({preventScroll:true});
      field?.scrollIntoView({block:'center'});
    });
  }
  const currentProject = useRef(project); currentProject.current = project;
  async function snapshot() {
    if (!canvas.current || unavailable) return;
    play(false);
    const thumbnail = Object.assign(document.createElement('canvas'), { width: 224, height: Math.round(224 / ratio) });
    thumbnail.getContext('2d')!.drawImage(canvas.current,0,0,thumbnail.width,thumbnail.height);
    try {
      const version = await keepVersion({ id: crypto.randomUUID(), saved: Date.now(), project, thumbnail: thumbnail.toDataURL('image/jpeg',.8) });
      list(items => [version,...items]);
      if (currentProject.current === project) changes.replace({ ...project, parent: version.id });
      toast('Version saved in this browser.');
    } catch { toast('The version could not be saved. Check available storage.', { bad:true }); }
  }
  async function render(still=false) {
    if (busy || active.current || unavailable || !canvas.current) return;
    play(false); tell(0);
    const controller = new AbortController(); active.current=controller;
    try {
      let blob: Blob;
      if (still) {
        // Copy the full-resolution preview before the next playback tick.
        const preview = canvas.current;
        blob = await new Promise<Blob>((resolve,reject) => preview.toBlob(b => b ? resolve(b) :
          reject(Error('Could not save this frame. Try again.')), 'image/png'));
      } else {
        const {movieSize,writeMovie}=await import('@openhiggsfield/on-device');
        const out=Object.assign(document.createElement('canvas'),movieSize(ratio,1280));
        blob = await writeMovie({
          canvas:out, seconds:total/project.fps, fps:project.fps, signal:controller.signal, onProgress:tell,
          requireFrameEncoding:true,
          draw:async (_t,s) => draw(out, await motion.sample(Math.round(s*project.fps),controller.signal)),
        });
      }
      controller.signal.throwIfAborted();
      tell(1);
      const title = project.name.trim() || design.text;
      try {
        await addCreation(blob,{ kind:still?'image':'video',from:'motion-design',modelName:'Motion Design',prompt:title, aspect:project.aspect,
          ...(still ? {} : { duration:String(total/project.fps) }) });
        toast('Saved to your library.');
      } catch {
        toast('Your file is downloading. Free some browser storage to save a copy in your library.',{bad:true});
      }
      save(blob,fileName(title,blob.type));
    } catch (e) { if (!controller.signal.aborted) toast((e as Error).message,{bad:true}); }
    finally { active.current=undefined; tell(undefined); }
  }
  if (!ready) return <p className="page">Opening motion designs…</p>;
  return <div className="page md-page" data-intro={intro || undefined}>
    {intro ? <section className={designer ? 'md-intro md-designer' : 'md-intro md-design'}>
      {designer && <Art name="Folded light" scene={{world:'silk', mood:'teal'}} />}
      <h1>{designer ? 'Motion in layers' : 'Motion Design'}</h1>
      <p>{designer ? 'Shape a title, chart or logo with layers and timing curves. Preview each frame before you export.' :
        'Animate your titles, charts and logos. Adjust the timing of each layer and save editable versions of your project in this browser.'}</p>
      <button type="button" className="btn btn-lime" disabled={busy} onClick={() => focusEditor('headline')}>Edit title</button>
      {designer ? <button type="button" className="md-jump" disabled={busy} onClick={() => focusEditor('timeline')}>Inspect timeline ↓</button> :
        <div className="md-example">
          <canvas ref={sample} aria-label="Data story template example" width={1248} height={616} />
        </div>}
    </section> : <div className="center"><small>TYPE　/　DATA　/　IDENTITY</small><h1 className="display page-title">Motion Design</h1>
      <p className="dim">Animate a title, chart or logo. Save editable versions in this browser.</p></div>}
    {warning && <p role="alert">{warning}</p>}
    <div className="md-grid" onPointerDownCapture={changes.separate}>
      <fieldset className="stack md-composition" disabled={busy}>
        {warning ? <div className="row">
          <Button size="small" disabled={!changes.canUndo} onClick={changes.undo}>Undo</Button>
          <Button size="small" disabled={!changes.canRedo} onClick={changes.redo}>Redo</Button>
        </div> : <DraftActions controls={changes} save={saving}/>}
        <div className="md-canvas" aria-busy={missing || !motion.frame || !fontsReady}>
          <canvas aria-label="Motion preview" ref={canvas} width={Math.round(1280*Math.min(1,ratio))} height={Math.round(1280/Math.max(1,ratio))}/>
          {missing && <span role="status">Opening your logo…</span>}
        </div>
        {motion.error && <div className="row wrap"><p role="alert">{motion.error}</p>
          <Button onClick={motion.retry}>Retry animation</Button></div>}
        <div className="md-track"><Button disabled={!!error || !!motion.error || missing} onClick={()=>play(!playing)}>{playing?'Pause':'Play'}</Button>
          <input ref={timeline} type="range" aria-label="Preview position" min={0} max={total-1} step={1} value={at} onChange={e=>jump(+e.target.value)} />
          <span>{(at/project.fps).toFixed(2)} / {total/project.fps}s</span></div>
        <div className="row wrap between">
          <div className="row"><Button size="small" disabled={at === 0} onClick={()=>jump(at-1)}>Previous frame</Button>
            <Button size="small" disabled={at === total-1} onClick={()=>jump(at+1)}>Next frame</Button></div>
          <span className="small dim">Frame {at + 1} / {total}</span>
        </div>
        <div className="md-scenes" role="group" aria-label="Scenes">{project.scenes.map((d,i) =>
          <button key={d.id} aria-pressed={index===i} style={{ flexGrow:d.seconds }} onClick={()=>jump(startOf(project,i)+Math.floor(.55*d.seconds*project.fps))}>
            <span>{i+1} · {d.mode}</span><small>{d.seconds}s</small>
          </button>)}</div>
        <div className="row wrap">
          <Button size="small" onClick={()=>arrange([...project.scenes,scene()],project.scenes.length)}>Add scene</Button>
          <Button size="small" onClick={()=>arrange(project.scenes.toSpliced(index+1,0,scene(design)),index+1)}>Duplicate</Button>
          <Button size="small" disabled={!index} onClick={()=>swap(-1)}>Earlier</Button>
          <Button size="small" disabled={index===project.scenes.length-1} onClick={()=>swap(1)}>Later</Button>
          <Button size="small" disabled={project.scenes.length<2} onClick={()=>arrange(project.scenes.toSpliced(index,1),Math.max(0,index-1))}>Remove scene</Button>
        </div>
      </fieldset>
      <fieldset disabled={busy} className="panel stack md-form" onPointerDownCapture={() => play(false)}>
        <div className="row between wrap"><strong>Scene {index+1}</strong><small className="dim">Frame {frame+1} of {count}</small></div>
        <Segments label="Edit motion" value={panel} onChange={v=>{play(false);tab(v);}} options={[[ 'design','Design'],['layers','Layers'],['curve','Curve'],['versions','Versions']]} />
        {panel==='design' && <>
          <Field label="Apply template"><select className="input" value="" onChange={e=>{
            const d=templates[e.target.value]; if (!d) return;
            arrange(project.scenes.with(index,scene({ ...d,seconds:design.seconds })),index);
          }}><option value="">Choose a template…</option>{Object.keys(templates).map(key=><option key={key}>{key}</option>)}</select></Field>
          <Segments label="Animation" value={design.mode} onChange={mode=>change({mode})} options={[[ 'type','Type'],['chart','Chart'],['logo','Logo']]}/>
          <Field label="Headline"><textarea ref={headline} className="input" rows={2} maxLength={128} value={design.text} onChange={e=>change({text:e.target.value})}/></Field>
          <Field label="Eyebrow"><input className="input" maxLength={62} value={design.label} onChange={e=>change({label:e.target.value})}/></Field>
          {design.mode==='chart' && <Field label="Data · Label, value"><textarea className="input" rows={4} value={design.rows} maxLength={650} onChange={e=>change({rows:e.target.value})}/></Field>}
          {design.mode==='logo' && <Logo mark={design.mark} change={file=>{
            if(file)URL.revokeObjectURL(file.url);
            change({ mark: file && { blob:file.blob, name:file.name } });
          }}/>}
          <div className="row wrap">{(['accent','ink','background'] as const).map(key=><Field key={key} label={key}><input type="color" value={design[key]} onChange={e=>change({[key]:e.target.value})}/></Field>)}</div>
          <Range label="Duration" value={design.seconds} min={minSeconds(design,project.fps)} max={15} show={design.seconds+' s'} onChange={seconds=>change({seconds})}/>
          <Range label="Entrance speed" value={design.speed} min={.8} max={2} step={.1} show={design.speed+'×'} onChange={speed=>change({speed})}/>
        </>}
        {panel==='layers' && <Layers selection={selection} pick={id=>{play(false);pick(id);}} key={design.id} values={motion.frame?.layers} frame={frame} count={count}
          jump={n=>jump(startOf(project,index)+n)} layers={design.layers!} chart={design.mode!=='type'} change={layers=>change({layers})}/>}
        {panel==='curve' && <Timing curve={design.curve} change={curve=>change({curve})}/>}
        {panel==='versions' && <>
          <Field label="Variant name"><input className="input" maxLength={90} value={project.name} onChange={e=>update({...project,name:e.target.value})} /></Field>
          <Button onClick={()=>void snapshot()} disabled={unavailable}>Save version</Button>
          <small className="dim">Open a copy to try a variation. Each version includes its source logos and all scenes.</small>
          <div className="md-versions">{versions.map(v=><div key={v.id}>
            <img src={v.thumbnail} alt="" /><strong className="cut">{v.project.name}</strong>
            <small>V{v.number} · {v.project.scenes.length} scenes</small>
            <Button size="small" aria-label={'Open version '+v.number} onClick={()=>restore({...v.project,parent:v.id})}>Open copy</Button>
            <Button size="small" tone="plain" aria-label={'Delete version '+v.number} onClick={async()=>{
              if (!confirm('Delete this saved version? Your current draft stays open.')) return;
              try { await dropVersion(v.id); list(items=>items.filter(item=>item.id!==v.id)); }
              catch { toast('This version could not be removed.',{bad:true}); }
            }}>Delete</Button>
          </div>)}</div>
        </>}
        <div className="row wrap"><Segments label="Shape" value={project.aspect} onChange={aspect=>update({...project,aspect})} options={[['16:9','16:9'],['9:16','9:16'],['1:1','1:1']]}/>
          <select className="chip" aria-label="Frame rate" value={project.fps} onChange={e=>{
            const next = {...project,fps:+e.target.value};
            seek(startOf(next,index)+Math.round(t*(design.seconds*next.fps-1)));
            update(next);
          }}>{[24,30,60].map(n=><option value={n} key={n} disabled={project.scenes.some(d=>minSeconds(d,n)>d.seconds)}>{n} fps</option>)}</select></div>
        {error && <div className="stack"><p role="alert">{error}</p>
          {(problem !== index || panel !== 'design') && <Button size="small" onClick={() => {
            jump(startOf(project,problem)); tab('design');
          }}>Edit scene {problem+1}</Button>}
        </div>}
        <div className="row wrap"><Button tone="lime" disabled={unavailable} onClick={()=>void render()}>Render video</Button>
          <Button disabled={unavailable} onClick={()=>void render(true)}>Save frame</Button>
          <Button onClick={()=>restore(initial())}>Reset</Button></div>
      </fieldset>
    </div>
    {busy && <div className="row md-export"><progress value={progress} max={1} aria-label="Export progress"/>
      {progress < 1 ? <Button onClick={()=>active.current?.abort()}>Cancel</Button> : <span role="status">Saving…</span>}
    </div>}
    {!!made.length && <section className="section"><div className="section-head"><h2>Your renders</h2><a href="#/library">Library</a></div><Results list={made}/></section>}
  </div>;
}
