import type { Choice, GenerateRequest, ModelSpec } from '@openhiggsfield/contracts';
import { providerById } from '@openhiggsfield/providers';
import { addCreation, asset, sourceIds, sources } from '@openhiggsfield/studio-core';
import { Button, Compare, Field, LinkButton, Range, Segments, toast } from '@openhiggsfield/ui';
import { del, get, keys } from 'idb-keyval';
import { ChevronDown, Download } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { featureById, type PageProps } from '../../features.ts';
import { GenerateButton } from '../../kit/composer.tsx';
import { settle, type Draft } from '../../kit/draft.ts';
import { useImagineQuote } from '../../kit/imagine-quote.ts';
import { useLive } from '../../kit/live.ts';
import { MediaSlot } from '../../kit/media-pick.tsx';
import { fileName, fromCreation, kindOf, LIMIT, save, toMedia, type Media } from '../../kit/media.ts';
import { ModelDialog } from '../../kit/model-pick.tsx';
import type { Steps } from '../../kit/picture-draft.tsx';
import { PictureDrafts, savePictureDraft, usePictureShortcuts } from '../../kit/picture-drafts.tsx';
import { usePictureHistory, type PictureHistory } from '../../kit/picture-history.ts';
import { Results, useMade } from '../../kit/results.tsx';
import { to } from '../../kit/router.ts';
import { askForSource, describe, isOn, modelLists, modelsOf, run } from '../../kit/studio.ts';
import { canEnlarge, dimensions, inspect, pictureFactors, projected, resizeLimit, resizePicture, type Factor, type Kind, type Size } from './size.ts';
import './upscale.css';

interface Frame {
  kind:Kind;
  way:'here'|'model'|'resize';
  factor:Factor;
  pictureScale?:number;
  finish:'resize'|'30'|'48'|'60'|'120'|'hdr';
  speed?:1|0.5|0.25;
  model?:string;
  prompt?:string;
  choices:Record<string,string>;
  file?:Pick<Media,'blob'|'name'|'assetId'> & {size:Size};
  output?:{blob:Blob;size:Size;id?:string};
}
type Job={words:string;at?:number;stop?:boolean};
const initial=(kind:Kind):Frame=>({kind,way:'here',factor:2,finish:'resize',choices:{}});
const modelKey=(m:ModelSpec)=>m.provider+'/'+m.id;
const defaultPrompt='Enlarge and restore fine detail. Preserve the original composition.';

// The previous single-slot draft kept one source and a stack of settings.
// Import on request and keep its original bytes until explicitly deleted.
const earlierKey='openhiggsfield.picture.upscale.1';
type EarlierOptions={
  local:boolean;factor:'2'|'4';model?:string;settings?:Draft['settings'];result?:{blob:Blob};
};
async function earlierDraft(signal:AbortSignal):Promise<PictureHistory<Frame>> {
  const saved=await get<{blob:Blob;name:string;assetId?:string;state:Steps<EarlierOptions>}>(earlierKey);
  if (!saved) throw Error('The earlier draft was removed. Choose another file.');
  const {blob,name,assetId,state}=saved;
  const kind=kindOf(blob);
  if (kind!=='image' && kind!=='video') throw Error('The earlier file is unreadable. Choose another file.');
  const fileKind=kind;
  const file={blob,name,assetId,size:await inspect(blob,kind,signal)};
  async function frame({local,factor,model,settings,result}:EarlierOptions):Promise<Frame> {
    signal.throwIfAborted();
    const choices:Record<string,string>={...settings?.extras};
    const selected=modelsOf(fileKind).find(m=>modelKey(m)===model);
    if (settings) {
      for (const key of ['aspect','resolution','duration'] as const) {
        choices[selected?.[key]?.key ?? key]=settings[key];
      }
      choices.seed=settings.seed;
      choices.sound=settings.sound?'on':'off';
    }
    const output=result && {blob:result.blob,size:await inspect(result.blob,fileKind,signal)};
    return {...initial(fileKind),file,way:local?'here':'model',factor:factor==='4'?4:2,model,choices,output};
  }
  const history:PictureHistory<Frame>={past:[],present:await frame(state.current),future:[]};
  for (const step of state.past) history.past.push(await frame(step));
  for (const step of state.future) history.future.push(await frame(step));
  return history;
}
function useUrl(blob?:Blob) {
  const [link,setLink]=useState<{blob:Blob;url:string}>();
  useEffect(()=>{
    if (!blob) { setLink(undefined);return; }
    const url=URL.createObjectURL(blob);
    setLink({blob,url});
    return ()=>URL.revokeObjectURL(url);
  },[blob]);
  return link && link.blob===blob ? link.url : undefined;
}

function ComparePictures({before,after,size}:{before:string;after:string;size:Size}) {
  const [detail,inspectDetail]=useState(false);
  const [x,panX]=useState(50),[y,panY]=useState(50);
  // Match the source to the result's native pixels. Pan both under the same divider.
  const style=detail ? {width:size.width,height:size.height,left:x+'%',top:y+'%',
    transform:'translate(-'+x+'%,-'+y+'%)'} : undefined;
  return <>
    <Compare className={detail?'upscale-detail':''}
      before={<img src={before} alt="Before" style={style}/>}
      after={<img src={after} alt="After" style={style}/>}/>
    <div className="row wrap upscale-playback">
      <Button size="small" aria-pressed={detail} onClick={()=>inspectDetail(!detail)}>{detail?'Fit picture':'View actual size'}</Button>
      {detail && <>
        <div className="grow"><Range label="Across" min={0} max={100} value={x} show={x+'%'} onChange={panX}/></div>
        <div className="grow"><Range label="Down" min={0} max={100} value={y} show={y+'%'} onChange={panY}/></div>
      </>}
    </div>
  </>;
}

function CompareClips({before,after,duration}:{before:string;after:string;duration:number}) {
  const [time,seek]=useState(0);
  const [playing,play]=useState(false);
  const left=useRef<HTMLVideoElement>(null),right=useRef<HTMLVideoElement>(null);
  // Anchor both views to the result's audio clock. A slow-motion output
  // advances the original proportionally, so the same action lines up.
  const originalTime=(seconds:number)=>seconds*left.current!.duration/duration;
  function stop() {
    left.current?.pause();
    right.current?.pause();
    play(false);
  }
  function move(seconds:number) {
    stop();
    seek(seconds);
    if (right.current) right.current.currentTime=seconds;
    if (left.current && Number.isFinite(left.current.duration)) left.current.currentTime=originalTime(seconds);
  }
  const [ready,setReady]=useState(false);
  function checkReady() {
    setReady([left.current,right.current].every(el=>el && Number.isFinite(el.duration) && el.duration>0));
  }
  useEffect(()=>{
    if (!playing) return;
    let raf=0;
    function tick() {
      const a=left.current,b=right.current;
      if (!a || !b) return;
      const target=originalTime(b.currentTime);
      if (!a.seeking && Math.abs(a.currentTime-target)>.04) a.currentTime=target;
      seek(b.currentTime);
      raf=requestAnimationFrame(tick);
    }
    tick();
    return ()=>cancelAnimationFrame(raf);
  },[playing,duration]);
  function failed() {
    stop();
    toast('Playback failed. Download the clip to try another player.',{bad:true});
  }
  async function toggle() {
    const a=left.current,b=right.current;
    if (playing) return stop();
    if (!a || !b) return;
    if (b.ended || b.currentTime>=duration) move(0);
    try {
      a.playbackRate=Math.max(.25,Math.min(4,a.duration/duration));
      await Promise.all([a.play(),b.play()]);
      if (!b.paused) play(true);
    } catch (e) { if (left.current && (e as Error).name!=='AbortError') failed(); }
  }
  return <>
    <Compare before={<video ref={left} src={before} muted playsInline preload="auto" aria-label="Original clip"
      onLoadedMetadata={checkReady} onError={failed}/>}
      after={<video ref={right} src={after} playsInline preload="auto" aria-label="Enlarged clip"
        onLoadedMetadata={checkReady} onError={failed} onEnded={()=>{stop();seek(duration);}} onPause={stop}/>}/>
    <div className="row upscale-playback">
      <Button size="small" disabled={!ready} onClick={()=>void toggle()}>{playing?'Pause':'Play both'}</Button>
      <div className="grow"><Range label="Compare moment" min={0} max={duration} step={.01} value={time} show={time.toFixed(2)+' s'} onChange={move}/></div>
    </div>
  </>;
}

export default function Upscale({ query }: PageProps) {
  return <UpscaleWorkspace key={query.toString()} query={query}/>;
}

function UpscaleWorkspace({query}:Pick<PageProps,'query'>) {
  const linkedModel=query.get('model');
  const startFrame=(kind:Kind):Frame=>linkedModel ? {...initial(kind),way:'model',model:linkedModel} : initial(kind);
  const [history,actions]=usePictureHistory<Frame>(startFrame(query.get('kind')==='video'?'video':'image'),{limit:10});
  const {kind,way:preferredWay,factor,pictureScale,finish,speed=1,file,output,choices,model:selection,prompt=defaultPrompt}=history.present;
  const [draftId,setId]=useState<string>();
  const [hasEarlier,showEarlier]=useState(false);
  const [busy,report]=useState<Job>();
  const [issue,fail]=useState('');
  const [modelPicker,showModels]=useState(false);
  const [info,setInfo]=useState<{text:string;limit:string;timing?:string}>();
  const [retry,refresh]=useState(0);
  const sourceUrl=useUrl(file?.blob), outputUrl=useUrl(output?.blob);
  const current=useRef<AbortController|null>(null);
  useEffect(()=>()=>{current.current?.abort();current.current=null;},[]);
  const undo=()=>{actions.undo();fail('');};
  const redo=()=>{actions.redo();fail('');};
  usePictureShortcuts(undo,redo,!!busy || modelPicker);
  const made=useMade(c=>c.from==='upscale');
  const lists=useLive(modelLists);
  useLive(sources);
  const models=modelsOf(kind,lists).filter(m=>canEnlarge(m,kind));
  const model=selection ? models.find(m=>modelKey(m)===selection) :
    models.find(m=>m.provider==='comfyui') ?? models[0];
  // A broken model link should never switch to another paid service.
  const unavailable=preferredWay==='model' && !!linkedModel && selection===linkedModel && !model;
  const linkedProvider=unavailable ? providerById(linkedModel.split('/')[0]!) : undefined;
  const way=unavailable?'here':preferredWay;
  const builtIn:ModelSpec={id:'esrgan',provider:'browser-image',name:'Real-ESRGAN',maker:'Xintao Wang',
    about:'Restore detail on this device without uploading your file.',output:kind,slots:{},extras:[],promptRequired:false};
  const pickerModels=[builtIn,...models].sort((a,b)=>Number(b.provider==='imagineart')-Number(a.provider==='imagineart'));
  const picked=way==='here'?builtIn:model;
  const provider=model && providerById(model.provider);
  const connected=!!model && isOn(model.provider);
  const needsSetup=way==='model' && !!model && !connected;
  const canPrompt=way==='model' && model && !model.partial && (model.promptKey || model.promptRequired);
  const value=(option:Choice)=>settle(choices[option.key] ?? '',option);
  const input=file && {name:file.name,blob:file.blob,assetId:file.assetId};
  const request:GenerateRequest|undefined=way==='model' && model && !model.partial ? {
    model,prompt:canPrompt ? prompt.trim() : '',
    ...(!input ? {} : kind==='video' ? {video:input} : model.slots.references && !model.slots.start?.required ? {references:[input]} : {start:input}),
    ...(model.resolution && {resolution:value(model.resolution)}),
    ...(model.aspect && {aspect:value(model.aspect)}),
    ...(model.duration && {duration:value(model.duration)}),
    ...(model.sound && {sound:choices.sound!=='off'}),
    ...(model.seed && choices.seed && {seed:Number(choices.seed)}),
    extras:Object.fromEntries(model.extras.map(e=>[e.key,value(e)])),
  } : undefined;
  const quote=useImagineQuote(request,1);
  const scale=model?.extras.find(e=>e.key==='scale');
  const resizeFactor=kind==='image' && way==='resize' ? pictureScale ?? factor : factor;
  const estimate=way!=='model' ? resizeFactor : model?.provider==='comfyui' ? Number(scale ? value(scale) : 2) : undefined;
  const target=file && estimate ? projected(file.size,estimate) : undefined;
  const limit=way==='resize' && target ? resizeLimit(kind,target) : way==='here' ? info?.limit : '';
  const typing=useRef<string|undefined>(undefined);
  const change=(patch:Partial<Frame>,field?:string)=>{
    fail('');
    const next={...history.present,output:undefined,...patch};
    if (field && typing.current===field) actions.replace(next);
    else actions.set(next);
    typing.current=field;
  };

  useEffect(()=>{
    void keys().then(ids=>showEarlier(ids.includes(earlierKey)),
      ()=>toast('Older drafts are unavailable. Check your browser storage.',{bad:true}));
  },[]);
  useEffect(()=>{
    if (way!=='model' || !model?.partial || !connected) return;
    let active=true;
    void describe(model).catch(e=>{if(active)fail(e.message || 'Check the connection to see model settings.');});
    return ()=>{active=false;};
  },[model,way,connected,retry]);
  useEffect(()=>{
    if (way!=='here' || output) return;
    const check=new AbortController();
    setInfo(undefined);
    void import('@openhiggsfield/on-device').then(async kit=>{
      const note=await kit.firstUse('esrgan');
      const {signal}=check;
      if (signal.aborted) return;
      let timing:string|undefined;
      try {
        if (file && kind==='video') {
          const clip=await kit.inspectClip(file.blob,signal);
          timing=clip.frames+' frames · '+clip.fps.toFixed(2)+' fps';
        }
        if (file) kit.enlargedSize(file.size,factor,kind==='video');
        if (!signal.aborted) setInfo({text:note.text,limit:'',timing});
      } catch (e) {
        if (!signal.aborted) setInfo({text:note.text,limit:(e as Error).message,timing});
      }
    }).catch(()=>{if(!check.signal.aborted)setInfo({text:'',limit:'Could not check the model download. Retry or choose Quick resize.'});});
    return ()=>check.abort();
  },[way,file,factor,kind,retry,output]);

  async function work(words:string,job:(signal:AbortSignal)=>Promise<void>,stop=false) {
    if (current.current) return;
    const task=new AbortController();
    current.current=task;
    report({words,stop});fail('');
    try { await job(task.signal); }
    catch (e) {
      if (current.current!==task) return;
      if (task.signal.aborted) toast(way==='model' && stop ? 'Stopped waiting. Check Library before sending another request.' : 'Stopped. Your file is unchanged.');
      else fail((e as Error).message || 'Could not enlarge the file. Try a smaller file.');
    } finally {
      if(current.current===task){current.current=null;report(undefined);}
    }
  }
  async function read(media:Media|undefined,signal:AbortSignal,linked=false) {
    if (!media) throw Error('That file is unavailable. Choose another picture or clip.');
    try {
      if (media.kind==='audio') throw Error('Choose a picture or clip.');
      const {blob,name,assetId,kind:inputKind}=media;
      const size=await inspect(blob,inputKind,signal);
      signal.throwIfAborted();
      const next={blob,name,assetId,size};
      if (linked) actions.reset({...startFrame(inputKind),file:next});
      else change({file:next});
      setId(undefined);
    } finally {URL.revokeObjectURL(media.url);}
  }
  const linkedFile=query.get('use');
  useEffect(()=>{
    if(!linkedFile)return;
    void work('Opening file…',async signal=>read(await fromCreation(linkedFile),signal,true));
  },[linkedFile]);
  function pick(media?:Media) {
    if (current.current) {if(media)URL.revokeObjectURL(media.url);return;}
    if (media) void work('Opening file…',signal=>read(media,signal));
    else {change({file:undefined});setId(undefined);}
  }
  function example() {
    void work('Opening example…',async signal=>{
      const name=kind==='image'?'after-hours.jpg':'after-hours.mp4';
      const response=await fetch('./reel/'+name,{signal});
      if(!response.ok)throw Error('Could not load the example. Choose your own file.');
      await read(toMedia(await response.blob(),name),signal);
    });
  }
  function saveToLibrary(blob:Blob,size:Size) {
    const title=file!.name+' · '+(way==='model' ? dimensions(size) : resizeFactor+'×');
    return addCreation(blob,{kind,from:'upscale',sourceIds:sourceIds(file!.assetId),prompt:title,
      resolution:dimensions(size),duration:size.seconds?.toFixed(2),
      modelName:way==='here'?'Real-ESRGAN':way==='resize'?'Quick resize':model?.name ?? 'Enlargement'});
  }
  function copyResult() {
    if (!output || !file) return;
    void work('Saving to Library…',async()=>{
      const copy=await saveToLibrary(output.blob,output.size);
      actions.replace({...history.present,output:{...output,id:copy.id}});
      toast('Saved a copy in Library.');
    });
  }
  async function start() {
    if (way==='model' && !model) {showModels(true);return;}
    if (needsSetup) {askForSource('Connect '+provider?.name+' to use '+model?.name+', or choose Quick resize.',model?.provider);return;}
    if (way==='model' && model?.partial) {refresh(n=>n+1);return;}
    if (!file || limit || (way==='here' && !info)) return;
    await work('Preparing your file…',async signal=>{
      const status=(words:string,at?:number)=>{if (!signal.aborted) report({words,at,stop:true});};
      let blob:Blob;
      let id:string|undefined;
      if (way==='model') {
        if (!request) throw Error('Choose an available model.');
        const creation=await run(request,'upscale',{signal,onStatus:status});
        signal.throwIfAborted();
        if (!creation) return;
        if (creation.status!=='done' || creation.kind!==kind)
          throw Error(creation.error || 'Check Library for the model result.');
        const result=await asset(creation.assetId);
        if(!result)throw Error('The saved result is unavailable. Check Library.');
        blob=result;id=creation.id;
      } else if (way==='here') {
        const kit=await import('@openhiggsfield/on-device');
        kit.enlargedSize(file.size,factor,kind==='video');
        const progress=(at:number,words:string)=>status(words,at);
        blob=kind==='video' ? await kit.enlargeClip(file.blob,factor,signal,progress) :
          await kit.enlarge(file.blob,factor,progress,signal);
      } else if (kind==='video') {
        const kit=await import('@openhiggsfield/on-device');
        blob=await kit.convert(file.blob,finish,signal,status,undefined,undefined,{scale:factor,speed});
      } else blob=await resizePicture(file.blob,resizeFactor,signal);
      signal.throwIfAborted();
      const size=await inspect(blob,kind,signal);
      signal.throwIfAborted();
      if (way!=='model') {
        if (!target || size.width!==target.width || size.height!==target.height)
          throw Error('The file came back at the wrong size. Try another scale.');
        report({words:'Saving to Library…'});
        try {
          const copy=await saveToLibrary(blob,size);
          id=copy.id;
        } catch { toast('Library storage is full or unavailable. Download your result now.',{bad:true}); }
      }
      change({output:{blob,size,id}});
    },true);
  }
  const saveDraft=()=>void work('Saving draft…',async()=>{
    if(!file)return;
    const id=await savePictureDraft('upscale',draftId,file.name,history);
    setId(id); toast('Draft saved in this browser.');
  });
  const reopen=(saved:PictureHistory<Frame>,id?:string)=>{
    actions.reset(saved.present,saved);setId(id);fail('');
  };
  const importEarlier=()=>void work('Opening your previous draft…',async signal=>{
    const saved=await earlierDraft(signal);
    signal.throwIfAborted();
    reopen(saved);
    toast('Previous draft opened. Save a draft to keep a separate copy.');
  });
  function removeEarlier() {
    if (!window.confirm('Delete the previous draft from this browser? Saved copies will stay.')) return;
    void work('Removing previous draft…',async()=>{
      await del(earlierKey);
      showEarlier(false);
    });
  }
  const options: [string,Choice|undefined][]=[['Shape',model?.aspect],['Size',model?.resolution],['Length',model?.duration],
    ...(model?.extras.map(e=>[e.label,e] as [string,Choice]) ?? [])];
  const online=way==='model';
  const where:Frame['way']=kind==='video' && way==='here' ? 'model' : way;
  function selectModel(next:ModelSpec) {
    if (picked===next && !unavailable) return;
    if (next===builtIn) change({way:'here',model:undefined,choices:{},prompt:undefined});
    else change({way:'model',model:modelKey(next),choices:{},prompt:undefined});
  }
  const setupAction=online && (!model || needsSetup || model.partial);
  const block=!file ? 'Add a file first' : limit || (way==='here' && !info ? 'Checking your file…' :
    canPrompt && model?.promptRequired && !prompt.trim() ? 'Describe the details to keep first.' : undefined);
  const primary=online && !model ? 'Choose a model' : needsSetup ? 'Set up model' :
    online && model?.partial ? 'Reload settings' : way==='resize' ? 'Resize' : 'Enlarge';
  const attached:Media|undefined=file && sourceUrl ? {...file,url:sourceUrl,kind} : undefined;
  const savedId=output?.id && made.some(c=>c.id===output.id && c.status==='done' && c.assetId) ? output.id : undefined;
  const fitsLayers=output && kind==='image' && output.blob.size<=LIMIT && !resizeLimit('image',output.size);
  const expectedSeconds=way==='resize' && file?.size.seconds && speed!==1 ? file.size.seconds/speed : undefined;
  return <div className="page page-narrow upscale">
    <div className="page-head upscale-head">
      <div>
        <h1 className="display page-title">Enlarge a picture or clip</h1>
        <p>Make a larger copy, compare the detail and save the result.</p>
      </div>
      <fieldset disabled={!!busy}>
        <Segments label="Kind" value={kind} options={[['image','Picture'],['video','Clip']]} onChange={next=>{
          if (next!==kind) {actions.set(initial(next));setId(undefined);fail('');}
        }}/>
      </fieldset>
    </div>
    <div className="upscale-box">
      <div className="upscale-preview" inert={!!busy}>
        {output && outputUrl && attached ? kind==='image' ?
          <ComparePictures key={outputUrl} before={attached.url} after={outputUrl} size={output.size}/> :
          <CompareClips key={outputUrl} before={attached.url} after={outputUrl} duration={output.size.seconds!}/>
          : attached ? <MediaSlot accept={kind} label="Your file" value={attached} onChange={pick}/> :
          <div className="upscale-empty">
            <button type="button" className="upscale-example" onClick={example} disabled={!!busy}>
              {kind==='image' ? <img src="./reel/after-hours.jpg" alt=""/> : <video src="./reel/after-hours.mp4" poster="./reel/after-hours.jpg" muted playsInline preload="metadata"/>}
              <span>Use example {kind==='image'?'picture':'clip'}</span>
            </button>
            <MediaSlot accept={kind} label={kind==='image'?'Add a picture':'Add a clip'} hint="Drop a file or choose from Library" value={undefined} onChange={pick}/>
          </div>}
      </div>
      {busy && <div className="upscale-busy" role="status">
        <p>{busy.words}</p>{busy.at!==undefined && <progress value={busy.at} max={1}/>}
        {busy.stop && <Button onClick={()=>current.current?.abort()}>Stop</Button>}
      </div>}
    </div>
    {file && <div className="row between wrap upscale-info" aria-live="polite">
      <span>Original {dimensions(file.size)}{file.size.seconds ? ' · '+file.size.seconds.toFixed(2)+' s' : ''}
        {way==='here' && !output && info?.timing ? ' · '+info.timing : ''}</span>
      {output ? <strong>Result {dimensions(output.size)}{output.size.seconds ? ' · '+output.size.seconds.toFixed(2)+' s' : ''}</strong> :
        target && !limit ? <strong>Expected {dimensions(target)}{expectedSeconds ? ' · '+expectedSeconds.toFixed(2)+' s' : ''}</strong> : null}
    </div>}
    {output && <p className="small dim">Drag the divider to compare the original on the left with the result on the right.</p>}
    <fieldset className="upscale-bar" disabled={!!busy}>
      <Segments<Frame['way']> label="Where" value={where} options={kind==='image' ?
        [['here','In this browser'],['model','Other models'],['resize','Quick resize']] :
        [['model','With a model'],['resize','Quick resize']]} onChange={next=>{
          if (next==='model' && selection===linkedModel && !model) showModels(true);
          else if (next!==where) change({way:kind==='video' && next==='model' && !selection ? 'here' : next});
        }}/>
      {way!=='resize' && <Button size="small" aria-label={'Model: '+(picked?.name ?? 'none')} onClick={()=>showModels(true)}>
        {picked?.name ?? 'Choose model'} <ChevronDown size={14}/>
      </Button>}
      {!online && <>
        {way==='resize' && kind==='image' ? <Field label="Scale">
          <select className="input" value={resizeFactor} onChange={e=>change({pictureScale:Number(e.target.value)})}>
            {pictureFactors.map(n=><option value={n} key={n}>{n}×</option>)}
          </select>
        </Field> : <Segments label="How much" value={String(factor)} options={[['2','2×'],['4','4×']]} onChange={v=>{
          if (Number(v)!==factor) change({factor:Number(v) as Factor});
        }}/>}
        {kind==='video' && way==='resize' && <>
          <Field label="Video finish">
            <select className="input" value={finish} onChange={e=>change({finish:e.target.value as Frame['finish']})}>
              <option value="resize">Original frame rate</option>
              {['30','48','60','120'].map(rate=><option key={rate} value={rate}>Smooth · {rate} fps</option>)}
              <option value="hdr">HDR · 10-bit PQ</option>
            </select>
          </Field>
          <Field label="Playback speed">
            <select className="input" value={speed} onChange={e=>change({speed:Number(e.target.value) as Frame['speed']})}>
              <option value="1">Normal</option><option value="0.5">Half speed</option><option value="0.25">Quarter speed</option>
            </select>
          </Field>
        </>}
      </>}
      {online && <>
        {options.map(([label,option])=>option && <Field key={option.key} label={label}>
          <select className="input" value={value(option)} onChange={e=>change({choices:{...choices,[option.key]:e.target.value}})}>
            {option.values.map(v=><option key={v} value={v}>{option.labels?.[v] ?? v}</option>)}
          </select>
        </Field>)}
        {model?.sound && <label><input type="checkbox" checked={choices.sound!=='off'} onChange={e=>change({choices:{...choices,sound:e.target.checked?'on':'off'}})}/> Sound</label>}
        {model?.seed && <details><summary>Advanced</summary><Field label="Seed"><input className="input" placeholder="Random" inputMode="numeric" value={choices.seed ?? ''}
          onBlur={()=>{typing.current=undefined;}} onChange={e=>change({choices:{...choices,seed:e.target.value.replace(/\D/g,'').slice(0,9)}},'seed')}/></Field></details>}
        {canPrompt && <Field label={model?.promptRequired?'Details to keep':'Details to keep (optional)'}>
          <input className="input" value={prompt} maxLength={model?.promptMax} placeholder="Keep the stitching on the jacket sharp"
            onBlur={()=>{typing.current=undefined;}} onChange={e=>change({prompt:e.target.value},'prompt')}/>
        </Field>}
      </>}
      <span className="grow"/>
      {output ? <Button tone="lime" onClick={()=>save(output.blob,fileName('enlarged',output.blob.type))}><Download size={15}/>Download</Button> :
        <GenerateButton draft={{sending:!!busy}} blocked={setupAction ? undefined : block} onClick={()=>void start()}>{primary}</GenerateButton>}
    </fieldset>
    <ModelDialog open={modelPicker} onClose={()=>showModels(false)} draft={{model:picked,models:pickerModels,kind,choose:selectModel,automatic:()=>builtIn}}/>
    <div className="upscale-hints stack">
      {unavailable && !output && <p role="status">
        The requested model is unavailable. Choose another model or enlarge in this browser.
        {linkedProvider && !isOn(linkedProvider.id) && <> <Button size="small" tone="line" disabled={!!busy}
          onClick={()=>askForSource('Connect '+linkedProvider.name+' to refresh its list of models.',linkedProvider.id)}>
          Connect {linkedProvider.name}
        </Button></>}
      </p>}
      {way==='here' && !output && <p>
        {kind==='video' && 'Use an MP4 up to 60 seconds. Each frame is processed separately, so short clips finish faster. '}
        {info?.text ?? 'Checking the model and file…'}
        {info && !info.text && <Button disabled={!!busy} onClick={()=>refresh(n=>n+1)}>Retry</Button>}
      </p>}
      {online && !output && <p>{!provider ? 'The selected model is unavailable. Choose a model or reconnect its source.' :
        provider.local ? 'Requires '+provider.name+' with '+model?.name+' installed on your computer.' :
        request?.model.provider==='imagineart' ? <>
          {request.extras?.scale && <strong>{request.extras.scale}× · </strong>}
          {quote && <strong>{quote} · </strong>}
          ImagineArt receives your file after approval and charges for this enlargement.
          {featureById('rates') && <> <a href={to('rates')}><u>Compare rates</u></a></>}
          {needsSetup && provider.keyPage && <> · <a href={provider.keyPage} target="_blank" rel="noreferrer"><u>Get your API key</u></a></>}
        </> :
        'Requires your '+provider.name+' key. You review the upload before sending. The provider may charge for the job.'}
        {' '}<Button size="small" tone="line" disabled={!!busy} onClick={()=>askForSource('Connect a local service or your own key for enlargement.',model?.provider)}>
          {connected?'Manage source':'Connect a source'}
        </Button></p>}
      {way==='resize' && !output && <p>Uses the original pixels in this browser without downloading a model.
        {kind==='video' && (finish==='hdr' ? ' HDR conversion requires a compatible 10-bit encoder and player. Clipped highlights stay clipped.' :
          ' Short MP4 clips work best. Other formats use 30 frames per second as their input timing.')}
        {kind==='video' && speed!==1 && ' The soundtrack slows down with the clip, lowering its pitch.'}</p>}
      {file && !output && block && <p role="alert">{block}</p>}
      {issue && <p role="alert">{issue}</p>}
    </div>
    {output && !busy && <div className="row wrap upscale-result">
      {savedId ? <>
        <LinkButton href={to('assets',{open:savedId})} tone="line">View in Library</LinkButton>
        {fitsLayers && <LinkButton href={to('layers',{use:savedId})}>Open in Layers</LinkButton>}
        <LinkButton href={to('editor',{add:savedId})}>Open in Editing Room</LinkButton>
      </> : <Button onClick={copyResult}>Save a copy to Library</Button>}
    </div>}
    <div className="row wrap upscale-actions">
      <Button size="small" disabled={!actions.canUndo || !!busy} onClick={undo}>Undo</Button>
      <Button size="small" disabled={!actions.canRedo || !!busy} onClick={redo}>Redo</Button>
      {file && <Button size="small" disabled={!!busy} onClick={saveDraft}>{draftId?'Update draft':'Save draft'}</Button>}
      {file && <Button size="small" disabled={!!busy} onClick={()=>{actions.reset(initial(kind));setId(undefined);fail('');}}>Use another file</Button>}
    </div>
    {!file && !busy && <>
      <PictureDrafts<PictureHistory<Frame>> tool="upscale" labelOlder open={reopen}/>
      {hasEarlier && <div className="row wrap upscale-actions">
        <Button size="small" onClick={importEarlier}>Open previous draft</Button>
        <Button size="small" tone="plain" onClick={removeEarlier}>Delete previous draft</Button>
      </div>}
    </>}
    {made.length>0 && <section className="section"><div className="section-head"><h2>Enlarged</h2></div><Results list={made}/></section>}
  </div>;
}
