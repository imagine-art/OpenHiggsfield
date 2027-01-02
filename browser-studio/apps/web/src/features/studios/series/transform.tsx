import { sampleClip } from '../../../kit/reel.ts';
import { useEffect, useRef, useState } from 'react';
import { addCreation } from '@openhiggsfield/studio-core';
import { missing } from '@openhiggsfield/providers';
import { Button, Field, Range, Segments, toast } from '@openhiggsfield/ui';
import { lengthOfMedia } from '../../../kit/duration.ts';
import { fileName, save, type Media } from '../../../kit/media.ts';
import { MediaButton } from '../../../kit/media-pick.tsx';
import { go } from '../../../kit/router.ts';
import { useWorkspace } from './workspace.tsx';
import { useAsset } from './media.tsx';
import { move, type Artwork } from './script.ts';
import { generateMedia, useGenerator } from './generator.tsx';
import { inkPass, renderTransfer, openTransfer } from './ink.ts';
import { changes, clipProblem, compatible, looks, referenceLimit, startTransfer, transferProblem, transferPrompt,
  type Change, type Look, type Sound, type Transfer } from './transfer.ts';
import './style.css';
import './transform.css';

const examples=[
  ['amber-dunes','Desert glide'],['night-crossing','Night bus'],
  ['after-hours','Petrol station'],['ember-tide','Ocean sweep']
] as const;
const entry = (file:Media):Artwork=>{
  URL.revokeObjectURL(file.url);
  return {blob:file.blob,id:crypto.randomUUID(),name:file.name};
};
const input=({name,blob}:Artwork)=>({name,blob});

function Picture({file}:{file:Artwork}) {
  const url=useAsset(file.blob);
  return url && <img alt={file.name} src={url}/>;
}
function StyleOptions({doc,patch}:{doc:Transfer;patch:(next:Partial<Transfer>)=>void}) {
  return <div className="transfer-looks" role="group" aria-label="Choose a look">
    {(Object.keys(looks) as Look[]).map(id=><button type="button" key={id} onClick={()=>patch({look:id})}
      aria-pressed={doc.look===id}><span className={'swatch-'+id}/>{looks[id][0]}</button>)}
  </div>;
}

/** Sample the same frame the user paused on. A single WebGL surface is shared between style choices. */
function CompareClips({doc,open}:{doc:Transfer;open:()=>void}) {
  const source=useAsset(doc.clip?.blob);
  const output=useAsset(doc.result?.blob);
  const [problem,warn]=useState('');
  const [position,at]=useState(0);
  const player=useRef<HTMLVideoElement>(null);
  const canvas=useRef<HTMLCanvasElement>(null);
  const surface=useRef<Promise<Awaited<ReturnType<typeof inkPass>>>|undefined>(undefined);
  const local=doc.mode==='local' && !doc.result;
  useEffect(()=>()=>{
    void surface.current?.then(pass=>pass.dispose(),()=>{});
    surface.current=undefined;
  },[]);
  useEffect(()=>{
    const frame=canvas.current;
    const video=player.current;
    if (!frame || !video || !local || !video.videoWidth || !video.videoHeight) return;
    let here=true;
    const paint=async ()=>{
      const fx=await (surface.current ??= inkPass());
      if(!here) return;
      const scale=Math.min(480/Math.min(video.videoWidth,video.videoHeight),1280/Math.max(video.videoWidth,video.videoHeight));
      frame.width=Math.max(2,Math.round(scale*video.videoWidth));
      frame.height=Math.max(2,Math.round(scale*video.videoHeight));
      const g=frame.getContext('2d');
      if(!g)throw Error('Enable graphics acceleration to see a preview.');
      g.drawImage(video,0,0,frame.width,frame.height);
      fx.apply(g,doc);
      warn('');
    };
    void paint().catch(err=>{if(here)warn(err instanceof Error?err.message:'Could not preview this frame. Try another style.');});
    return ()=>{here=false;};
  },[source,position,local,doc.look,doc.level]);
  return <div className="stack transfer-comparison">
    {source && <div>
      <strong>Original {doc.example?'· Example':''}</strong>
      <video controls playsInline ref={player} aria-label="Original clip" src={source} onLoadedData={()=>at(n=>n+1)}
        onPause={()=>at(n=>n+1)} onSeeked={()=>at(n=>n+1)}/>
    </div>}
    {source && local && <div>
      <strong>{looks[doc.look][0]} · Pause the clip to compare a frame</strong>
      {problem && <p role="alert">{problem}</p>}
      <canvas ref={canvas} aria-label="Styled frame"/>
    </div>}
    {output && doc.result && <div>
      <strong>Result</strong>
      <video controls playsInline src={output} aria-label="Finished clip"/>
      <div className="row wrap">
        <Button tone="lime" onClick={()=>save(doc.result!.blob,fileName(doc.title,doc.result!.blob.type))}>Download video</Button>
        <Button onClick={open}>Open in Editing Room</Button>
        <a className="chip" href="#/assets">Library</a>
      </div>
    </div>}
  </div>;
}

export default function TransformStudio({anime}:{anime:boolean}) {
  const [progress,report]=useState<{note:string;fraction?:number}>();
  const [error,warn]=useState('');
  const controller=useRef<AbortController>(undefined);
  const workspace=useWorkspace(anime?'genkai':'genjutsu',()=>startTransfer(anime),!!progress);
  const {doc,edit,active,locked}=workspace;
  const patch=(data:Partial<Transfer>)=>{
    warn('');
    // A clip or a finished video can arrive after another tab changed the project.
    edit.change(now=>({...now,result:undefined,...data}));
  };
  const modelMode=doc.mode==='model';
  const tool=useGenerator({kind:'video',settings:doc.settings,change:settings=>patch({settings}),
    supports:model=>compatible(model,doc.change),initial:{duration:doc.clip?String(Math.round(doc.clip.seconds)):undefined}});
  const model=tool.model;
  const cap=referenceLimit(model,anime);
  const audio=useAsset(doc.recording?.blob);
  const request=tool.request(transferPrompt(doc),{
    video:doc.clip && input(doc.clip),
    ...(model?.slots.start?.required && model.slots.references && doc.references.length ?
      {start:input(doc.references[0]!),references:doc.references.slice(1).map(input)} :
      doc.references.length ? {references:doc.references.map(input)} : {}),
    ...(model?.sound && {sound:doc.sound==='generated'})
  });
  const issue=transferProblem(doc,model) ||
    (modelMode && request ? (doc.references.length>cap?'Remove extra pictures or choose a model with more room.':missing(request)) : '');
  useEffect(()=>()=>controller.current?.abort(),[]);
  useEffect(()=>warn(''),[active]);
  async function execute(work:(control:AbortController)=>Promise<void>) {
    if (controller.current) return;
    const control=controller.current=new AbortController();
    warn('');
    report({note:'Preparing the clip'});
    try { await work(control); }
    catch(err) {
      if (!control.signal.aborted) warn(err instanceof Error?err.message:'This did not finish. Try a smaller video or another look.');
    } finally { controller.current=undefined; report(undefined); }
  }
  async function loadClip(file:Artwork,signal:AbortSignal,example?:string) {
    const seconds=await lengthOfMedia(file.blob,'video');
    signal.throwIfAborted();
    const problem=clipProblem(seconds,anime);
    if (problem) throw Error(problem);
    patch({clip:{...file,seconds},example});
  }
  function chooseExample(id:string,title:string) {
    void execute(async ({signal})=>{
      const response=await fetch(sampleClip(id),{signal});
      if (!response.ok) throw Error('This example could not load. Reload or choose a video from your computer.');
      await loadClip({id,name:title+'.mp4',blob:await response.blob()},signal,id);
    });
  }
  function add(files:Media[]) {
    const selected=files.map(entry);
    if (selected.length+doc.references.length>cap) {
      warn('This model can take '+cap+' reference pictures in total. Choose fewer pictures.');
      return;
    }
    patch({references:[...doc.references,...selected]});
  }
  function render(){
    if (!doc.clip || issue) return;
    const clip=doc.clip;
    void execute(async ({signal})=>{
      const update=(note:string,fraction?:number)=>report({note,fraction});
      let source:Artwork=clip;
      if (modelMode) {
        if (!request || !tool.ready) throw Error('Connect a compatible video model first.');
        const generated=await generateMedia(request,signal,update);
        if (!generated) return;
        source=generated;
        if (doc.sound==='generated') {
          patch({result:source});
          return;
        }
      }
      const {blob,seconds,hasAudio}=await renderTransfer(doc,source.blob,signal,update);
      signal.throwIfAborted();
      update('Saving to Library');
      const result=await addCreation(blob,{kind:'video',from:'studios',prompt:doc.title,
        modelName:modelMode?'Restyled video · soundtrack':looks[doc.look][0],duration:String(seconds),
        ...(modelMode && {sourceIds:[source.id]})});
      patch({result:{id:result.id,name:doc.title,blob}});
      if (doc.sound==='source'&&!hasAudio) toast('The source has no readable audio track. The saved video is silent.');
    });
  }
  if (!active) return <div className="page">{locked && <p>Opening projects…</p>}{workspace.controls}</div>;
  return <div className="page series transform-studio">
    <div className="row wrap between series-head">
      <div><small>{anime?'ANIME VIDEO':'MOTION TRANSFER'}</small>
        <h1 className="display">{anime?'Illustrate a clip':'Change a moving subject'}</h1></div>
      <a className="chip" href={anime?'#/genjutsu':'#/genkai'}>{anime?'Transfer movement':'Try anime video'}</a>
    </div>
    <p>{anime?'Turn footage into moving illustrations and keep or replace its sound.':'Bring a clip and a reference picture to change a person, an object or a setting while keeping the motion.'}</p>
    {workspace.controls}
    <fieldset className="transfer-layout" disabled={locked}>
      <aside className="panel stack">
        <Field label="Project title"><input className="input" value={doc.title} onChange={e=>edit.set({...doc,title:e.target.value})}/></Field>
        <Segments label="How to edit" value={doc.mode} options={[[ 'local','Browser styles'],['model','With a model']]}
          onChange={mode=>{if(mode!==doc.mode)patch({mode,sound:mode==='local'&&doc.sound==='generated'?'source':doc.sound});}}/>
        <small>{anime?'Up to 44 seconds':'4 to 30 seconds'} · Use only media you have permission to edit.</small>
        <div className="row wrap">
          <MediaButton label="Choose a video" accept="video" onPick={([file])=>file && void execute(({signal})=>loadClip(entry(file),signal))}>
            {doc.clip?'Change clip':'Choose a video'}
          </MediaButton>
          {doc.clip && <><span className="cut">{doc.clip.name} · {doc.clip.seconds.toFixed(1)} s</span>
            <Button size="small" onClick={()=>patch({clip:undefined,example:undefined})}>Remove clip</Button></>}
        </div>
        {modelMode && !anime && <Field label="What changes"><select className="input" value={doc.change}
          onChange={e=>patch({change:e.target.value as Change,settings:{}})}>
          {Object.entries(changes).map(([id,label])=><option key={id} value={id}>{label}</option>)}
        </select></Field>}
        {(!modelMode || doc.change==='style') && <StyleOptions doc={doc} patch={patch}/>}
        {!modelMode ? <>
          <Range label="Style strength" min={1} max={100} value={doc.level} show={doc.level+'%'} onChange={level=>patch({level})}/>
          <Field label="Output size"><select className="input" value={doc.size} onChange={e=>patch({size:e.target.value==='480'?480:1080})}>
            <option value="480">480p</option><option value="1080">1080p</option>
          </select></Field>
          <small>Browser styles filter each frame on this device. To redraw the scene or use reference pictures, choose With a model.</small>
        </> : <>
          {tool.controls}
          {doc.change!=='style' && <Field label="Which subject"><input className="input" value={doc.target}
            placeholder="The dancer on the left" onChange={e=>patch({target:e.target.value})}/></Field>}
          {(cap>0 || doc.references.length>0) && <>
            <strong>Reference pictures · {doc.references.length} / {cap}</strong>
            {doc.references.map((file,i)=><div className="row wrap transfer-picture" key={file.id}>
              <Picture file={file}/><span>{i+1}</span>
              <Button size="small" disabled={!i} aria-label={'Move picture '+(i+1)+' earlier'} onClick={()=>patch({references:move(doc.references,i,-1)})}>←</Button>
              <Button size="small" disabled={i===doc.references.length-1} aria-label={'Move picture '+(i+1)+' later'} onClick={()=>patch({references:move(doc.references,i,1)})}>→</Button>
              <Button size="small" aria-label={'Remove picture '+(i+1)} onClick={()=>patch({references:doc.references.toSpliced(i,1)})}>Remove</Button>
            </div>)}
            {cap>doc.references.length && <MediaButton label="Add reference pictures" accept="image" many onPick={add}>Add pictures</MediaButton>}
          </>}
          <Field label="Extra direction"><textarea className="input" rows={3} value={doc.instruction}
            placeholder="Keep the red scarf and the moving reflections." onChange={e=>patch({instruction:e.target.value})}/></Field>
          <details><summary>Review instructions</summary><p>{transferPrompt(doc)}</p></details>
        </>}
        <Field label="Sound"><select className="input" value={doc.sound} onChange={e=>patch({sound:e.target.value as Sound})}>
          <option value="source">Keep original if readable</option>
          <option value="mute">Silent</option>
          <option value="replace">Use my recording</option>
          {modelMode && <option value="generated">Leave the model output unchanged</option>}
        </select></Field>
        {doc.sound==='replace' && <>
          <MediaButton label="Choose a recording" accept="audio" onPick={([file])=>file&&patch({recording:entry(file)})}>{doc.recording?'Replace recording':'Choose a recording'}</MediaButton>
          {audio && <audio controls src={audio}/>}
          <small>Starts at the beginning and ends with the video or recording, whichever comes first.</small>
        </>}
        {modelMode && doc.sound!=='generated' && <small>Sound changes are applied in your browser after generation. The original model output stays in Library.</small>}
        {issue && <small>{issue}</small>}
        {(!modelMode || tool.ready) && <Button tone="lime" disabled={!!issue} onClick={render}>{modelMode?'Generate video':'Render video'}</Button>}
      </aside>
      <div className="stack transfer-stage">
        <CompareClips doc={doc} open={()=>void execute(async ({signal})=>{
          const timeline=await openTransfer(doc,signal);
          if(!signal.aborted)go('editor/'+timeline.id);
        })}/>
        <h2>Camera motion examples</h2>
        <small>Use a scene from our studio to try a look. For a person or outfit, use your own footage.</small>
        <div className="transfer-samples">
          {examples.map(([id,title])=><button key={id} type="button" aria-pressed={doc.example===id} onClick={()=>chooseExample(id,title)}>
            <img src={'./reel/'+id+'.avif'} alt=""/><strong>{title}</strong></button>)}
        </div>
        {doc.example && <Button onClick={()=>patch({target:'',instruction:'',recording:undefined,references:[],settings:{},change:'style',sound:'source'})}>
          Keep only the clip and style
        </Button>}
      </div>
    </fieldset>
    {error && <p className="note" role="alert">{error}</p>}
    {progress && <div className="series-progress row wrap panel">
      <span role="status">{progress.note}</span><progress value={progress.fraction} max={1}/>
      <Button onClick={()=>controller.current?.abort()}>Stop</Button>
    </div>}
  </div>;
}
