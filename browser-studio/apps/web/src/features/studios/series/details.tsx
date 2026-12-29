import { useAsset, LocationPreview, PropPreview, SceneMedia } from './media.tsx';
import { MOODS, WORLDS, type WorldId } from '@openhiggsfield/scenes';
import { Button, Field, Range, Segments, toast } from '@openhiggsfield/ui';
import { useRef, useState } from 'react';
import { MediaButton } from '../../../kit/media-pick.tsx';
import { fileName, save } from '../../../kit/media.ts';
import { Art } from '../../../kit/scene.tsx';
import { STAGE_MOVES } from '@openhiggsfield/studio-core';
import { member, selected, type Member, type Part, type Series } from './script.ts';

function Portrait({ person, patch }: { person:Member; patch:(fields:Partial<Member>)=>void }) {
  const url = useAsset(person.reference?.blob);
  return <div className="series-person">
    <div className="stack">
      {url ? <img className="series-portrait" alt={person.name+' reference'} src={url}/> : <span className="series-portrait">{person.name.slice(0,1)}</span>}
      <MediaButton accept="image" label={'Portrait for '+person.name} onPick={files=>{
        const file=files[0]!;
        patch({ reference:{id:crypto.randomUUID(),name:file.name,blob:file.blob} });
        URL.revokeObjectURL(file.url);
      }}>{url?'Replace':'Add photo'}</MediaButton>
      {url && <Button size="small" onClick={()=>patch({reference:undefined})}>Remove</Button>}
    </div>
    <div className="stack">
      <Field label="Cast name"><input className="input" value={person.name} onChange={e=>patch({name:e.target.value})}/></Field>
      <Field label="Continuity notes"><textarea className="input" rows={3} value={person.notes} onChange={e=>patch({notes:e.target.value})}/></Field>
    </div>
  </div>;
}
export function Cast({show,set}:{show:Series;set:(cast:Member[])=>void}) {
  return <>
    <p className="dim">Names and dialogue portraits follow each role across episodes. Notes are private. Use photos you have permission to include.</p>
    {show.cast.map((person,i)=><Portrait key={person.id} person={person} patch={patch=>set(show.cast.with(i,{...person,...patch}))}/>)}
    <Button onClick={()=>set([...show.cast,member('Role '+(show.cast.length+1))])}>Add character</Button>
  </>;
}
export function Settings({ show, patch }: { show:Series; patch:(fields:Partial<Series>)=>void }) {
  return <div className="stack">
    <Segments label="Take format" value={show.output} options={[[ 'video','Video'],['image','Still']]} onChange={output=>patch({output})}/>
    <Segments label="Series shape" value={show.aspect} options={[[ '16:9','16:9'],['9:16','9:16']]} onChange={aspect=>patch({aspect})}/>
    <Field label="Picture size"><select className="input" value={show.quality} onChange={e=>patch({quality:+e.target.value})}>
      <option value={480}>480p</option><option value={1080}>1080p</option>
    </select></Field>
    <Field label="Color palette"><select className="input" value={show.mood} onChange={e=>patch({mood:e.target.value})}>
      <option value="">Auto</option>{MOODS.map(m=><option key={m.id} value={m.id}>{m.name}</option>)}
    </select></Field>
    <Range label="Tempo" min={.25} max={2} step={.05} value={show.pace} show={show.pace+'×'} onChange={pace=>patch({pace})}/>
    <p className="dim small">The size applies to individual takes. Editing Room builds a 1080p episode. Older takes stay available for download when you change settings.</p>
  </div>;
}

export function Fields({ scene, show, patch }:{scene:Part;show:Series;patch:(data:Partial<Part>)=>void}) {
  const update = (i:number, data:Partial<Part['lines'][number]>) => patch({lines:scene.lines.with(i,{...scene.lines[i]!,...data})});
  return <>
    <Field label="Scene heading"><input className="input" value={scene.title} onChange={e=>patch({title:e.target.value})}/></Field>
    <Field label="Action"><textarea className="input" rows={3} value={scene.action} onChange={e=>patch({action:e.target.value})}/></Field>
    {!scene.backdrop && <div className="series-pair">
      <Field label="Location"><select className="input" value={scene.world} onChange={e=>patch({world:e.target.value as WorldId | ''})}>
        <option value="">Auto</option>{Object.keys(WORLDS).map(w=><option key={w} value={w}>{w[0]!.toUpperCase()+w.slice(1)}</option>)}
      </select></Field>
      <Field label="Camera"><select className="input" value={scene.move} onChange={e=>patch({move:e.target.value})}>
        {STAGE_MOVES.map(({id,name})=><option key={id} value={id}>{name}</option>)}
      </select></Field>
    </div>}
    <Range label="Scene length" min={3} max={45} value={scene.seconds} show={scene.seconds+' s'} onChange={seconds=>patch({seconds})}/>
    <SceneMedia show={show} scene={scene} patch={patch}/>
    {scene.lines.map((line,i)=><div key={i} className="series-line stack">
      <div className="row between">
        <select aria-label={'Speaker '+(i+1)} className="input" value={line.role} onChange={e=>update(i,{ role:e.target.value })}>
          <option value="">Narration</option>{show.cast.map(m=><option key={m.id} value={m.id}>{m.name}</option>)}
        </select>
        <Button size="small" aria-label={'Delete line '+(i+1)} onClick={()=>patch({lines:scene.lines.toSpliced(i,1)})}>Delete</Button>
      </div>
      <Field label={'Dialogue '+(i+1)}><textarea className="input" rows={2} dir="auto" value={line.text} onChange={e=>update(i,{text:e.target.value})}/></Field>
    </div>)}
    <Button onClick={()=>patch({lines:[...scene.lines,{role:show.cast[0]?.id ?? '',text:''}]})}>Add line</Button>
    <small className="dim">Lines share the scene time. With no dialogue the action appears as a caption.</small>
  </>;
}

export function Preview({show,scene,choose}:{show:Series;scene:Part;choose:(id:string)=>void}) {
  const current=selected(show,scene);
  const [view,browse]=useState<string>();
  const take=scene.takes.find(t=>t.id===view) ?? current;
  const url=useAsset(take?.file);
  const player=useRef<HTMLVideoElement>(null);
  const [playing,play]=useState(false);
  const [duration,measure]=useState(0);
  const [at,seek]=useState(0);
  function toggle() {
    const video=player.current;
    if (!video) return;
    if (video.paused) void video.play().catch(()=>toast('This take could not play. Download it to view in a video player.'));
    else video.pause();
  }
  return <>
    <div className={"series-frame"+(scene.backdrop&&!take?" series-backdrop":"")} style={{aspectRatio:show.aspect==='9:16'?'9/16':'16/9'}}>
      {take && url ? take.file.type.startsWith('video/') ? <video ref={player} playsInline src={url} aria-label="Scene take"
        onLoadedMetadata={e=>{measure(e.currentTarget.duration);seek(0);play(false);}}
        onClick={toggle} onPlay={()=>play(true)} onPause={e=>{play(false);seek(e.currentTarget.currentTime);}} onTimeUpdate={e=>seek(e.currentTarget.currentTime)}/> :
        <img src={url} alt="Scene take"/> :
        scene.backdrop ? <LocationPreview scene={scene}/> : <Art name={scene.title} about={scene.action} scene={{world:scene.world||undefined,mood:show.mood||undefined}} move={scene.move}/>}
      {!take && <PropPreview scene={scene}/>}
    </div>
    {take?.file.type.startsWith('video/') && <div className="row series-transport">
      <Button size="small" onClick={toggle}>{playing?'Pause take':'Play take'}</Button>
      <input type="range" aria-label="Take position" min={0} max={duration} step={1/24} value={at} onChange={e=>{
        if (player.current) { player.current.currentTime=+e.target.value;seek(+e.target.value); }
      }}/>
      <small>{at.toFixed(1)} / {duration.toFixed(1)}s</small>
    </div>}
    <div className="row between wrap">
      <small className="dim">{!take ? 'Location preview' : take===current ? 'Selected take' : 'Previous take'}</small>
      {take && <Button size="small" onClick={()=>save(take.file,fileName(scene.title,take.file.type))}>Download take</Button>}
    </div>
    {!!scene.takes.length && <div className="row wrap">
      {scene.takes.map((item,i)=><button type="button" className="chip" key={item.id} aria-pressed={item===take}
        onClick={()=>{browse(item.id); if (item.key===current?.key) choose(item.id);}}>Take {i+1}</button>)}
      {take && take!==current && <Button size="small" onClick={()=>browse(undefined)}>Back to scene</Button>}
    </div>}
  </>;
}
