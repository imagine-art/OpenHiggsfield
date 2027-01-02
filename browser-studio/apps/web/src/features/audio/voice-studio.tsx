import {browserSpeech,voiceSetup,voiceTake} from '@openhiggsfield/providers';
import {addCreation,sourceIds,sources} from '@openhiggsfield/studio-core';
import {Button,Field} from '@openhiggsfield/ui';
import {useEffect,useRef,useState} from 'react';
import {launcher} from '../../kit/launcher.ts';
import {useLive} from '../../kit/live.ts';
import {type Media,toMedia} from '../../kit/media.ts';
import {MediaSlot} from '../../kit/media-pick.tsx';
import {useSoundSession} from '../../kit/sound-session.tsx';
import {decodeSpeech} from '../../kit/speech-cut.ts';
import {askForSource,contextOf} from '../../kit/studio.ts';
import {Recorder,useAudioJob} from './take-controls.tsx';
import {cloneSample,cut,isolateVoice,mono,wave} from './voice-audio.ts';
import './voice-studio.css';

const modes={
  trim:['Trim a recording','Save the selected part of a recording as its own file.'],
  split:['Split at a time','Save both sides of a cut as separate recordings.'],
  clean:['Clean and split speech','Separate a voice from background sound and keep both tracks. Some speech may remain in the background.'],
  replace:['Replace a passage','Insert a new take in place of the selection. Later audio moves to follow the new take.'],
  clone:['Clone a voice','Read a new line from a clear recording of a speaker who agreed to voice cloning.'],
  design:['Design a voice','Describe a new voice and hear it read your words.'],
} as const;
type Mode=keyof typeof modes;
type Line={text:string;start:number;length:number};
interface VoiceDraft {
  mode:Mode; source?:Media; replacement?:Media; first?:Media; second?:Media;
  language:string; script:string; description:string; reference:string; remote:boolean;
  start:number; end?:number; lines:Line[];
}
const sample='The last green ferry sailed out before sunrise. I caught the next one and watched the city wake up.';
const initial:VoiceDraft={mode:'trim',script:sample,description:'A warm, unhurried storyteller with a low, slightly raspy voice.',language:'Auto',remote:false,reference:'',start:0,lines:[]};

function Setup({refresh}:{refresh:()=>void}) {
  return <details className="voice-setup"><summary>Advanced · Set up local voice tools</summary>
    <p>Use the local studio page. Set these environment variables to absolute paths before starting the helper. Only set up the tools you need.</p>
    <p>For cloning or design, install <a href="https://github.com/QwenLM/Qwen3-TTS#quickstart" target="_blank" rel="noreferrer">Qwen3-TTS</a> with <code>pip install qwen-tts soundfile</code> in a Python 3.12 environment. Point <code>STUDIO_VOICE_PYTHON</code> to its Python executable.</p>
    <p>Set <code>STUDIO_VOICE_BASE</code> to the full local <a href="https://huggingface.co/Qwen/Qwen3-TTS-12Hz-0.6B-Base" target="_blank" rel="noreferrer">cloning model folder</a> or <code>STUDIO_VOICE_DESIGN</code> to the <a href="https://huggingface.co/Qwen/Qwen3-TTS-12Hz-1.7B-VoiceDesign" target="_blank" rel="noreferrer">design model folder</a>. Include the speech tokenizer. These models run on the CPU and can take several minutes.</p>
    <p>For cleanup set <code>STUDIO_DEEP_FILTER</code> to the <a href="https://github.com/Rikorose/DeepFilterNet/releases" target="_blank" rel="noreferrer">deep-filter executable with its built-in model</a>.</p>
    <p>Restart with <code>npm start</code> from the studio folder, then open Audio on the local page.</p>
    <Button onClick={refresh}>Check setup</Button>
  </details>;
}
export function VoiceStudio({clone=false}:{clone?:boolean}) {
  const {now:d,update,controls}=useSoundSession<VoiceDraft>(clone?'clone':'voice-tools',{...initial,mode:clone?'clone':'trim'},['source','replacement','first','second']);
  const job=useAudioJob();
  const [recording,record]=useState(false);
  const [consent,permit]=useState(false);
  const [setup,ready]=useState<Awaited<ReturnType<typeof voiceSetup>>>();
  const [refresh,check]=useState(0);
  const player=useRef<HTMLAudioElement>(null);
  const connected=useLive(sources);
  const {mode,source,remote}=d;
  const model=mode==='design'||mode==='clone'||mode==='clean'?mode:undefined;
  const service=mode==='clean'?'elevenlabs':'fal';
  const serviceName=mode==='clean'?'ElevenLabs':'fal';
  const online=connected[service]?.on;
  const validSetup=!model||(remote?online:setup?.[model]);
  const prompt=mode==='design'||mode==='clone';
  useEffect(()=>{permit(false);},[source?.url,mode,remote,d.language,d.reference,d.script]);
  useEffect(()=>{
    let active=true;
    if(!model||remote||!location.hostname.match(/^(localhost|127\.0\.0\.1|\[::1\])$/))return;
    void voiceSetup().then(info=>{if(active)ready(info);}).catch(()=>{if(active)ready(undefined);});
    return ()=>{active=false;};
  },[refresh,model,remote]);
  function change(patch:Partial<VoiceDraft>){
    update({first:undefined,second:undefined,...patch});
    job.report('');
  }
  const select=(file?:Media)=>change({source:file,start:0,end:undefined,reference:'',lines:[]});
  const invalid=!validSetup||(mode!=='design'&&!source)||(mode==='clone'&&!consent)||(mode==='replace'&&!d.replacement)||
    (prompt&&!d.script.trim())||(mode==='design'&&!d.description.trim());
  const make=()=>job.run(async(signal,onStatus)=>{
    if(invalid)throw Error('Check the recording and settings.');
    const outputs:{file:Blob;name:string}[]=[];
    const add=(name:string,audio:AudioBuffer)=>outputs.push({file:wave(audio),name});
    const context={...(remote?contextOf(service):{key:'',url:''}),signal,onStatus};
    onStatus('Opening your recording');
    const original=mode==='design'?undefined:await decodeSpeech(source!.blob);
    signal.throwIfAborted();
    if(original&&original.duration>300)throw Error('Choose a recording up to five minutes long.');
    if(mode==='design'||mode==='clone'){
      const speech={language:d.language,text:d.script,remote};
      const file=await voiceTake(context,mode==='clone'?
        {...speech,kind:'clone',referenceText:d.reference,recording:await cloneSample(original!),consent}:
        {...speech,kind:'design',description:d.description});
      add(mode==='clone'?'Authorized voice':'Designed voice',await decodeSpeech(file));
    } else if(mode==='clean') {
      const {voice,background}=await isolateVoice(original!,signal,onStatus,remote?context:undefined);
      add('Clean speech',voice);add('Background',background);
    } else if(mode==='split') {
      add('Before cut',cut(original!,0,d.start));
      add('After cut',cut(original!,d.start,original!.duration));
    } else {
      const replacement=mode==='replace'?await decodeSpeech(d.replacement!.blob):undefined;
      add(replacement?'Replaced passage':'Trimmed recording',cut(original!,d.start,d.end??original!.duration,replacement));
    }
    signal.throwIfAborted();
    onStatus('Saving to Library');
    const files:Media[]=[];
    for (const {name,file} of outputs) {
      const item=await addCreation(file,{kind:'audio',from:'audio/voice',modelName:name,
        prompt:prompt?d.script:name+' · '+source!.name,
        sourceIds:sourceIds(mode==='design'?undefined:source?.assetId,mode==='replace'?d.replacement?.assetId:undefined)});
      files.push(toMedia(file,name+'.wav',item.assetId));
    }
    update({first:files[0],second:files[1]});
    return outputs.length>1?'Both tracks are in Library.':'Saved to Library.';
  });
  const example=()=>job.run(async(signal,onStatus)=>{
    const {speak}=await import('@openhiggsfield/on-device');
    const file=await speak({text:sample,voice:browserSpeech.voice!.values[0]!,speed:1,signal,onStatus,localFiles:!!launcher});
    signal.throwIfAborted();
    select(toMedia(file,'Ferry example.wav'));
    return 'Original example speech made in your browser.';
  });
  const transcript=()=>job.run(async(signal,onStatus)=>{
    const audio=await decodeSpeech(source!.blob);
    if(audio.duration>300)throw Error('Use up to five minutes of speech.');
    const {transcribe}=await import('@openhiggsfield/on-device');
    const samples=await mono(audio,16000);
    const lines=await transcribe(samples.getChannelData(0).slice(),(progress,note)=>onStatus(note+' · '+Math.round(progress*100)+'%'),signal);
    signal.throwIfAborted();
    if(!lines.length)throw Error('No English speech found. Try a clearer recording.');
    change({lines,...(mode==='clone'?{reference:lines.map(l=>l.text).join(' ').slice(0,1000)}:{})});
    return 'Select a line to edit its time range.';
  });
  const ranges=mode==='split'||mode==='replace'||mode==='trim';
  return <div className="talk-page voice-desk">
    <header><a href="#/audio" className="btn btn-soft">Audio</a><h1 className="display">Voice workshop</h1><a href="#/assets" className="btn btn-soft">Library</a></header>
    <div className="talk-grid">
      <section>
        <fieldset disabled={job.busy||recording}>
          <Field label="Voice tool"><select value={mode} onChange={e=>change({mode:e.target.value as Mode})}>
            {Object.entries(modes).map(([id,[label]])=><option key={id} value={id}>{label}</option>)}
          </select></Field>
          <p className="dim small">{modes[mode][1]}</p>
          {mode!=='design'&&<>
            <MediaSlot label="Choose a recording" hint={mode==='clone'?'One speaker · 2–30 seconds':'Up to 5 minutes'} accept="audio" value={source} onChange={select}/>
            {source&&<audio controls ref={player} src={source.url} aria-label="Original audio"/>}
            {!source&&mode!=='clone'&&<Button onClick={()=>void example()}>Try spoken example · up to 124 MB</Button>}
          </>}
        </fieldset>
        {mode!=='design'&&<fieldset disabled={job.busy}>
          <Recorder onPick={select} onBusy={record} limit={mode==='clone'?29:299}/>
        </fieldset>}
        <fieldset disabled={job.busy||recording}>
          {ranges&&<>
            <div className="voice-time">
              <Field label={mode==='split'?'Cut at (s)':'Start (s)'}><input type="number" step=".01" min={0} value={Number.isFinite(d.start)?d.start:''} onChange={e=>change({start:e.target.valueAsNumber})}/></Field>
              {mode!=='split'&&<Field label="End (s)"><input type="number" step=".01" min={0} placeholder="File end" value={d.end??''} onChange={e=>change({end:e.target.value?e.target.valueAsNumber:undefined})}/></Field>}
            </div>
            {source&&<div className="row wrap">
              <Button onClick={()=>change({start:player.current!.currentTime})}>{mode==='split'?'Cut here':'Start here'}</Button>
              {mode!=='split'&&<Button onClick={()=>change({end:player.current!.currentTime})}>End here</Button>}
            </div>}
            {mode==='replace'&&<><MediaSlot label="Replacement audio" accept="audio" value={d.replacement} onChange={replacement=>change({replacement})}/>
              {d.replacement&&<audio controls src={d.replacement.url} aria-label="Replacement audio"/>}</>}
          </>}
          {prompt&&<>
            {mode==='design'?<Field label="Voice description"><textarea rows={3} maxLength={500} value={d.description} onChange={e=>change({description:e.target.value})}/></Field>:
              <Field label="Words spoken in your sample (optional)"><textarea rows={2} maxLength={1000} value={d.reference} onChange={e=>change({reference:e.target.value})}/></Field>}
            <Field label="Words to speak"><textarea rows={4} maxLength={500} value={d.script} onChange={e=>change({script:e.target.value})}/></Field>
            <Field label="Language"><select value={d.language} onChange={e=>change({language:e.target.value})}>
              {['Auto','English','Chinese','Spanish','French','German','Italian','Japanese','Korean','Portuguese','Russian'].map(l=><option key={l}>{l}</option>)}
            </select></Field>
          </>}
          {mode==='clean'&&<p className="small">For steady noise such as hiss, a fan or hum, <a href="#/audio/clean">Remove background noise</a> runs in this browser without setup and also takes videos.</p>}
          {model&&<>
            <Field label="Where to run"><select value={remote?'remote':'local'} onChange={e=>change({remote:e.target.value==='remote'})}>
              <option value="local">This computer · {mode==='clean'?'DeepFilterNet':'Qwen3-TTS'}</option>
              <option value="remote">{serviceName} · own key, paid</option>
            </select></Field>
            {remote?<><small>Uploads {mode==='design'?'the description and script':mode==='clone'?'your sample, transcript and script':'the recording'} to {serviceName}. {mode==='clone'?'Two requests. Anyone with a generated file link may access it. ':''}Review charges before sending.</small>
              {!online&&<Button onClick={()=>askForSource('Connect your own '+serviceName+' key for this voice tool.',service)}>Connect {serviceName}</Button>}</>:
              <>{!validSetup&&<small>This tool needs a local model. Open setup below or choose a paid source.</small>}
                <Setup refresh={()=>check(n=>n+1)}/></>}
          </>}
          {mode==='clone'&&<label className="voice-permission"><input type="checkbox" disabled={!source} checked={consent} onChange={e=>permit(e.target.checked)}/> I am the speaker or have their explicit permission to clone this voice for these words.</label>}
          {controls}
          {!job.busy&&<Button tone="lime" disabled={!!invalid} onClick={()=>void make()}>{prompt?'Make speech':mode==='split'?'Save both parts':mode==='clean'?'Separate tracks':'Save edited audio'}</Button>}
        </fieldset>
        {job.status}
      </section>
      <section className="talk-time">
        <h2>Listen and compare</h2>
        {!d.first&&<p className="dim">Your edited audio will appear here. The original stays unchanged.</p>}
        {[d.first,d.second].map(file=>file&&<fieldset key={file.url} disabled={job.busy||recording}>
          <strong>{file.name}</strong><audio controls src={file.url} aria-label={file.name}/>
          <div className="row wrap"><a className="btn btn-white" href={file.url} download={file.name}>Download WAV</a>
            <Button onClick={()=>change({source:file,start:0,end:undefined,mode:'trim',lines:[],reference:''})}>Edit this take</Button></div>
        </fieldset>)}
        {source&&mode!=='design'&&<fieldset disabled={job.busy||recording}>
          <h2>English transcript</h2>
          <small>Whisper runs in this browser. First use downloads its speech files.</small>
          <Button onClick={()=>void transcript()}>Transcribe recording</Button>
          {d.lines.map((line,i)=><Button key={i} className="voice-line" onClick={()=>{
            const audio=player.current!;
            audio.currentTime=line.start;
            change({mode:ranges?mode:'trim',start:line.start,end:Math.min(audio.duration||Infinity,line.start+line.length)});
          }}>{line.start.toFixed(2)} s · {line.text}</Button>)}
        </fieldset>}
      </section>
    </div>
  </div>;
}
