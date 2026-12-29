import { useEffect, useRef, useState } from 'react';
import { Button, Field, Pick, Range } from '@openhiggsfield/ui';
import { browserSpeech } from '@openhiggsfield/providers';
import { MediaButton } from '../../../kit/media-pick.tsx';
import { FramingControls } from '../../../kit/framing.tsx';
import type { Media } from '../../../kit/media.ts';
import { to } from '../../../kit/router.ts';
import { attach, fitFootage, fitVoice, scene, secondsOf, type Attachment, type Scene } from './draft.ts';
import { illustration, narrate } from './timeline.ts';
import type { Controls } from './inputs.tsx';

export function Asset({file}:{file:Attachment}) {
  const [url,set] = useState('');
  useEffect(()=>{
    const url = URL.createObjectURL(file.blob);
    set(url);
    return ()=>URL.revokeObjectURL(url);
  },[file.blob]);
  if(!url)return null;
  if(file.kind==='audio')return <audio controls src={url} aria-label={file.name}/>;
  if(file.kind==='video')return <video controls playsInline src={url} aria-label={file.name}/>;
  return <img src={url} alt={file.name}/>;
}

function pick(work:Controls['work'],apply:(file:Attachment)=>void) {
  return ([m]:Media[])=>{
    if (!m) return;
    URL.revokeObjectURL(m.url);
    work('Opening '+m.name,async signal=>{
      const file = await attach(m.blob,m.name);
      signal.throwIfAborted();
      apply(file);
    });
  };
}

export function SceneEditor({d,change,work}:Controls) {
  const i = d.selected;
  const s = d.scenes[i]!;
  const [art,show] = useState<Attachment>();
  const [error,warn] = useState('');
  const strip = useRef<HTMLDivElement>(null);
  useEffect(()=>{
    let stale = false;
    warn('');
    if (!s.file) void illustration(d,i).then(blob=>{if (!stale) show({blob,kind:'image',name:'Scene artwork',seconds:0})})
      .catch(e=>{if(!stale)warn(e.message)});
    return ()=>{ stale=true; };
  },[d.aspect,d.colour,d.studio,s.file,i]);
  useEffect(()=>{
    const el = strip.current?.querySelector<HTMLElement>('button[aria-pressed=true]');
    if (el && strip.current) strip.current.scrollLeft = el.offsetLeft - strip.current.offsetLeft;
  },[i]);
  function edit(patch:Partial<Scene>,key?:string) {
    change({scenes:d.scenes.map((item,j)=>i===j?{...s,...patch}:item)},key ? key+s.id : undefined);
  }
  function move(by:number) {
    const scenes = [...d.scenes];
    scenes.splice(i,1);scenes.splice(i+by,0,s);
    change({scenes,selected:i+by});
  }
  const maxSeconds = s.file?.kind==='video' ? Math.round((s.file.seconds-(s.from??0))*1000)/1000 : 600;
  const media = pick(work,file=>edit({file,from:0,seconds:file.kind==='video'?file.seconds:s.seconds,framing:undefined,muted:false}));
  const speed = browserSpeech.extras.find(e=>e.key==='speed')!;
  return <section className="guided-block">
    <div className="row between wrap">
      <h2>Scene {i+1} of {d.scenes.length}</h2>
      <div className="row wrap">
        <Button size="small" disabled={!i} onClick={()=>move(-1)}>Earlier</Button>
        <Button size="small" disabled={i===d.scenes.length-1} onClick={()=>move(1)}>Later</Button>
        <Button size="small" disabled={d.scenes.length===1} onClick={()=>change({scenes:d.scenes.filter((_,j)=>j!==i),selected:Math.min(i,d.scenes.length-2)})}>Remove scene</Button>
      </div>
    </div>
    <div className="guided-strip" ref={strip} role="group" aria-label="Scenes">
      {d.scenes.map((item,j)=><button type="button" aria-label={'Scene '+(j+1)} key={item.id} aria-pressed={j===i} onClick={()=>change({selected:j})}>
        <b>{j+1} · {item.seconds.toFixed(2)} s</b><span className="cut">{item.text||'No caption'}</span>
      </button>)}
    </div>
    <div className="guided-scene">
      <div className="guided-cover" style={{aspectRatio:d.aspect.replace(':','/')}}>
        {s.file || art ? <Asset file={(s.file ?? art)!}/> : null}
      </div>
      {error && <p role="alert">{error}</p>}
      <div className="stack">
        <Field label="Scene caption"><textarea className="input" value={s.text} rows={4} maxLength={500} onChange={e=>edit({text:e.target.value},'caption')}/></Field>
        <Field label="Scene length in seconds"><input className="input" type="number" min={.001} max={maxSeconds} step="any"
          value={s.seconds||''} onChange={e=>edit({seconds:Math.min(maxSeconds,Math.max(0,Number(e.target.value)))},'length')}/></Field>
        <Button size="small" disabled={d.scenes.length>=60} onClick={()=>change({scenes:[...d.scenes.slice(0,i+1),scene(''),...d.scenes.slice(i+1)],selected:i+1})}>Add scene</Button>
      </div>
    </div>
    <small>{s.file ? s.file.name : 'Original illustration'} · Preview the movie to check cropping and captions.</small>
    <div className="row wrap">
      <MediaButton label="Choose picture" accept="image" onPick={media}>Choose picture</MediaButton>
      <MediaButton label="Choose clip" accept="video" onPick={media}>Choose clip</MediaButton>
      {s.file && <Button size="small" onClick={()=>edit({file:undefined,from:0,framing:undefined,muted:false})}>Use illustration</Button>}
      {s.file?.kind==='image' && <Button size="small" onClick={()=>change({scenes:d.scenes.map(item=>({...item,file:s.file,from:0,framing:s.framing}))})}>Use picture throughout</Button>}
    </div>
    {s.file?.kind==='video' && <>
      <small>Starts at {(s.from??0).toFixed(2)} s in the original clip.</small>
      {d.scenes.length>1 && <Button size="small" onClick={()=>work('Cutting the clip across the script',async()=>change({scenes:fitFootage(d.scenes,s.file!)}))}>Fit whole clip to all scenes</Button>}
      <label><input type="checkbox" checked={!!s.muted} onChange={e=>edit({muted:e.target.checked})}/> Mute original audio</label></>}
    {s.file && <details><summary>Crop or fit picture</summary><FramingControls value={s.framing} change={(framing,group)=>edit({framing},group?'frame':undefined)}/></details>}
    <details><summary>Create a new picture for this scene</summary>
      <Field label="Picture description"><textarea rows={3} className="input" value={s.direction} onChange={e=>edit({direction:e.target.value},'description')}/></Field>
      <small>Requires a picture model. Pick one in Image, then use Choose picture and select the result from your library.</small>
      <a className="chip" href={to('image/create',{prompt:s.direction||s.text,aspect:d.aspect})}>Open in Image</a>
    </details>
    {!d.narration && <details><summary>Read this scene aloud</summary>
      <p>{browserSpeech.about}</p>
      <small>For more voices, <a href={to('audio/speech',{prompt:s.text})}>open Speech with your own key</a>. You can add the recording from Library.</small>
      <div className="row wrap">
        <Pick label="Narrator" values={browserSpeech.voice!.values} names={browserSpeech.voice!.labels} value={d.voice} onChange={voice=>change({voice})}/>
        <Pick label="Voice speed" values={speed.values} names={speed.labels} value={d.speed} onChange={speed=>change({speed})}/>
        <Button disabled={!s.text.trim()} onClick={()=>work('Preparing voice',async(signal,tell)=>{
          const speech=await narrate(d,s,signal,tell);
          signal.throwIfAborted();
          if(s.file?.kind==='video' && speech.seconds>maxSeconds) throw Error('The voice is longer than the clip. Shorten the caption or choose another clip. The voice is in Library.');
          edit({speech,spoken:s.text,seconds:Math.max(s.seconds,speech.seconds)});
        })}>{s.speech?'Record again':'Make narration'}</Button>
      </div>
      {s.speech && <><Asset file={s.speech}/>
        {s.spoken!==s.text && <p role="alert">The caption changed. Record again to update the voice.</p>}
        <Button size="small" onClick={()=>edit({speech:undefined,spoken:undefined})}>Remove spoken line</Button>
      </>}
    </details>}
  </section>;
}

export function Sound({d,change,work}:Controls) {
  const card = d.studio==='musical';
  const total = secondsOf(d.scenes);
  const music = d.music;
  return <section className="guided-block">
    <h2>{card?'Add your song':'Sound'}</h2>
    <small>Choose audio you have permission to use. The soundtrack stops when the movie ends.</small>
    <div className="row wrap">
      <MediaButton label="Choose soundtrack" accept="audio" onPick={pick(work,music=>change({music}))}>Choose soundtrack</MediaButton>
      {!card && <MediaButton label="Choose narration" accept="audio" onPick={pick(work,narration=>change({narration}))}>Choose narration</MediaButton>}
    </div>
    {card && <p className="small">To make new music, <a href={to('audio/music',{prompt:'An original short '+d.brief.topic+' song for '+d.brief.promise+'. '+d.brief.closing})}>open Music with your own key</a>. Return here and choose the saved song from Library.</p>}
    {music && <>
      <strong>{music.name}</strong>
      <Asset file={music}/>
      <Range label="Soundtrack volume" min={0} max={100} value={d.volume} show={d.volume+'%'} onChange={volume=>change({volume},'volume')}/>
      <div className="row wrap">
        <Button size="small" onClick={()=>work('Adjusting timing',async()=>change({scenes:fitVoice(d.scenes,music.seconds)}))}>Fit to soundtrack</Button>
        <Button size="small" onClick={()=>change({music:undefined})}>Remove soundtrack</Button>
      </div>
    </>}
    {d.narration && <>
      <strong>{d.narration.name}</strong>
      <Asset file={d.narration}/>
      <small>Full narration replaces individual spoken lines. {d.narration.seconds>total+.001 && 'Lengthen the movie to include the full recording.'}</small>
      <div className="row wrap">
        <Button size="small" onClick={()=>work('Adjusting timing',async()=>change({scenes:fitVoice(d.scenes,d.narration!.seconds)}))}>Fit to narration</Button>
        <Button size="small" onClick={()=>change({narration:undefined})}>Remove narration</Button>
      </div>
    </>}
  </section>;
}
