import {browserSpeech} from '@openhiggsfield/providers';
import {addCreation, writeCaptions, type Caption} from '@openhiggsfield/studio-core';
import {Button} from '@openhiggsfield/ui';
import {ArrowLeft, AudioLines, Play} from 'lucide-react';
import {useEffect, useMemo, useRef, useState} from 'react';
import {launcher} from '../../kit/launcher.ts';
import {useKept} from '../../kit/live.ts';
import {save} from '../../kit/media.ts';
import {movePauses, readConversation, turns} from './dialogue-script.ts';
import './dialogue.css';

const initial={
  script:'Host: What did you hear?\nGuest: The last train crossing the river.\nHost: Listen. There it goes again.',
  voices:['af_heart','am_michael'],rates:[1,1],pauses:[] as number[]
};
const people=['Host','Guest'] as const;
type Result={url:string;captions:Caption[];key:string;id:string};
type Renderer=ReturnType<typeof import('@openhiggsfield/on-device').dialogueRenderer>;

function parse(script:string){
  try{return {lines:turns(script),error:''}}
  catch(e){return {lines:[],error:(e as Error).message}}
}
export function Dialogue(){
  const [draft,set]=useKept('dialogue.v1',initial);
  const {script,voices,rates,pauses}=draft;
  const {lines,error}=useMemo(()=>parse(script),[script]);
  const validation=error||(!lines.some(l=>l.speaker===0)||!lines.some(l=>l.speaker===1)?'Include a line from both speakers.':
    voices[0]===voices[1]?'Choose a different voice for each speaker.':'');
  const [active,start]=useState(false);
  const [importing,reading]=useState(false);
  const [message,report]=useState('');
  const [failure,fail]=useState(false);
  const [result,finish]=useState<Result>();
  const fileInput=useRef<HTMLInputElement>(null);
  const audio=useRef<HTMLAudioElement>(null);
  const stop=useRef<AbortController>(null);
  const render=useRef<Renderer>(undefined);
  const key=JSON.stringify(draft);
  const current=result?.key===key?result:undefined;
  // Half-typed text may not parse. Compare with the last script that did.
  const spoken=useRef(lines);
  useEffect(()=>{if(lines.length)spoken.current=lines},[lines]);
  const change=(patch:Partial<typeof initial>)=>{set(now=>({...now,...patch}));report('');fail(false)};
  useEffect(()=>()=>stop.current?.abort(),[]);
  useEffect(()=>()=>{if(result)URL.revokeObjectURL(result.url)},[result]);
  const gap=(index:number)=>pauses[index]??300;
  async function load(file: File) {
    reading(true);
    try {
      const text = await readConversation(file);
      if (script.trim() && !window.confirm('Replace the current conversation and its pauses?')) return;
      change({script:text, pauses:[]});
      report('Conversation imported. Check the lines before making audio.');
    } catch (error) {
      fail(true);
      report((error as Error).message);
    } finally {
      reading(false);
    }
  }
  async function make(){
    if(stop.current||validation)return;
    const task=new AbortController();
    stop.current=task;
    start(true);fail(false);report('Preparing the voices');
    audio.current?.pause();
    try{
      const kit=await import('@openhiggsfield/on-device');
      render.current??=kit.dialogueRenderer();
      const {file,timing,reused}=await render.current({
        lines:lines.map(({speaker,text},i)=>({text,voice:voices[speaker]!,speed:rates[speaker]!,pauseMs:gap(i)})),
        localFiles:Boolean(launcher),signal:task.signal,onStatus:report
      });
      task.signal.throwIfAborted();
      const captions=lines.map(({speaker,text},i)=>({...timing[i]!,id:'turn-'+i,text:people[speaker]+': '+text}));
      const creation=await addCreation(file,{kind:'audio',from:'audio/dialogue',modelName:'Kokoro · Two speakers',
        provider:browserSpeech.provider,model:browserSpeech.id,prompt:script});
      if(task.signal.aborted)return;
      finish({url:URL.createObjectURL(file),captions,key,id:creation.id});
      report('Saved to Library. '+(reused?'Reused '+reused+' of '+lines.length+' lines.':''));
    }catch(e){
      fail(!task.signal.aborted);
      report(task.signal.aborted?'Stopped. You can continue from the last finished line.':(e as Error).message);
    }finally{
      stop.current=null;start(false);
    }
  }
  return <div className="talk-page">
    <header><a className="btn btn-soft" href="#/audio"><ArrowLeft size={16}/>Audio</a>
      <h1 className="display">Two speakers</h1><a className="btn btn-soft" href="#/assets">Library</a>
    </header>
    <div className="talk-grid">
      <section className="talk-script">
        <fieldset disabled={active || importing}>
          <div className="talk-voices">
            {people.map((person,i)=><div key={person}>
              <h2><AudioLines size={18}/>{person}</h2>
              <select aria-label={person+' voice'} value={voices[i]}
                onChange={e=>change({voices:voices.with(i,e.target.value)})}>
                {browserSpeech.voice!.values.map(id=><option key={id} value={id}>{browserSpeech.voice!.labels?.[id]??id}</option>)}
              </select>
              <select aria-label={person+' speed'} value={rates[i]}
                onChange={e=>change({rates:rates.with(i,Number(e.target.value))})}>
                {browserSpeech.extras[0]!.values.map(value=><option key={value} value={value}>{value}× speed</option>)}
              </select>
            </div>)}
          </div>
          <label className="talk-field"><b>Conversation</b>
            <span>Start each turn with Host or Guest followed by a colon. Use English.</span>
            <textarea aria-label="Conversation" value={script} maxLength={5000} rows={9}
              onChange={e=>{
                const next=parse(e.target.value).lines;
                change({script:e.target.value,...(next.length?{pauses:movePauses(spoken.current,next,pauses)}:{})});
              }}/>
          </label>
          <div className="row between wrap"><small>{script.length} / 5000 characters</small>
            <Button size="small" onClick={()=>fileInput.current?.click()}>Import text</Button>
            <input ref={fileInput} type="file" hidden aria-label="Import conversation text" accept=".txt,text/plain"
                onChange={event=>{
                  const file = event.target.files?.[0];
                  event.target.value = '';
                  if (file) void load(file);
                }}/>
            <button type="button" onClick={()=>change({...initial,script:''})}>Clear draft</button>
          </div>
        </fieldset>
        <p className="dim small">Kokoro runs here. First use needs up to 125 MB. This browser remembers the script and voices. Clear the draft on a shared computer.</p>
        {validation?<p className="note" role="alert">{validation}</p>:null}
        {active?<Button onClick={()=>stop.current?.abort()}>Stop</Button>:
          <Button tone="lime" disabled={importing||!!validation||!!current} onClick={()=>void make()}>{failure?'Retry':result?'Update conversation':'Make conversation'}</Button>}
        <p role={failure?'alert':'status'}>{message}</p>
      </section>
      <section className="talk-time">
        <h2>Timing</h2><p className="dim">Adjust the pause after each turn. Unchanged lines can be reused until you leave this page.</p>
        {current&&<div className="talk-player">
          <audio ref={audio} src={current.url} preload="metadata" controls aria-label="Conversation preview"/>
          <div className="row wrap">
            <a className="btn btn-white" href={current.url} download="conversation.wav">Download WAV</a>
            <Button onClick={()=>save(new Blob([writeCaptions(current.captions,'srt')],{type:'application/x-subrip'}),'conversation.srt')}>Download captions</Button>
            <a className="btn btn-soft" href={'#/editor?add='+encodeURIComponent(current.id)}>Add to Editing Room</a>
          </div>
        </div>}
        <ol>{lines.map(({speaker,text},i)=><li key={i} data-speaker={speaker}>
          <div><b>{people[speaker]}</b>
            {current&&<button aria-label={'Play from line '+(i+1)} onClick={()=>{
              const player=audio.current;
              if(player){player.currentTime=current.captions[i]!.start;void player.play().catch(error=>{
                if(error.name!=='AbortError')report('Use the audio controls to begin playback.');
              });}
            }}><Play size={12}/>{current.captions[i]!.start.toFixed(2)} s</button>}
          </div>
          <p>{text}</p>
          {i+1<lines.length&&<label>Pause <input type="number" aria-label={'Pause after line '+(i+1)} min="0" max="10000" step="50" disabled={active}
            value={gap(i)} onChange={e=>{const next=pauses.slice();next[i]=Math.max(0,Math.min(10000,Math.round(Number(e.target.value))));change({pauses:next})}}/> ms</label>}
        </li>)}</ol>
      </section>
    </div>
  </div>;
}
