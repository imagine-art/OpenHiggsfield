import { sampleClip } from '../../kit/reel.ts';
import { del, get, set } from 'idb-keyval';
import { followSubject, scanCuts, selectCuts } from '@openhiggsfield/on-device';
import { creations, sources } from '@openhiggsfield/studio-core';
import { Button, Field, Range, Segments, toast } from '@openhiggsfield/ui';
import { ArrowDown, ArrowUp, Pause, Play, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useAsset, useLive } from '../../kit/live.ts';
import { fromCreation, type Media } from '../../kit/media.ts';
import { MediaButton } from '../../kit/media-pick.tsx';
import { download, Results } from '../../kit/results.tsx';
import { askForSource, isOn } from '../../kit/studio.ts';
import { modelKey, preview, usage } from '../../kit/usage.ts';
import {
  anchorPoints, blank, clearPaths, layers, looks, makeRole, markAt, modes, position, problem, revise, swapSource,
  targets, travel, type Clip, type Draft, type FileInput, type History, type Mode, type Role,
} from './transfer-plan.ts';
import { cloudId, render } from './transfer-render.ts';
import './transfer.css';

const examples = { 'night-crossing': 'Night crossing', 'amber-dunes': 'Evening dunes', 'studio-arc': 'Studio turn' };
const about = {
  transfer: 'Change a person, object, outfit or setting while following the movement in your video.',
  cast: 'Assign a picture to each animated character and follow their movements through the scene.',
  animation: 'Turn a recording into an illustrated scene with the same movement and your choice of sound.',
};
const seconds = (n:number) => n.toFixed(2) + ' s';
const initial = (mode: Mode): History => ({ now:blank(mode), undo:[], redo:[] });
function picked(media: Media): FileInput {
  URL.revokeObjectURL(media.url);
  return { name:media.name, blob:media.blob, assetId:media.assetId };
}
function useURL(file?: FileInput) {
  const [url,setURL] = useState<string>();
  useEffect(() => {
    const next = file ? URL.createObjectURL(file.blob) : undefined;
    setURL(next);
    return () => { if (next) URL.revokeObjectURL(next); };
  },[file]);
  return url;
}
function Thumb({file}:{file: FileInput}) { return <img src={useURL(file)} alt={file.name}/>; }

interface Session { history: History; selected: string; time: number }
interface Work { text:string; fraction?:number }
type Report = (text:string, fraction?:number) => void;
export default function Transfer({ mode, query }: { mode:Mode; query:URLSearchParams }) {
  const key = 'openhiggsfield.performance.v1.' + mode;
  const [history,rev] = useState(() => initial(mode));
  const [selected,select] = useState('');
  const [allowed,allow] = useState(false);
  const [hasDraft,stored] = useState(false);
  const [work,setWork] = useState<Work>();
  const [error,fail] = useState('');
  const [time,seek] = useState(0);
  const [playing,play] = useState(false);
  const [duration,length] = useState(0);
  const [ratio,shape] = useState(16/9);
  const stage = useRef<HTMLVideoElement>(null);
  const result = useRef<HTMLVideoElement>(null);
  const task = useRef<AbortController | undefined>(undefined);
  const resumeAt = useRef(0);
  const d = history.now;
  const url = useURL(d.clip), recording = useURL(d.replacement);
  const all = useLive(creations.items);
  const finished = all.find(c => c.id === d.result);
  const exportURL = useAsset(finished?.assetId);
  const recent = all.filter(c => c.from === 'motion/' + mode && c.id !== d.result);
  useLive(sources); useLive(usage);
  const connected = isOn(d.source);
  const style = d.target === 'style';
  const role = style ? undefined : d.roles.find(r=>r.id === selected) ?? d.roles[0];
  const cloud = d.source === 'fal';
  const max = cloud ? 15 : mode === 'transfer' ? 30 : 44;
  const unsuitable = !Number.isFinite(duration) || duration < 4 || duration > max + .001;
  const focus = role && position(role,time);
  const issue = problem(d,duration);
  const limit = style ? 10 : d.target === 'place' ? 1 : 4;

  function change(patch:Partial<Draft>) {
    if ('clip' in patch || 'roles' in patch || 'replacement' in patch || 'source' in patch) allow(false);
    fail(''); rev(before => revise(before,patch));
  }
  function edit(r:Role, patch:Partial<Role>) {
    change({roles:d.roles.map(item => item === r ? {...r,...patch} : item)});
  }
  function replace(clip: Clip) {
    seek(0); resumeAt.current = 0; length(0);
    change({ ...swapSource(clip), roles:clearPaths(d.roles) });
  }
  function jump(t:number) {
    stage.current?.pause(); result.current?.pause();
    if (stage.current) stage.current.currentTime = t;
    if (result.current) result.current.currentTime = t;
    seek(t);
  }
  function mark(x:number,y:number,hide=false) {
    if (!role || unsuitable || task.current) return;
    const at = Math.min(duration-.001,Math.round((stage.current?.currentTime ?? time)*1000)/1000);
    jump(at);
    edit(role,{marks:markAt(role.marks,{x,y,time:at,manual:true,hide}),path:[]});
  }
  function add(media:Media[]) {
    const available = Math.max(0,limit - d.roles.length);
    const files = media.map(picked).slice(0,available);
    if (files.length < media.length) toast('There is room for ' + limit + ' pictures in this mode.');
    const incoming = files.map((file,i) => makeRole(file,d.roles.length+i));
    if (incoming[0]) { select(incoming[0].id); change({roles:[...d.roles,...incoming]}); }
  }
  function move(i:number, by:number) {
    const roles = [...d.roles];
    const [item] = roles.splice(i,1); roles.splice(i+by,0,item!);
    change({ roles });
  }
  async function save(current = history) {
    try { await set(key,{history:current,selected,time} satisfies Session); stored(true); }
    catch { throw Error('Could not save the draft. Free some browser storage and retry.'); }
  }
  function open(session: Session) {
    allow(false); fail(''); rev(session.history); select(session.selected);
    if (session.history.now.clip === d.clip) jump(session.time);
    else resumeAt.current = session.time;
  }
  useEffect(() => {
    const load = new AbortController();
    void (async () => {
      const saved = await get<Session>(key);
      if (load.signal.aborted) return;
      stored(!!saved);
      const pic = query.get('ref'), clip = query.get('video');
      if (!pic && !clip) { if (saved) open(saved); return; }
      const linked = async (id:string | null,kind:'video'|'image') => {
        if (!id) return;
        const media = await fromCreation(id);
        if (!media) throw Error('A linked file is missing. Choose another from Library.');
        const file = picked(media);
        if (media.kind !== kind) throw Error('Check the linked file type and choose another from Library.');
        return file;
      };
      const [portrait, video] = await Promise.all([linked(pic,'image'), linked(clip,'video')]);
      if (!load.signal.aborted) rev(before => revise(before,{clip:video, roles:portrait ? [makeRole(portrait,0)] : []}));
    })().catch(e=>{ if (!load.signal.aborted) fail(e.message); });
    return () => { load.abort(); task.current?.abort(); };
  },[key,query]);
  async function perform(job:(signal:AbortSignal, report:Report)=>Promise<void>) {
    if (task.current) return;
    const stop = task.current = new AbortController();
    fail(''); stage.current?.pause(); result.current?.pause();
    setWork({text:'Preparing'});
    try {
      await job(stop.signal,(text,fraction) => { if (!stop.signal.aborted) setWork({text,fraction}); });
    } catch (e) {
      fail(stop.signal.aborted ? 'Stopped. Completed takes are kept. The provider may finish an accepted request.' : (e as Error).message);
    } finally { task.current=undefined; setWork(undefined); }
  }
  function example(id:keyof typeof examples) {
    void perform(async (signal,report) => {
      report('Opening the example');
      const res = await fetch(sampleClip(id),{signal});
      if (!res.ok) throw Error('The example could not be opened. Choose another or add your own clip.');
      const blob = await res.blob();
      signal.throwIfAborted();
      replace({name:examples[id] + ' · Example', blob, example:true});
    });
  }
  function follow(current:Role) {
    void perform(async (signal,report) => {
      const path = await followSubject(d.clip!.blob,anchorPoints(current),signal,n => report('Following ' + current.name,n));
      signal.throwIfAborted(); edit(current,{path});
    });
  }
  function detect() {
    void perform(async (signal,report) => {
      const scan = await scanCuts(d.clip!.blob,signal,n => report('Finding scene changes',n),{from:0,length:duration});
      signal.throwIfAborted();
      change({cuts:selectCuts(scan.frames,scan.duration,27,.25,176)});
    });
  }
  function make() {
    if (!connected) { askForSource(cloud ? 'Add your own fal key to use cloud video editing.' : 'Connect ComfyUI with Wan 2.1 VACE to edit the video locally.',d.source); return; }
    if (!allowed || issue) return;
    void perform(async (signal,report) => {
      await save();
      const creation = await render(d,signal,report);
      const next = { ...history, now:{ ...d, result:creation.id } };
      rev(next);
      await save(next);
      toast('Your clip is in Library.',{href:'#/library',link:'Open'});
    });
  }
  const lost = role?.path.filter((p,i,points)=>p.lost && !points[i-1]?.lost) ?? [];
  return <div className="page performance">
    <header className="stack">
      <nav className="row wrap" aria-label="Motion tools">
        <a className="chip" aria-current={mode==='transfer'?'page':undefined} href="#/genjutsu">{modes.transfer}</a>
        <a className="chip" aria-current={mode==='cast'?'page':undefined} href="#/motion/cast">{modes.cast}</a>
        <a className="chip" aria-current={mode==='animation'?'page':undefined} href="#/genkai">{modes.animation}</a>
        {mode==='animation' ? <a className="chip" href="#/studios/genkai">Style without a model</a> :
          <a className="chip" href="#/studios/genjutsu">Transfer with a reference board</a>}
      </nav>
      <h1 className="display page-title">{modes[mode]}</h1>
      <p>{about[mode]}</p>
    </header>
    {work && <div className="panel row wrap" role="status">
      <span className="grow">{work.text}</span>
      <progress value={work.fraction} max={1}/>
      <Button size="small" onClick={() => task.current?.abort()}>Stop</Button>
    </div>}
    {error && <p className="bad-text" role="alert">{error}</p>}
    <fieldset disabled={!!work}>
      <section className="stack performance-preview">
        <div className="row wrap">
          {(['undo','redo'] as const).map(dir=><Button size="small" key={dir} disabled={!history[dir].length} onClick={() => {
            const next = travel(history,dir);
            if (next.now.clip !== d.clip) resumeAt.current = 0;
            rev(next); allow(false); fail('');
          }}>{dir === 'undo' ? 'Undo' : 'Redo'}</Button>)}
          <Button size="small" disabled={!d.clip && !d.roles.length} onClick={() => void perform(async () => {await save();toast('Draft saved in this browser.');})}>Save draft</Button>
          {hasDraft && <>
            <Button size="small" onClick={()=>void perform(async () => {
              const saved = await get<Session>(key);
              if (!saved) throw Error('The saved draft is missing. Save your changes and retry.');
              open(saved);
            })}>Reopen draft</Button>
            <Button size="small" tone="plain" onClick={()=>{ if (confirm('Remove this saved draft from the browser? The current edit stays open.')) void perform(async()=>{await del(key);stored(false);}); }}>Delete draft</Button>
          </>}
        </div>
        {url && d.clip && <>
          <div className="performance-frame" style={{aspectRatio:String(ratio), maxWidth:'min(100%, '+(ratio*52)+'vh)'}}>
            <video key={url} playsInline ref={stage} src={url} aria-label="Original clip"
              onError={()=>fail('This clip cannot play. Choose a different MP4.')}
              onLoadedMetadata={e => {
                const v=e.currentTarget;
                length(v.duration); shape(v.videoWidth/v.videoHeight);
                v.currentTime = Math.min(resumeAt.current,v.duration); seek(v.currentTime); resumeAt.current=0;
              }}
              onTimeUpdate={e => seek(e.currentTarget.currentTime)} onPlay={()=>play(true)} onPause={()=>play(false)}/>
            {role && !unsuitable && <button type="button" className="performance-marker" aria-label={'Mark ' + role.name + ' in the clip'} onClick={e=>{
              const rect = e.currentTarget.getBoundingClientRect();
              if (e.detail===0) mark(50,50);
              else mark(100*(e.clientX-rect.left)/rect.width,100*(e.clientY-rect.top)/rect.height);
            }}>
              {focus && <span style={{ left:focus.x+'%', top:focus.y+'%', width:role.width+'%',height:role.height+'%' }}/>}
            </button>}
          </div>
          <div className="row between wrap">
            <Button size="small" onClick={()=>{
              if (playing) { stage.current?.pause(); result.current?.pause(); }
              else if (stage.current) {
                stage.current.muted=false;
                void stage.current.play().catch(()=>fail('The clip cannot play. Choose a different format.'));
              }
            }}>{playing?<Pause size={14}/>:<Play size={14}/>}{playing?'Pause':'Play source'}</Button>
            <strong className="cut">{d.clip.name}</strong>
            <MediaButton label="Change clip" accept="video" onPick={files=>replace(picked(files[0]!))}>Change clip</MediaButton>
          </div>
          {Number.isFinite(duration) && duration>0 && <Range label="Preview position" value={time} min={0} max={duration} step={.001} show={seconds(time)+' / '+seconds(duration)} onChange={jump}/>}
          {!cloud && !unsuitable && <div className="row wrap">
            <Button size="small" onClick={detect}>{d.cuts?'Find cuts again':'Find cuts'}</Button>
            {d.cuts && <>
              <Button size="small" disabled={time<.25 || time>duration-.25 || d.cuts.some(t=>Math.abs(t-time)<.25)} onClick={()=>change({cuts:[...d.cuts!,time].sort((a,b)=>a-b)})}>Cut here</Button>
              {!d.cuts.length && <small>No cuts</small>}
              {d.cuts.map(t=><div key={t} className="row">
                <button type="button" className="chip" onClick={()=>jump(t)}>{seconds(t)}</button>
                <button type="button" aria-label={'Remove cut at '+seconds(t)} onClick={()=>change({cuts:d.cuts!.filter(c=>c!==t)})}><X size={14}/></button>
              </div>)}
            </>}
          </div>}
        </>}
        <div className="row wrap">
          {!d.clip && <MediaButton label="Choose source clip" className="btn btn-soft" accept="video" onPick={files=>replace(picked(files[0]!))}>Add your clip</MediaButton>}
          <small className="dim">4–{max} seconds · up to 100 MB</small>
        </div>
        <details open={!d.clip}>
          <summary>Try a four-second example</summary>
          <div className="performance-examples">{(Object.keys(examples) as (keyof typeof examples)[]).map(id=>
            <button type="button" key={id} onClick={()=>example(id)}><img alt="" src={'./reel/'+id+'.avif'}/>{examples[id]}</button>
          )}</div>
        </details>
        {finished && exportURL && <>
          <h2>Finished clip</h2>
          <video ref={result} src={exportURL} playsInline controls aria-label="Finished clip"
            onPlay={e=>{
              if (!stage.current) return;
              stage.current.muted=true;
              stage.current.currentTime=e.currentTarget.currentTime;
              void stage.current.play().catch(error=>{
                if (error?.name!=='AbortError') fail('The original clip could not play alongside this result. Try playing each clip separately.');
              });
            }}
            onError={()=>fail('This browser cannot play the finished clip. Download it to try another player.')}
            onPause={()=>stage.current?.pause()}
            onTimeUpdate={e=>{ if (stage.current && Math.abs(stage.current.currentTime-e.currentTarget.currentTime)>.09) stage.current.currentTime=e.currentTarget.currentTime; }}/>
          <div className="row wrap">
            <Button onClick={()=>void download(finished)}>Download MP4</Button>
            <a className="chip" href={'#/editor?add='+encodeURIComponent(finished.id)}>Edit this clip</a>
          </div>
        </>}
      </section>
      <aside className="panel stack">
        {mode === 'transfer' && <Field label="What to change">
          <select className="input" value={d.target} onChange={e=>change({target:e.target.value as Draft['target']})}>
            {Object.entries(targets).map(([id,label])=><option key={id} value={id}>{label}</option>)}
          </select>
        </Field>}
        {style && <>
          <h2>Drawing style</h2>
          <div className="performance-looks">
            {(Object.keys(looks) as (keyof typeof looks)[]).map(id=><button key={id} type="button" aria-pressed={d.look===id} onClick={()=>change({look:id})}>
              <img alt="" src={'./reel/'+looks[id][2]+'.avif'}/>{looks[id][0]}
            </button>)}
          </div>
          <p className="small dim">{looks[d.look][1]} The pictures show the colour palette.</p>
          {d.clip?.example && <Button size="small" onClick={()=>{
            const fresh = blank(mode);
            change({...fresh,...swapSource(d.clip),target:'style',look:d.look,replacement:undefined,prompt:'',roles:[]});
          }}>Keep just the example and style</Button>}
        </>}
        <div className="row wrap between">
          <h2>{style?'Style board':d.target==='place'?'Location picture':'Role pictures'} · {d.roles.length}/{limit}</h2>
          {d.roles.length < limit && <MediaButton label="Add reference pictures" many accept="image" onPick={add}>Add pictures</MediaButton>}
        </div>
        <p className="small dim">{style ? 'Optional. The model receives one board with these pictures in order.' :
          d.target==='place' ? 'Select the person to keep. Everything outside the oval can change.' :
          'Select a picture and click the matching subject in the video. Higher numbers appear in front.'}</p>
        {d.roles.map((r,i)=><div key={r.id} className="performance-row">
          {style ? <Thumb file={r.picture}/> :
            <button type="button" aria-label={'Select '+r.name} aria-pressed={r===role} onClick={()=>select(r.id)}><Thumb file={r.picture}/></button>}
          <div className="stack">
            {style ? <span className="cut">{i+1}. {r.picture.name}</span> :
              <Field label={'Role '+(i+1)}><input className="input" maxLength={70} value={r.name} onFocus={()=>select(r.id)} onChange={e=>edit(r,{name:e.target.value})}/></Field>}
            <div className="row wrap">
              <MediaButton label={'Replace picture '+(i+1)} accept="image" onPick={files=>edit(r,{picture:picked(files[0]!)})}>Replace</MediaButton>
              <button type="button" disabled={i===0} aria-label={'Move picture '+(i+1)+' up'} onClick={()=>move(i,-1)}><ArrowUp size={15}/></button>
              <button type="button" disabled={i+1===d.roles.length} aria-label={'Move picture '+(i+1)+' down'} onClick={()=>move(i,1)}><ArrowDown size={15}/></button>
              <button type="button" aria-label={'Remove picture '+(i+1)} onClick={()=>change({roles:d.roles.filter(item=>item!==r)})}><X size={15}/></button>
            </div>
          </div>
        </div>)}
        {role && !unsuitable && <div className="stack performance-follow">
          <strong>Follow {role.name}</strong>
          <p className="small">Click the preview to mark or correct the target. Hide it during an obstruction, then click where it returns.</p>
          <Range label="Selection width" min={5} max={100} value={role.width} show={role.width+'%'} onChange={width=>edit(role,{width})}/>
          <Range label="Selection height" min={5} max={100} value={role.height} show={role.height+'%'} onChange={height=>edit(role,{height})}/>
          <div className="row wrap">
            <Button size="small" onClick={()=>mark(50,50)}>Mark centre</Button>
            {role.marks.length>0 && <Button size="small" onClick={()=>mark(0,0,true)}>Hide from here</Button>}
            <Button size="small" disabled={!role.marks.some(p=>!p.hide)} onClick={()=>follow(role)}>{role.path.length?'Follow again':'Follow motion'}</Button>
          </div>
          {role.marks.map(p=><div className="row between" key={p.time}>
            <button type="button" className="chip" onClick={()=>jump(p.time)}>{seconds(p.time)} · {p.hide?'Hidden':'Marked'}</button>
            <button type="button" aria-label={'Clear mark at '+seconds(p.time)} onClick={()=>edit(role,{marks:role.marks.filter(m=>m!==p),path:[]})}><X size={14}/></button>
          </div>)}
          {role.path.length>0 && <p className="small">Review the oval in playback. Lost sections keep the source.</p>}
          {!!lost.length && <div className="row wrap"><small>Lost near</small>
            {lost.map(p=><button type="button" className="chip" key={p.time} onClick={()=>jump(p.time)}>{seconds(p.time)}</button>)}
          </div>}
        </div>}
        {!(mode==='cast' && d.clip?.example) && <Field label="More direction (optional)">
          <textarea className="input" rows={3} placeholder="Keep the hood raised as the cyclist turns." maxLength={1200} value={d.prompt} onChange={e=>change({prompt:e.target.value})}/>
        </Field>}
        <Field label="Sound">
          <Segments label="Sound" value={d.audio} options={[[ 'original','Original' ],[ 'new','Replace' ],[ 'silent','Silent' ]]} onChange={audio=>change({audio})}/>
        </Field>
        {d.audio==='new' && <>
          <MediaButton accept="audio" label="Select replacement recording" onPick={files=>change({replacement:picked(files[0]!)})}>{d.replacement?.name ?? 'Choose recording'}</MediaButton>
          {recording && <audio src={recording} controls/>}
          <small>Use a recording at least as long as the clip. We trim the end to fit.</small>
        </>}
        <Segments label="Export size" value={d.scale} options={[[ '480','480p' ],[ '1080','1080p' ]]} onChange={scale=>change({scale})}/>
        <small className="dim">The browser scales the model frames to the selected short edge.</small>
        <Segments label="Video model" value={d.source} options={[[ 'comfyui','Local' ],[ 'fal','Use my key' ]]} onChange={source=>change({source})}/>
        {cloud ? <p className="small dim">Kling O3 needs your fal key. The provider receives the silent clip, directions and pictures, one request per visible role or style board. The browser composites the selection. {preview(modelKey('fal',cloudId),layers(d).length || 1)} <a href={'https://fal.ai/models/'+cloudId+'/api'} rel="noreferrer" target="_blank"><u>Check rates</u></a></p> :
          <p className="small dim">Free with Wan 2.1 VACE on your computer. We split at scene changes and process up to five seconds at a time. <a href="#/gpu"><u>Check model setup</u></a></p>}
        {!cloud && <details><summary>Advanced</summary>
          <Field label="Seed"><input type="number" className="input" min={0} max={2147483647} value={d.seed} onChange={e=>change({seed:Math.max(0,Math.min(2147483647,Math.floor(Number(e.target.value)||0)))})}/></Field>
          <small>Local model frames use up to 512 pixels on the long side at 16 fps. Matching a face or a drawing is approximate.</small>
        </details>}
        <label className="small"><input type="checkbox" checked={allowed} onChange={e=>allow(e.target.checked)}/> I have permission to use these pictures, voices and performances.</label>
        {issue && <p className="small dim">{issue}</p>}
        <Button tone="lime" disabled={connected && (!!issue || !allowed)} onClick={make}>
          {!connected ? cloud ? 'Set up my fal key' : 'Connect the local model' : finished ? 'Export saved takes again' : 'Make video'}
        </Button>
        {d.clip && <Button size="small" tone="line" onClick={()=>change({seed:crypto.getRandomValues(new Uint32Array(1))[0]! >>> 1})}>Start a new variation</Button>}
        <small className="dim">Rendering saves this draft, replacing the last one for this tool. Retry with unchanged settings to reuse completed takes. Stopping can leave accepted work running.</small>
      </aside>
    </fieldset>
    {!!recent.length && <section className="stack"><h2>Saved versions</h2><Results list={recent}/></section>}
  </div>;
}
