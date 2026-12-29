import type { ModelSpec } from '@openhiggsfield/contracts';
import { browserSpeech, providerById } from '@openhiggsfield/providers';
import { MOODS, WORLDS, type WorldId } from '@openhiggsfield/scenes';
import { Button, Field, Range, Segments } from '@openhiggsfield/ui';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { FramingControls, paintFramed } from '../../../kit/framing.tsx';
import { MediaButton } from '../../../kit/media-pick.tsx';
import type { Media } from '../../../kit/media.ts';
import { askForSource, isOn } from '../../../kit/studio.ts';
import { drawFrame, Pictures } from '../../../kit/edit-renderer/film.ts';
import { playTimeline } from '../../../kit/edit-renderer/transport.ts';
import { ratioOf } from '../../../kit/local.ts';
import { compose, duration, framingOf, hasPicture, hasVoice, localVoice, type Episode, type Scene } from './plan.ts';
import { key } from './render.ts';

export function useLink(file?:Blob){
  const [link,set]=useState<{file:Blob;url:string}>();
  useEffect(()=>{
    if(!file){set(undefined);return;}
    const url=URL.createObjectURL(file);
    set({file,url});
    return ()=>URL.revokeObjectURL(url);
  },[file]);
  return link&&link.file===file?link.url:'';
}

export function AudioPlayer({file,label,volume=1}:{file:Blob;label:string;volume?:number}) {
  const link=useLink(file);
  const audio=useRef<HTMLAudioElement>(null);
  useEffect(()=>{if(audio.current)audio.current.volume=volume;},[link,volume]);
  return link?<audio ref={audio} controls aria-label={label} src={link}/>:null;
}

type Update=(patch:Partial<Episode>,group?:string)=>void;
export function Models({episode:ep,update,images,voices}:{episode:Episode;update:Update;images:ModelSpec[];voices:ModelSpec[]}) {
  const selected=voices.find(m=>key(m)===ep.narrator);
  const art=images.find(m=>key(m)===ep.illustrator);
  const option=(m:ModelSpec)=><option key={key(m)} value={key(m)}>{m.name} · {providerById(m.provider)?.name}</option>;
  return <>
    <Segments label="Video shape" value={ep.aspect} options={['9:16','16:9','1:1'].map(s=>[s,s])} onChange={aspect=>update({aspect})}/>
    <Field label="Pictures"><select className="input" value={ep.illustrator} onChange={event=>update({illustrator:event.target.value})}>
      <option value="stage">Built-in scenery</option>
      {!art&&ep.illustrator!=='stage'&&<option value={ep.illustrator}>Reconnect picture model</option>}
      {images.map(option)}
    </select></Field>
    {ep.illustrator==='stage'?<>
      <Field label="Lighting"><select className="input" value={ep.palette} onChange={event=>update({palette:event.target.value})}>
        {MOODS.map(m=><option key={m.id} value={m.id}>{m.name}</option>)}
      </select></Field>
      <small>3D stills drawn here. Pick a location for each scene, or use your own pictures.</small>
    </>:<small>{art?.provider==='browser-image'?art.about:'The picture description goes to the selected model. Photos you add yourself stay in place.'}</small>}
    {!ep.narration&&<>
      <Field label="Voice source"><select className="input" value={ep.narrator} onChange={event=>{
        const model=voices.find(m=>key(m)===event.target.value)!;
        update({narrator:key(model),voice:model.voice!.values[0]!,speed:'1'});
      }}>
        {!selected&&<option value={ep.narrator}>Reconnect voice model</option>}
        {voices.map(option)}
      </select></Field>
      {selected?.voice&&<Field label="Narrator"><select className="input" value={ep.voice} onChange={event=>update({voice:event.target.value})}>
        {!selected.voice.values.includes(ep.voice)&&<option disabled value={ep.voice}>Choose a voice</option>}
        {selected.voice.values.map(v=><option key={v} value={v}>{selected.voice?.labels?.[v]??v}</option>)}
      </select></Field>}
      {ep.narrator===localVoice&&<>
        <Field label="Voice speed"><select className="input" value={ep.speed} onChange={event=>update({speed:event.target.value})}>
          {browserSpeech.extras[0]!.values.map(v=><option key={v} value={v}>{v}×</option>)}
        </select></Field>
        <small>{browserSpeech.about}</small>
      </>}
    </>}
    {[art,!ep.narration?selected:undefined].some(m=>m&&!providerById(m.provider)?.local)&&
      <small>Each cloud request can cost money. Review the text and charge before sending.</small>}
    {(art&&!isOn(art.provider))&&<small>Connect {providerById(art.provider)?.name} first.</small>}
    <Button size="small" onClick={()=>askForSource('Choose a local picture model or connect your own provider for pictures, speech or writing.')}>Connect models</Button>
    <Field label="Caption style"><select className="input" value={ep.captions?ep.style:'off'} onChange={e=>update(
      e.target.value==='off'?{captions:false}:{captions:true,style:e.target.value as Episode['style']})}>
      <option value="box">Black box</option><option value="outline">Outlined</option><option value="yellow">Yellow</option><option value="off">Hidden</option>
    </select></Field>
  </>;
}

function ScenePicture({url,scene,ratio}:{url:string;scene:Scene;ratio:number}) {
  const canvas=useRef<HTMLCanvasElement>(null);
  const [image,set]=useState<HTMLImageElement>();
  const [failed,fail]=useState(false);
  const framing=framingOf(scene);
  useLayoutEffect(()=>{
    const g=canvas.current?.getContext('2d');
    if(!g||!image)return;
    g.fillStyle='black';
    g.fillRect(0,0,g.canvas.width,g.canvas.height);
    paintFramed(g,image,image.naturalWidth,image.naturalHeight,framing);
  },[image,framing,ratio]);
  return <>
    <img hidden src={url} alt="" onLoad={e=>set(e.currentTarget)} onError={()=>fail(true)}/>
    {failed?<p role="alert">This picture could not be shown. Choose a PNG or JPEG instead.</p>:
      <canvas className="episode-picture" role="img" aria-label="Scene picture" ref={canvas}
        width={Math.round(720*Math.min(1,ratio))} height={Math.round(720/Math.max(1,ratio))}/>}
  </>;
}

export function SceneFields({ep,scene,edit,pick}:{ep:Episode;scene:Scene;edit:(patch:Partial<Scene>,group?:string)=>void;pick:(file:Media)=>void}) {
  const picture=useLink(scene.picture?.file);
  const audio=useRef<HTMLAudioElement>(null);
  const narration=useLink(ep.narration?.file);
  const [line,setLine]=useState(false);
  const [lineError,warn]=useState('');
  useEffect(()=>{
    if(audio.current)audio.current.volume=ep.voiceLevel??1;
  },[narration,ep.voiceLevel]);
  useEffect(()=>{
    const player=audio.current;
    if(!line||!player)return;
    let frame=0;
    const check=()=>{
      if(!Number.isFinite(scene.end)||player.currentTime>=scene.end){player.pause();setLine(false);}
      else frame=requestAnimationFrame(check);
    };
    frame=requestAnimationFrame(check);
    return ()=>cancelAnimationFrame(frame);
  },[line,scene.end,narration]);
  const time=(key:'start'|'end',label:string)=><Field label={label}><input className="input" type="number" min={0} step={.001}
    value={Number.isFinite(scene[key])?scene[key]:''} onChange={e=>edit({[key]:e.target.valueAsNumber},key)}/></Field>;
  return <>
    <div className="series-pair">{time('start','Start (s)')}{time('end','End (s)')}</div>
    <Field label={ep.narration?'Transcript':'Narration and caption'}><textarea rows={3} className="input" value={scene.text}
      onChange={e=>edit({text:e.target.value},'text')}/></Field>
    {ep.narration?<><small>Changing the words edits the caption. The recording stays intact.</small>
      {narration&&<><audio controls aria-label="Narration" src={narration} ref={audio} onPause={()=>setLine(false)} onTimeUpdate={e=>{
        if(line&&e.currentTarget.currentTime>=scene.end)e.currentTarget.pause();
      }}/>
      <Button size="small" disabled={!(scene.start>=0&&scene.end>scene.start&&scene.start<ep.narration.seconds)}
        onClick={()=>{
          const player=audio.current!;
          if(line){player.pause();return;}
          warn('');
          void (async()=>{
            player.currentTime=scene.start;
            setLine(true);
            await player.play();
          })().catch(error=>{
            setLine(false);
            if(error?.name!=='AbortError')warn(error?.name==='NotAllowedError'
              ? 'Allow sound for this site, then play the line again.'
              : 'This recording could not play. Replace it with a WAV or MP3 file.');
          });
        }}>{line?'Pause line':'Play from this line'}</Button>
        {lineError&&<p role="alert">{lineError}</p>}</>}
    </>:hasVoice(ep,scene)&&scene.speech&&<AudioPlayer file={scene.speech.file} label="Scene voice" volume={ep.voiceLevel}/>}
    {picture&&<>
      <ScenePicture key={picture} url={picture} scene={scene} ratio={ratioOf(ep.aspect)}/>
      <FramingControls value={framingOf(scene)} change={(framing,group)=>edit({framing},group?'framing':undefined)}/>
      {!hasPicture(ep,scene)&&<small>Previous picture. Make the scene again to apply your changes.</small>}</>}
    <div className="row wrap">
      <MediaButton accept="image" label="Choose scene picture" onPick={files=>pick(files[0]!)}>Use my picture</MediaButton>
      {scene.picture&&<Button size="small" onClick={()=>edit({picture:undefined,framing:undefined})}>Remove picture</Button>}
    </div>
    {!scene.picture||scene.picture.key?<>
      <Field label="Picture description"><textarea rows={2} className="input" value={scene.description} onChange={e=>edit({description:e.target.value},'description')}/></Field>
      {ep.illustrator==='stage'&&<Field label="Location"><select className="input" value={scene.world??''}
        onChange={e=>edit({world:(e.target.value||undefined) as WorldId|undefined})}>
        <option value="">Choose from description</option>
        {Object.keys(WORLDS).map(world=><option key={world} value={world}>{world}</option>)}
      </select></Field>}
    </>:<small>Remove this picture to make a new one from a description.</small>}
  </>;
}

export function Preview({ep}:{ep:Episode}) {
  const canvas=useRef<HTMLCanvasElement>(null);
  const stop=useRef<()=>void>(undefined);
  const [playing,play]=useState(false);
  const bookmark='openhiggsfield.episode.time.'+ep.id;
  const [at,seek]=useState(()=>{
    try{return Math.min(duration(ep),Math.max(0,Number(localStorage.getItem(bookmark))||0));}
    catch{return 0;}
  });
  const current=useRef(at);
  current.current=at;
  const storePosition=()=>{try{localStorage.setItem(bookmark,String(current.current));}catch{/* Optional playback position. */}};
  useEffect(()=>{if(!playing)storePosition();},[bookmark,playing,at]);
  useEffect(()=>{
    const hide=()=>{if(document.hidden){pause();storePosition();}};
    window.addEventListener('pagehide',storePosition);
    document.addEventListener('visibilitychange',hide);
    return ()=>{
      window.removeEventListener('pagehide',storePosition);
      document.removeEventListener('visibilitychange',hide);
      storePosition();
    };
  },[bookmark]);
  const [error,fail]=useState('');
  const [timeline,set]=useState<{pictures:Pictures;edit:ReturnType<typeof compose>['edit']}>();
  const ratio=ratioOf(ep.aspect);
  useEffect(()=>{
    const {edit,release}=compose(ep);
    const pictures=new Pictures();
    play(false);
    fail('');
    seek(time=>Math.min(time,duration(ep)));
    set({pictures,edit});
    return ()=>{stop.current?.();stop.current=undefined;pictures.dispose();release();};
  },[ep]);
  useEffect(()=>{
    if(!playing&&timeline&&canvas.current)void drawFrame(canvas.current,timeline.edit,Math.min(at,Math.max(0,duration(ep)-.001)),timeline.pictures,true)
      .catch(error=>fail((error as Error).message));
  },[at,playing,timeline]);
  const pause=()=>{stop.current?.();stop.current=undefined;play(false);};
  function toggle(){
    if(playing){pause();return;}
    if(!timeline||!canvas.current)return;
    play(true);fail('');
    stop.current=playTimeline({...timeline,canvas:canvas.current,from:at,tick:seek,end:message=>{pause();if(message)fail(message);}});
  }
  return <>
    <canvas ref={canvas} aria-label="Episode preview" width={Math.round(720*Math.min(ratio,1))} height={Math.round(720/Math.max(1,ratio))}/>
    <div className="row series-transport">
      <Button onClick={toggle} disabled={!timeline}>{playing?'Pause':'Play episode'}</Button>
      <input type="range" min={0} step={.001} max={duration(ep)} value={at} aria-label="Preview time" onChange={e=>{pause();seek(+e.target.value);}}/>
      <small>{at.toFixed(1)} s</small>
    </div>
    {error&&<p role="alert">{error}</p>}
  </>;
}

export function Bed({ep,update,pick}:{ep:Episode;update:Update;pick:(file:Media)=>void}) {
  const voice=Math.round((ep.voiceLevel??1)*100);
  return <>
    <Range label="Voice level" min={0} max={100} value={voice} show={voice+'%'}
      onChange={n=>update({voiceLevel:n/100},'voiceLevel')}/>
    <small>Play the episode under Export to hear the mix.</small>
    <MediaButton accept="audio" label="Choose background audio" onPick={files=>pick(files[0]!)}>{ep.bed?'Change background audio':'Add background audio'}</MediaButton>
    {ep.bed&&<>
      <small>{ep.bed.name} · Starts at zero and stops when the file or episode ends.</small>
      <Range label="Background level" min={0} max={100} value={Math.round(ep.level*100)} show={Math.round(ep.level*100)+'%'}
        onChange={n=>update({level:n/100},'level')}/>
      <Button size="small" onClick={()=>update({bed:undefined})}>Remove background audio</Button>
    </>}
  </>;
}
