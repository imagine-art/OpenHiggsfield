import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { addClip, addCreation, newEdit, previewAsset, saveAnimatic } from '@openhiggsfield/studio-core';
import { MediaButton } from '../../kit/media-pick.tsx';
import { save, type Media } from '../../kit/media.ts';
import { lengthOfMedia } from '../../kit/duration.ts';
import { go, to } from '../../kit/router.ts';
import { useCreativeDraft } from '../../kit/creative-draft.ts';
import { exportTimeline } from '../../kit/edit-renderer/transport.ts';
import { EffectPass } from '../../kit/edit-renderer/effects.ts';
import { applyLook, looks, type Look } from './looks.ts';
import './look-studio.css';

function LookPreview({look}:{look:Look}) {
  const example=useRef<HTMLImageElement>(null);
  const result=useRef<HTMLCanvasElement>(null);
  const [state,show]=useState<'drawing'|'ready'|'error'>('drawing');
  useEffect(()=>{
    const image=example.current;
    const target=result.current;
    if(!target||!image)return;
    let active=true;
    const fx=new EffectPass();
    const draw=async()=>{
      try{
        await Promise.all([image.decode(),fx.prepare()]);
        if(!active)return;
        const g=target.getContext('2d');
        if(!g)throw new Error('Canvas unavailable');
        target.width=image.naturalWidth;
        target.height=image.naturalHeight;
        g.drawImage(image,0,0);
        fx.paint(g,applyLook(look,1,85),.5);
        show('ready');
      }catch{if(active)show('error');}
    };
    void draw();
    return ()=>{active=false;fx.dispose();};
  },[look]);
  return <section className="look-cover" data-look={look.id}>
    <h1>{look.title}</h1>
    <p>Preview this look on a still or video.</p>
    <a href={to('effects/looks/'+look.id,{view:'edit'})}>Use look</a>
    <div className="look-samples">
      <figure><img src="./reel/amber-dunes.jpg" ref={example} alt="Original desert illustration"/><figcaption>Original</figcaption></figure>
      <figure>
        <canvas ref={result} hidden={state!=='ready'} aria-label="Styled illustration"/>
        {state==='ready'?<figcaption>Strength 85%</figcaption>:state==='drawing'?<p role="status">Drawing preview…</p>:<p role="alert">Preview unavailable. Check that WebGL is enabled and reload.</p>}
      </figure>
    </div>
  </section>;
}

const firstLook = looks[0]!;
export function LookStudio({id,editing,source,direct}:{id?:string;editing?:boolean;source?:Media;direct?:boolean}) {
  const draft=useCreativeDraft('look-studio', {lookId:id ?? firstLook.id,amount:85,position:50,seconds:3});
  const {file:media,fields:{amount,position,seconds,lookId}}=draft;
  const canvas=useRef<HTMLCanvasElement>(null);
  const [working,wait]=useState('');
  const [error,report]=useState('');
  const [painted,ready]=useState(false);
  const [progress,update]=useState<number>();
  const [notice,tell]=useState('');
  const stop=useRef<AbortController|undefined>(undefined);
  const look=looks.find(l=>l.id===lookId) ?? firstLook;
  const [message,note]=useState('');
  const busy=Boolean(working)||draft.busy;
  const tookSource=useRef(false);
  const started=useRef(false);
  useLayoutEffect(()=>{ if(media)started.current=true; },[media]);
  useEffect(()=>{
    if (source && !tookSource.current) {
      tookSource.current=true;
      draft.change({},undefined,{blob:source.blob,name:source.name});
    }
  },[source]);
  useLayoutEffect(()=>{
    const selected=looks.find(l=>l.id===id) ?? firstLook;
    if (selected.id!==lookId) draft.change({lookId:selected.id});
  },[id]);
  function syncAddress(fields:{lookId:string}|undefined) {
    if (fields && fields.lookId!==look.id) {
      if (direct) go('effects/use',{look:fields.lookId});
      else go('effects/looks/'+fields.lookId,{view:'edit'});
    }
  }
  useEffect(()=>{
    function shortcut(e:KeyboardEvent) {
      if (!started.current || busy || !(e.metaKey||e.ctrlKey) || document.querySelector('dialog[open]'))return;
      const key=e.key.toLowerCase();
      if(key!=='z'&&key!=='y')return;
      e.preventDefault();
      syncAddress(key==='y'||e.shiftKey?draft.redo():draft.undo());
    }
    window.addEventListener('keydown',shortcut);
    return ()=>window.removeEventListener('keydown',shortcut);
  });
  const sampleTime=position/100;
  const pass=useRef<EffectPass|undefined>(undefined);
  useEffect(()=>()=>{
    stop.current?.abort();
    pass.current?.dispose();
    pass.current=undefined;
  },[]);

  // Block timeline handoff before the browser paints a newly selected time
  // or look. A delayed seek must never let the previous frame pass as ready.
  useLayoutEffect(()=>{
    const target=canvas.current;
    ready(false);note('');tell('');report('');
    if(!media||!target)return;
    const context=target.getContext('2d');
    if(!context) {note('This browser cannot show a preview. Try a different browser.');return;}
    const url=URL.createObjectURL(media.blob);
    let gone=false;
    let source: HTMLVideoElement|HTMLImageElement|undefined;
    let timeout:number|undefined;
    function load(){
      return new Promise<HTMLVideoElement|HTMLImageElement>((resolve,reject)=>{
        const failed=()=>reject(new Error('Cannot open this media. Choose another picture or clip.'));
        timeout=window.setTimeout(failed,15000);
        if(media!.blob.type.startsWith('video/')){
          const player=document.createElement('video');
          source=player;
          player.onerror=failed;
          player.muted=true;
          player.onloadedmetadata=()=>{
            if(!Number.isFinite(player.duration)||player.duration<0.2){failed();return;}
            player.currentTime=Math.min(player.duration-0.03,sampleTime*player.duration);
          };
          player.onseeked=()=>resolve(player);
          player.src=url;
        }else {
          const image=new Image();
          source=image;
          image.onload=()=>resolve(image);
          image.onerror=failed;
          image.src=url;
        }
      });
    }
    delete target.dataset.frame;
    const timer=window.setTimeout(()=>{
      void (async()=>{
        try {
          const frame=await load().finally(()=>window.clearTimeout(timeout));
          if(gone)return;
          const w=frame instanceof HTMLVideoElement?frame.videoWidth:frame.naturalWidth;
          const h=frame instanceof HTMLVideoElement?frame.videoHeight:frame.naturalHeight;
          if(!w||!h)throw Error('This file has no visible frame. Choose another file.');
          const scale=Math.min(1,960/Math.max(w,h));
          target.width=Math.max(1,Math.round(w*scale));
          target.height=Math.max(1,Math.round(h*scale));
          context.drawImage(frame,0,0,target.width,target.height);
          const fx=pass.current??=new EffectPass();
          await fx.prepare().catch(()=>{throw Error('Enable graphics acceleration in your browser, then try again.');});
          if(gone)return;
          fx.paint(context,applyLook(look,1,amount),sampleTime);
          target.dataset.frame=look.id+'/'+position+'/'+amount;
          ready(true);
        }catch(e){if(!gone)note(e instanceof Error?e.message:'Preview needs WebGL. Try a compatible browser.');}
      })();
    },65);
    return ()=>{gone=true;URL.revokeObjectURL(url);window.clearTimeout(timeout);window.clearTimeout(timer);if(source instanceof HTMLVideoElement){source.pause();source.removeAttribute('src');source.load();}};
  },[media,amount,sampleTime,position,look]);

  function pick(items:Media[]) {
    const item=items[0];
    if (item && !busy) draft.change({},undefined,{blob:item.blob,name:item.name});
    for (const file of items) URL.revokeObjectURL(file.url);
  }
  async function example() {
    wait('Opening example…');report('');
    try {
      const response=await fetch('./reel/amber-dunes.jpg');
      if (!response.ok) throw Error();
      draft.change({},undefined,{blob:await response.blob(),name:'Desert example'});
    } catch {report('The example could not open. Add your own picture or reload the page.');}
    finally { wait(''); }
  }
  async function create(action:'editor'|'movie'|'picture') {
    const file=media;
    const box=canvas.current;
    if(!file||!painted||busy||!box)return;
    const controller=new AbortController();
    stop.current=controller;
    const {signal}=controller;
    wait(action==='movie'?'Preparing video…':'Saving…');report('');tell('');
    try {
      if (action==='picture') {
        const frame=await new Promise<Blob>((resolve,reject)=>box.toBlob(blob=>blob?resolve(blob):reject(Error('The preview could not be saved. Try a smaller picture.')),'image/png'));
        signal.throwIfAborted();
        await addCreation(frame,{kind:'image',prompt:look.title+' on '+file.name,from:'effects/looks',modelName:'Mix a look'});
        save(frame,look.id+'.png');
        tell('Preview frame saved to Library.');
        return;
      }
      const ratio=box.width/box.height;
      if (ratio>4 || ratio<.25) throw Error('This frame is too wide or tall for the timeline. Crop it first or save a preview frame.');
      const still=file.blob.type.startsWith('image/');
      const full=still?60:await lengthOfMedia(file.blob,'video');
      signal.throwIfAborted();
      const length=still?seconds:full;
      const moments=applyLook(look,length,amount);
      const temporary=previewAsset(file.blob);
      try {
        const edit=addClip(newEdit(look.title),{kind:still?'image':'video',name:file.name,assetId:temporary.id,full,length});
        const aspect=ratio===1?'1:1':ratio===16/9?'16:9':ratio===9/16?'9:16':box.width+':'+box.height;
        const timeline={...edit,aspect,moments};
        if (action==='editor') {
          const saved=await saveAnimatic(timeline);
          if (!signal.aborted)go('editor/'+saved.id,{tool:'moments'});
        } else {
          await exportTimeline(timeline,signal,update,saveAnimatic);
          tell(signal.aborted?'Export stopped.':'Video saved to Library with its editable timeline.');
        }
      } finally { temporary.release(); }
    } catch(e) {
      if (signal.aborted)tell('Export stopped.');
      else report(e instanceof Error?e.message:'Could not save this file. Check browser storage and retry.');
    } finally { stop.current=undefined;wait('');update(undefined); }
  }
  if(!started.current && !media && !editing && id===look.id)return <LookPreview key={id} look={look}/>;
  return <section className="look-studio" aria-busy={busy}>
    <header><a href={to('effects')}>Effects</a><h1>Mix a look</h1>
      <p>Give a picture or clip a new look, then save a frame or a video right here. No key needed.</p></header>
    <div className="look-grid">
      <fieldset className="look-strip" disabled={busy}>
        <h2>{look.title}</h2>
        <div className="row wrap">
          <MediaButton accept="image" label="Add picture" onPick={pick}>Add picture</MediaButton>
          <MediaButton accept="video" label="Add clip" onPick={pick}>Add clip</MediaButton>
        </div>
        {!media && <button className="chip" onClick={()=>void example()}>Try the desert example</button>}
        {media && <div className="row wrap"><span className="small cut">{media.name}</span>
          <button className="chip" onClick={()=>draft.change({},undefined,null)}>Remove file</button></div>}
        <div className="row wrap">
          <button className="chip" disabled={!draft.canUndo} onClick={()=>syncAddress(draft.undo())}>Undo</button>
          <button className="chip" disabled={!draft.canRedo} onClick={()=>syncAddress(draft.redo())}>Redo</button>
          <button className="chip" disabled={!painted} onClick={()=>void draft.save()}>Save draft</button>
          <button className="chip" onClick={()=>void draft.reopen().then(syncAddress)}>Reopen draft</button>
        </div>
        {draft.message&&<p className="dim" aria-live="polite">{draft.message}</p>}
        {draft.error&&<p role="alert">{draft.error}</p>}
        <label>Strength · {amount}%<input type="range" min="1" max="100" value={amount} onChange={e=>draft.change({amount:+e.target.value},'strength')}/></label>
        <label>Preview time · {position}%<input type="range" min="1" max="99" value={position} onChange={e=>draft.change({position:+e.target.value},'time')}/></label>
        {media?.blob.type.startsWith('image/') && <label>Clip length · {seconds} s<input type="range" min="1" max="12" value={seconds} onChange={e=>draft.change({seconds:+e.target.value},'length')}/></label>}
        <details><summary>Advanced</summary><p className="dim">{Object.entries(look.steps).filter(([,n])=>n!==0).map(([key,n])=>key+' '+Math.round(n*amount/100)).join(' · ')}</p></details>
        <button className="btn btn-lime" disabled={!painted||busy} onClick={()=>void create('editor')}>Open on timeline</button>
        <div className="row wrap">
          <button className="chip" disabled={!painted||busy} onClick={()=>void create('movie')}>Export video</button>
          <button className="chip" disabled={!painted||busy} onClick={()=>void create('picture')}>Save preview frame</button>
        </div>
        {(error||message)&&<p role="alert">{error||message}</p>}
        {notice&&<p aria-live="polite">{notice} <a href="#/assets">Open Library</a></p>}
      </fieldset>
      <div className="look-display">
        <canvas hidden={!media} aria-label="Look preview" ref={canvas}/>
        {!media && <p>Select a picture or clip to preview the effect here.</p>}
        {media && !painted && !message && <p role="status">Preparing preview…</p>}
        {working&&<div className="look-progress" role="status">
          {progress===undefined?working:'Exporting '+Math.round(progress*100)+'%'}
          {working==='Preparing video…'&&<button className="chip" onClick={()=>stop.current?.abort()}>Cancel export</button>}
        </div>}
      </div>
    </div>
    <nav aria-label="Available looks" inert={busy}>{looks.map(item=><a href={direct?to('effects/use',{look:item.id}):to('effects/looks/'+item.id)}
      aria-current={item===look?'page':undefined} key={item.id}>{item.title}</a>)}</nav>
  </section>;
}
