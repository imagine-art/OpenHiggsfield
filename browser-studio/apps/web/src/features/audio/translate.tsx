import { sampleClip } from '../../kit/reel.ts';
import type { MixSettings } from '@openhiggsfield/on-device';
import { dub } from '@openhiggsfield/providers';
import { addCreation, exportLoudness, sourceIds, sources } from '@openhiggsfield/studio-core';
import { Button, Field, Range, Segments } from '@openhiggsfield/ui';
import { useEffect, useRef, useState } from 'react';
import { LoudnessPick } from '../../kit/loudness.tsx';
import { MediaSlot } from '../../kit/media-pick.tsx';
import { ModuleRun } from '../../kit/modules/index.tsx';
import { type Media, save, toMedia } from '../../kit/media.ts';
import { askForSource, contextOf } from '../../kit/studio.ts';
import { useLive } from '../../kit/live.ts';
import { useSoundSession } from '../../kit/sound-session.tsx';
import { Listen, TranslateEditor } from './translate-editor.tsx';
import { firstScript, takes, timedTrack, type Script } from './translate-track.ts';
import { ConnectSound } from './speech-controls.tsx';
import './translate.css';

function MixControls({ value, change }: { value: MixSettings; change: (next: MixSettings) => void }) {
  const seconds = (key: 'start' | 'skip' | 'fade', label: string) =>
    <Field label={label}><input className="input" type="number" min="0" step=".01" inputMode="decimal"
      value={Number.isFinite(value[key]) ? value[key] : ''}
      onChange={e => change({ ...value, [key]: e.target.valueAsNumber })} /></Field>;
  const level = (key: 'original' | 'overlay' | 'depth', label: string) => {
    const percent = Math.round(value[key] * 100);
    return <Range label={label} min={0} max={key === 'depth' ? 100 : 150} value={percent} show={percent + '%'}
      onChange={n => change({ ...value, [key]: n / 100 })} />;
  };
  return <>
    <div className="mix-time">{seconds('start', 'Start at (s)')}{seconds('skip', 'Skip (s)')}{seconds('fade', 'Fade (s)')}</div>
    {level('original', 'Video volume')}{level('overlay', 'New audio volume')}
    <Field label="Automatically lower"><select className="input" value={value.lower}
      onChange={e => change({ ...value, lower: e.target.value as MixSettings['lower'] })}>
      <option value="overlay">New audio when the video plays sound</option>
      <option value="original">Video sound under new audio</option>
      <option value="none">Neither track</option>
    </select></Field>
    {value.lower !== 'none' && level('depth', 'Reduce by')}
    <LoudnessPick value={exportLoudness.find(goal => goal === value.loudness)} off="Keep the mixed level"
      onChange={loudness => change({ ...value, loudness })} />
  </>;
}

interface Mix {
  clip?:Media; recording?:Media; separate?:Media;
  settings:MixSettings;
  mode:string; target:string;
  script:Script;
  job?:{id:string;language:string};
  voice?:Blob; captions?:Blob;
  dub?:DubSettings;
}
interface DubSettings {
  language:string; speakers:string; style:string; quick:boolean; cpu:boolean;
}
const defaults:DubSettings={language:'es',speakers:'',style:'original',quick:true,cpu:false};
const dubLanguages:Record<string,string>={es:'Spanish',en:'English',fr:'French',it:'Italian',de:'German',
  pt:'Portuguese',ru:'Russian',ja:'Japanese',zh:'Chinese',ko:'Korean'};
const first:Mix={
  mode:'local',target:'es',script:firstScript,
  settings:{start:0,skip:0,fade:.05,original:1,overlay:.65,lower:'overlay',depth:.7},
};
const paidLanguages={ es:'Spanish',en:'English',fr:'French',it:'Italian',de:'German',pt:'Portuguese',hi:'Hindi',ur:'Urdu',ar:'Arabic',ja:'Japanese',zh:'Chinese',ko:'Korean' };

export function Translate({ effects = false }: { effects?: boolean }) {
  const {now,update,controls}=useSoundSession<Mix>(effects?'effects':'dubbing',first,['clip','recording','separate']);
  const {clip,recording,settings,mode,target,voice,job,script,captions}=now;
  const [seconds,measure]=useState(0);
  const [agreed,consent]=useState(false);
  const [busy,wait]=useState(false);
  const [dubFailed,fail]=useState(false);
  const [status,tell]=useState('');
  const [mix,listen]=useState<Blob>();
  const [translator,setTranslator]=useState('ollama');
  const [key,setKey]=useState('');
  const [charge,approve]=useState(false);
  const masis=!effects && mode==='masis', online=translator==='openai';
  const settingsDub=now.dub ?? defaults;
  const editDub=(patch:Partial<DubSettings>)=>change({dub:{...settingsDub,...patch}});
  const local=mode==='local',paid=mode==='paid',timed=mode==='timed';
  const service=useLive(sources).elevenlabs;
  const control=useRef<AbortController|null>(null);
  const setup=()=>askForSource('Connect ElevenLabs with your own key for paid video dubbing.', 'elevenlabs');
  useEffect(()=>{ consent(false);fail(false);approve(false); },[clip,mode,target,service,translator,settingsDub.language]);
  useEffect(()=>{ setKey(''); },[mode,translator]);
  useEffect(()=>{ measure(0); },[clip]);
  useEffect(()=>{listen(undefined);},[clip,now.separate,script,mode]);
  useEffect(()=>()=>control.current?.abort(),[]);
  function change(patch:Partial<Mix>) {
    if(control.current)return;
    tell('');update(patch);
  }
  async function submit(action:(signal:AbortSignal,tell:(s:string)=>void)=>Promise<void>) {
    if(control.current)return;
    const task=new AbortController();
    control.current=task;
    wait(true);
    try { await action(task.signal,tell); }
    catch(error) {
      tell((task.signal.aborted?'Stopped.':(error as Error).message)+(paid?' Check ElevenLabs before starting another paid job.':''));
    } finally { wait(false);control.current=null; }
  }
  function example() {
    void submit(async(signal,report)=>{
      report('Opening the example');
      const response=await fetch(sampleClip('after-hours'),{signal});
      if(!response.ok)throw Error('Could not open the example. Choose a clip from this device.');
      const file=await response.blob();
      signal.throwIfAborted();
      update({clip:toMedia(file,'Night drive · silent example'),voice:undefined,job:undefined,captions:undefined});
      report(timed?'Try a line or import subtitles to give this silent scene a voice.':'Choose a recording to pair with this silent example.');
    });
  }
  async function start(signal:AbortSignal,report:(s:string)=>void) {
    if(!clip || (local&&!recording)) return;
    let audio:Blob;
    if(timed) {
      if(script.background==='separate'&&!now.separate)throw Error('Choose a background recording.');
      const ready={...script};
      try {
        ready.lines=await takes(script,seconds,signal,report,lines=>{ready.lines=lines;});
      } finally {
        // Completed takes survive an interrupted model run, with their exact input keys.
        if (ready.lines!==script.lines)update({script:ready});
      }
      signal.throwIfAborted();
      audio=await timedTrack(ready,clip.blob,now.separate?.blob,seconds,signal,report);
      listen(audio);
    } else if(local)audio=recording!.blob;
    else if(voice)audio=voice;
    else {
      if(!service?.on)return setup();
      if(!agreed&&!job)throw Error('Confirm speaker permission first.');
      let accepted=job,subtitles:Blob|undefined;
      report(job?'Collecting your dub':'Sending the clip to ElevenLabs');
      try {
        audio=await dub({...contextOf('elevenlabs'),signal,onStatus:report,
          onAccepted:handle=>{accepted={id:handle.id!,language:handle.language!};}},
          clip.blob,target,{resume:job,subtitles:file=>{subtitles=file;}});
      } catch(error) {
        if(accepted) update({job:accepted});
        if((error as Error).name==='FinalError')fail(true);
        throw error;
      }
      update({job:accepted,voice:audio,captions:subtitles});
    }
    signal.throwIfAborted();
    const {convert,dubMux}=await import('@openhiggsfield/on-device');
    const file=effects ? await convert(clip.blob,'dub',signal,report,audio,settings) : await dubMux(clip.blob,audio,signal,report);
    signal.throwIfAborted();
    await addCreation(file,{kind:'video',sourceIds:sourceIds(clip.assetId,local?recording?.assetId:
        timed&&script.background==='separate'?now.separate?.assetId:undefined),
      from:effects?'audio/sound':'audio/translate', ...(!effects&&!local&&{ai:'edited' as const}),
      modelName:effects?'Browser sound mix':local?'Browser voiceover':timed?'Timed dub · '+(script.language==='English'?'Kokoro':'Qwen'):'ElevenLabs Dubbing',
      prompt:clip.name+' · '+(local?recording!.name:timed?script.language:target)});
    report('Saved to your video library.');
  }
  return <div className="stack mix-form">
    <h2>{effects?'Mix a soundtrack':timed?'Dub line by line':masis?'Dub in the original voices':paid?'Translate a video':'Replace a soundtrack'}</h2>
    <fieldset disabled={busy} inert={busy} className="stack">
      {!effects&&<Segments label="Recording source" options={[['local','My recording'],['timed','Timed dub'],['masis','Auto dub'],['paid','Paid translation']]} value={mode}
        onChange={value=>change({mode:value})}/>}
      <p className="dim small">{effects?'Layer a recording over the original sound. Set its start time, skip the beginning or fade both edges.':
        timed?'Write, translate and time each line over a clip of up to five minutes.':
        masis?'Translate dialogue and keep the background sound. The finished video includes the original audio as a second track. Try a short introduction with one speaker.':
        local?'Replace the entire soundtrack with a recording from this device or Library. The new audio starts at zero and ends with the clip.':
        'ElevenLabs needs your own key. It translates speech and matches speakers where permitted. Your browser puts the new track on the original clip.'}</p>
      <div className={local?'mix-files':'stack'}>
        <MediaSlot accept="video" label="Original clip" value={clip} onChange={clip=>change({clip,voice:undefined,job:undefined,captions:undefined})}/>
        {local&&<MediaSlot accept="audio" label="New recording" value={recording} onChange={recording=>change({recording})}/>}
      </div>
      {!clip&&!paid&&!masis&&<Button onClick={example}>Try a silent night drive</Button>}
      {masis&&<>
        <Field label="Dub into"><select className="input" value={settingsDub.language} onChange={e=>editDub({language:e.target.value})}>
          {Object.entries(dubLanguages).map(([code,name])=><option key={code} value={code}>{name}</option>)}
        </select></Field>
        <Field label="Translate dialogue with"><select className="input" value={translator} onChange={e=>setTranslator(e.target.value)}>
          <option value="ollama">Ollama on this computer</option>
          <option value="lmstudio">LM Studio on this computer</option>
          <option value="openai">OpenAI with my key · paid</option>
        </select></Field>
        {online ? <>
          <p className="small dim">The local helper uses this key for this job. It sends the transcript to OpenAI for paid translation. The key stays out of saved drafts.</p>
          <Field label="OpenAI key"><input className="input" type="password" autoComplete="off" value={key}
            onChange={e=>{ setKey(e.target.value);approve(false); }}/></Field>
          <label><input type="checkbox" checked={charge} onChange={e=>approve(e.target.checked)}/> I approve sending the transcript to OpenAI and paying for translation.</label>
        </> : <p className="small dim">Start {translator==='ollama'
          ? <a href="https://ollama.com/download" target="_blank" rel="noreferrer"><u>Ollama</u></a>
          : <a href="https://lmstudio.ai/docs/developer/core/server" target="_blank" rel="noreferrer"><u>the LM Studio server</u></a>}
          {' '}with a local chat model loaded. The first available chat model translates the dialogue.</p>}
        <Field label="Wording"><select className="input" value={settingsDub.style} onChange={e=>editDub({style:e.target.value})}>
          <option value="original">Match the original</option><option value="simple">Everyday words</option><option value="formal">Formal</option>
        </select></Field>
        <details><summary>Advanced</summary><div className="stack">
          <Field label="Speakers"><select className="input" value={settingsDub.speakers} onChange={e=>editDub({speakers:e.target.value})}>
            <option value="">Detect automatically</option>
            {Array.from({length:10},(_,i)=><option key={i} value={i+1}>{i+1}</option>)}
          </select></Field>
          <label><input type="checkbox" checked={settingsDub.quick} onChange={e=>editDub({quick:e.target.checked})}/> Mix surround sound to stereo before separating dialogue (faster)</label>
          <label><input type="checkbox" checked={settingsDub.cpu} onChange={e=>editDub({cpu:e.target.checked})}/> Use CPU only (slower)</label>
        </div></details>
        <label><input type="checkbox" checked={agreed} onChange={e=>consent(e.target.checked)}/> I have permission to dub this clip and clone each speaker’s voice.</label>
      </>}
      {timed&&<TranslateEditor clip={clip} seconds={seconds} measure={measure} separate={now.separate}
        choose={separate=>change({separate})} script={script} edit={script=>{update({script});tell('');}} submit={action=>void submit(action)}/>}
      {paid&&<>
        <Field label="Dub into"><select className="input" value={target} onChange={e=>change({target:e.target.value,voice:undefined,job:undefined,captions:undefined})}>
          {Object.entries(paidLanguages).map(([code,name])=><option key={code} value={code}>{name}</option>)}
        </select></Field>
        {!service?.on&&!voice&&<ConnectSound id="elevenlabs"/>}
        {!voice&&!job&&<label><input type="checkbox" checked={agreed} onChange={e=>consent(e.target.checked)} /> I have permission from the speakers to dub this clip and authorize the ElevenLabs upload and charges.</label>}
        {job&&!voice&&<small>Collect the existing translation without a second submission. Check your projects at ElevenLabs if it failed.</small>}
        {job&&!voice&&dubFailed&&<Button onClick={()=>{consent(false);fail(false);change({job:undefined});}}>Forget failed job</Button>}
        {voice&&<Listen file={voice} label="Paid translation"/>}
      </>}
      {effects&&<MixControls value={settings} change={settings=>change({settings})}/>}
      {controls}
    </fieldset>
    {masis?<ModuleRun id="masis" title="Masis Dub · Qwen3" label={online?'Dub with paid translation':'Dub on this computer'}
      requirements="About 8.7 GB of models plus software and the translator. Allow 20 GB of disk space and 16 GB of memory. Apple silicon, Linux or Windows with FFmpeg and FFprobe."
      files={clip?{'clip.mp4':clip.blob}:{}}
      options={{...settingsDub,translator,allowed:agreed,...(online?{key,charge}:{})}}
      disabled={busy||!clip||!agreed||(online&&(!key.trim()||!charge))}
      onBusy={value=>{wait(value);if(!value){setKey('');approve(false);}}}
      onResult={async file=>{
        await addCreation(file,{kind:'video',from:'audio/translate',ai:'edited',modelName:'Masis Dub · Qwen3',
          prompt:clip!.name+' · '+dubLanguages[settingsDub.language],sourceIds:sourceIds(clip?.assetId)});
      }}/> : busy?<Button onClick={()=>control.current?.abort()}>{paid?'Stop waiting':timed?'Stop':'Stop export'}</Button>:
      <Button tone="lime" disabled={!clip || (local&&!recording) || (timed&&(!script.lines.length||!(seconds>0&&seconds<=300.05))) ||
        (paid&&!voice&&(!service?.on||(!agreed&&!job)))} onClick={()=>void submit(start)}>
        {effects?'Mix audio locally':local?'Replace audio locally':timed?'Make timed dub':voice?'Rebuild video locally':job?'Collect paid dub':'Start paid dub'}
      </Button>}
    {paid&&voice&&<Button onClick={()=>save(voice,'dub.flac')}>Download voice track</Button>}
    {paid&&captions&&<Button onClick={()=>save(captions,'dub.vtt')}>Download translated captions</Button>}
    {timed&&mix&&<><Listen file={mix} label="Dub soundtrack"/><Button onClick={()=>save(mix,'dub.wav')}>Download mixed track</Button></>}
    <small role="status">{status}</small>
  </div>;
}
