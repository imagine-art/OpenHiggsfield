import { Button, Field, Segments, toast } from '@openhiggsfield/ui';
import type { GenerateRequest } from '@openhiggsfield/contracts';
import { useEffect, useRef, useState } from 'react';
import { go } from '../../../kit/router.ts';
import { exportTimeline } from '../../../kit/edit-renderer/transport.ts';
import { addTake, begin, episode, blankSeries, move, parseScript, part, replaceScene, selected, status,
  type Episode, type Part, type Series, type Tab } from './script.ts';
import { Cast, Fields, Preview, Settings } from './details.tsx';
import { renderScene, timeline } from './render.ts';
import './style.css';

import { Originals } from './shelf.tsx';
import { useWorkspace } from './workspace.tsx';
import { save } from '../../../kit/media.ts';
import { CreateScene } from './create-scene.tsx';
import { generateMedia } from './generator.tsx';
export default function SeriesStudio({vertical,script=false}:{vertical:boolean;script?:boolean}) {
  const scriptTool = script && !vertical;
  const key = vertical ? 'drama':scriptTool?'script':'anime';
  const fileInput = useRef<HTMLInputElement>(null);
  const [problem,explain] = useState('');
  const [progress,report] = useState<{label:string;fraction?:number}>();
  const job = useRef<AbortController>(undefined);
  const workspace=useWorkspace<Series>(key,()=>begin(vertical),!!progress,()=>blankSeries(vertical));
  const {doc:show,edit:{change:apply,replace},active,locked:busy} = workspace;
  const {tab:panel,...place}=show.view ?? {episode:0,scene:0,tab:script?'script':'scene'};
  const view = (episode:number,scene:number,tab:Tab='scene')=>({episode,scene,tab});
  // Another tab can remove the episode or scene that is selected here.
  const e = Math.min(place.episode,show.episodes.length-1), ep = show.episodes[e]!;
  const i = Math.min(place.scene,ep.scenes.length-1), scene = ep.scenes[i]!;
  const checked = ep.scenes.filter(s=>status(show,s)==='Ready').length;
  const draft = show.draft ?? show.script;
  const write = (draft:string)=>patch({draft});
  useEffect(()=>()=>job.current?.abort(),[]);
  useEffect(()=>{
    explain('');
    if (!active || !script) return;
    if (vertical && panel!=='script') replace({...show,view:view(e,i,'script')});
    if (panel==='script'||vertical) requestAnimationFrame(()=>{
      fileInput.current?.focus({preventScroll:true});
      fileInput.current?.scrollIntoView({block:'center'});
    });
  },[active,script]);
  function patch(data:Partial<Series>) { apply(now=>({ ...now,...data })); }
  function change(data:Partial<Episode>,index=i) { patch({ episodes:show.episodes.with(e,{...ep,...data}),view:view(e,index) }); }
  function edit(data:Partial<Part>) { apply(now=>replaceScene(now,ep,scene,data)); }
  function jump(next:number,at=0,tab:Tab='scene') { replace({...show,view:view(next,at,tab)});explain(''); }
  function importScript() {
    try {
      const parsed = parseScript(draft,show.sampleCast ? [] : show.cast);
      if (!confirm('Replace the episodes and their takes? Your shared cast and previously exported movies stay available.')) return;
      patch({...parsed,draft:undefined,sampleCast:false,title:parsed.title || show.title,view:view(0,0)});
      explain('');
    } catch (err) { explain((err as Error).message); }
  }
  async function chooseFile(file:File) {
    report({label:'Reading the script'});
    try {
      if(file.size>600000)throw Error('Choose a shorter script under 600 KB.');
      const text=await file.text();
      if(text.length>150000)throw Error('Import a shorter script of at most 150,000 characters.');
      write(text);explain('');
    } catch(err) { explain((err as Error).message); }
    finally { report(undefined); }
  }
  async function generate(request:GenerateRequest) {
    if (job.current) return;
    const control=job.current=new AbortController();
    explain('');report({label:'Preparing the background'});
    try {
      const file=await generateMedia(request,control.signal,label=>report({label}));
      if(file && !control.signal.aborted) edit({backdrop:file});
    } catch(err) {
      if (!control.signal.aborted) explain((err as Error).message);
    } finally {job.current=undefined;report(undefined);}
  }
  async function run(single:boolean) {
    if (job.current) return;
    const control = job.current = new AbortController();
    let working = show;
    // The project may have changed in another tab by the time a scene is ready.
    const look = (now:Series,id:string):Series=>{
      const at = now.episodes.findIndex(item=>item.id===ep.id);
      const scene = now.episodes[at]?.scenes.findIndex(item=>item.id===id) ?? -1;
      return scene<0 ? now : {...now,view:view(at,scene)};
    };
    explain('');
    try {
      for (const [n,row] of ep.scenes.entries()) {
        if (single ? n!==i : status(show,row)==='Ready') continue;
        apply(now=>look(now,row.id),false);
        const progress = (fraction:number)=>report({label:'Rendering scene '+(n+1)+' of '+ep.scenes.length,fraction});
        progress(0);
        let done:(now:Series)=>Series;
        try {
          const take = await renderScene(show,row,control.signal,progress);
          done = now=>addTake(now,ep,row,take);
        } catch (err) {
          if(control.signal.aborted) break;
          done = now=>replaceScene(now,ep,row,{error:(err as Error).message});
        }
        working = done(working);
        apply(now=>look(done(now),row.id));
        if (control.signal.aborted) break;
      }
      const failed = working.episodes[e]!.scenes.find(s=>s.error);
      if (failed) apply(now=>look(now,failed.id),false);
    } finally { job.current=undefined;report(undefined); }
  }
  async function finish(download:boolean) {
    if (job.current) return;
    const control = job.current = new AbortController();
    const progress = (fraction:number)=>report({label:download?'Exporting episode':'Preparing the timeline',fraction});
    explain(''); progress(0);
    try {
      const cut = await timeline(show,ep);
      control.signal.throwIfAborted();
      if (!download) { go('editor/'+cut.id); return; }
      await exportTimeline(cut,control.signal,progress);
      if(!control.signal.aborted)toast('Episode saved to Library. Use Reopen edit to adjust the cut or sound.');
    } catch (err) { if(!control.signal.aborted)explain((err as Error).message); }
    finally {job.current=undefined;report(undefined);}
  }
  if (!active) return <div className="page">{workspace.locked && <p>Opening episodes…</p>}{workspace.controls}</div>;
  return <div className="page series">
    <div className="series-head row between wrap">
      <div><small>{vertical?'SHORT DRAMA':'ANIME STUDIO'}</small><h1 className="display">{scriptTool?'Script to video':'Original Series'}</h1></div>
      <a href={vertical?'#/short-drama':'#/anime-studio'}>Build a shot list →</a>
    </div>
    <p className="dim">{scriptTool?'Paste or open a script, review its scenes and export a video with pictures and dialogue.':'Turn your story into episodes with a shared cast, moving scenes and recordings.'}</p>
    {show.sampleCast && <small className="dim">You’re editing an example. Start a new project for a blank page.</small>}
    {workspace.controls}
    {!vertical && !scriptTool && <Originals create={next=>{
      if (workspace.canOpen) workspace.start(next);
      else toast('Wait for the current project to finish saving before starting another.');
    }}/>}
    <fieldset disabled={busy} className={'series-grid'+(panel==='script'?' series-import':'')}>
      <aside className="series-tree panel stack">
        <Field label="Series name"><input className="input" value={show.title} onChange={event=>patch({title:event.target.value})}/></Field>
        <Field label="Episode"><select className="input" value={e} onChange={event=>jump(+event.target.value)}>
          {show.episodes.map((item,n)=><option key={item.id} value={n}>{n+1} · {item.title}</option>)}
        </select></Field>
        <div className="row wrap">
          <Button size="small" onClick={()=>{patch({episodes:[...show.episodes,episode()],view:view(show.episodes.length,0)});}}>Add episode</Button>
          <Button size="small" disabled={!e} onClick={()=>{patch({episodes:move(show.episodes,e,-1),view:view(e-1,i)});}}>Earlier</Button>
          <Button size="small" disabled={e===show.episodes.length-1} onClick={()=>{patch({episodes:move(show.episodes,e,1),view:view(e+1,i)});}}>Later</Button>
        </div>
        <Field label="Episode title"><input className="input" value={ep.title} onChange={event=>change({title:event.target.value})}/></Field>
        <div className="row between wrap"><strong>Scenes</strong><small>{checked} of {ep.scenes.length} ready</small></div>
        <div className="series-scenes">
          {ep.scenes.map((s,n)=><button key={s.id} aria-label={'Scene '+(n+1)} aria-pressed={s===scene} onClick={()=>jump(e,n)}>
            <strong className="cut">{n+1} · {s.title}</strong>
            <small>{s.seconds} s　{status(show,s)}</small></button>)}
        </div>
        <div className="row wrap">
          <Button size="small" onClick={()=>{change({scenes:[...ep.scenes,part()]},ep.scenes.length);}}>Add scene</Button>
          <Button size="small" disabled={show.episodes.length===1} onClick={()=>{
            if(confirm('Remove this episode and its takes?')) { patch({episodes:show.episodes.toSpliced(e,1),view:view(Math.max(0,e-1),0)}); }
          }}>Remove episode</Button>
        </div>
      </aside>
      <div className="series-player stack">
        <Preview key={scene.id+scene.takes.length} show={show} scene={scene} choose={chosen=>edit({chosen})}/>
        {scene.error && <p role="alert">{scene.error}</p>}
        <div className="row wrap">
          <Button tone="lime" onClick={()=>void run(true)}>{scene.error?'Retry scene':selected(show,scene)?'New take':'Render scene'}</Button>
          <Button disabled={checked===ep.scenes.length} onClick={()=>void run(false)}>Render pending</Button>
        </div>
        <div className="row wrap">
          <Button disabled={checked!==ep.scenes.length} onClick={()=>void finish(true)}>Export episode</Button>
          <Button disabled={checked!==ep.scenes.length} onClick={()=>void finish(false)}>Open in Editing Room</Button>
        </div>
        <small className="dim">Drafts and takes stay in this browser. Download takes or export an episode before clearing site data.</small>
      </div>
      <div className="series-details panel stack">
        <Segments label="Series editor" value={panel} onChange={v=>jump(e,i,v)} options={[[ 'scene','Scene'],['cast','Cast'],['script','Script'],['style','Style']]}/>
        {panel==='scene' && <>
          <div className="row wrap">
            <Button size="small" disabled={!i} onClick={()=>{change({scenes:move(ep.scenes,i,-1)},i-1);}}>Move up</Button>
            <Button size="small" disabled={i===ep.scenes.length-1} onClick={()=>{change({scenes:move(ep.scenes,i,1)},i+1);}}>Move down</Button>
            <Button size="small" disabled={ep.scenes.length===1} onClick={()=>{
              if (confirm('Remove this scene and its takes?')) { change({scenes:ep.scenes.toSpliced(i,1)},Math.max(0,i-1)); }
            }}>Remove scene</Button>
          </div>
          <Fields show={show} scene={scene} patch={edit}/>
          <CreateScene key={scene.id} show={show} scene={scene} patch={edit} make={request=>void generate(request)}/>
        </>}
        {panel==='cast' && <Cast show={show} set={cast=>patch({cast,sampleCast:false})}/>}
        {panel==='style' && <Settings show={show} patch={patch}/>}
        {panel==='script' && <>
          <p className="dim">Import Fountain or plain text. A # section opens an episode. Start scenes with INT. or EXT. and put character names on a separate line above the dialogue. Separate paragraphs become scenes in plain text.</p>
          <Field label="Open script"><input ref={fileInput} type="file" accept=".txt,.fountain,text/plain" onChange={event=>{
            const file=event.target.files?.[0]; if(file)void chooseFile(file);event.target.value='';
          }}/></Field>
          <Field label="Source script"><textarea className="input" rows={14} maxLength={150000} value={draft} onChange={event=>write(event.target.value)}/></Field>
          <small className="dim">Import replaces all episodes. Later edits in Scene and Cast leave this source unchanged.</small>
          <div className="row wrap">
            <Button tone="lime" onClick={importScript}>Import episodes</Button>
            <Button onClick={()=>write(begin(vertical).script)}>Load example script</Button>
            <Button disabled={!draft.trim()} onClick={()=>save(new Blob([draft],{type:'text/plain'}),'script.fountain')}>Download script</Button>
          </div>
        </>}
        {problem && <p role="alert">{problem}</p>}
      </div>
    </fieldset>
    {progress && <div className="series-progress panel row wrap">
      <span role="status">{progress.label}</span><progress value={progress.fraction} max={1}/>
      {job.current && <Button onClick={()=>job.current?.abort()}>Stop</Button>}
    </div>}
  </div>;
}
