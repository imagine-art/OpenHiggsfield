import { LOCAL_MODELS } from '@openhiggsfield/providers';
import { sources } from '@openhiggsfield/studio-core';
import { Button, Field, LinkButton, toast } from '@openhiggsfield/ui';
import { useEffect, useRef, useState } from 'react';
import { settle } from '../../kit/draft.ts';
import { appDownload, localImagine } from '../../kit/imagine-access.ts';
import { useImagineQuote } from '../../kit/imagine-quote.ts';
import { useLive } from '../../kit/live.ts';
import { fromCreation, input, save, type Media } from '../../kit/media.ts';
import { MediaSlot } from '../../kit/media-pick.tsx';
import { rateLabel } from '../../kit/rate.ts';
import { MuseTalk } from '../../kit/muse-talk.tsx';
import { Results, useMade } from '../../kit/results.tsx';
import { useSoundSession } from '../../kit/sound-session.tsx';
import { speechCut } from '../../kit/speech-cut.ts';
import { askForSource, contextOf, isOn, modelLists, run } from '../../kit/studio.ts';

const local = LOCAL_MODELS.find(m => m.id === 'lip-sync')!;
const online = 'imagineart-frame-1.0';
const frameLengths = Array.from({length:60}, (_, i) => String(i + 1));
interface Shot {
  portrait?: Media; audio?: Media; start:number; duration:string;
  aspect:string; paid:boolean; muse?:boolean; direction:string; resolution?:string;
}

export function PortraitStudio({ id, frame = false }: { id: string | null; frame?: boolean }) {
  const made = useMade(c => c.kind === 'video' && (c.model === 'lip-sync' || c.from === 'video/lip-sync'));
  return <div className="page page-narrow">
    <div className="row between wrap">
      <h1 className="display page-title">Lip sync</h1>
      <LinkButton href="#/lipsync-studio">Sync a video or portrait</LinkButton>
      <LinkButton href="#/gpu">Check GPU setup</LinkButton>
    </div>
    <p className="dim">Make a portrait speak with a short section of your recording.</p>
    <div className="portrait-grid">
      <LipSync key={(frame ? 'frame-' : '') + (id ?? 'draft')} id={id} frame={frame} standalone/>
    </div>
    {made.length > 0 && <section className="section"><div className="section-head"><h2>Your clips</h2></div><Results list={made}/></section>}
  </div>;
}

export function LipSync({portrait:external, id, standalone, frame = false}: {portrait?: Media; id?:string|null; standalone?:boolean; frame?:boolean}) {
  const {now,update,controls} = useSoundSession<Shot>(frame ? 'lip-sync-frame' : 'lip-sync',{
    duration:'5',aspect:'16:9',start:0,paid:frame,direction:'Natural expression',
  },['portrait','audio'],Boolean(standalone && !id));
  const {audio, start, paid, muse, aspect, direction} = now;
  const portrait = standalone ? now.portrait : external;
  const [pending, wait] = useState(Boolean(id));
  const [seconds, measure] = useState<number>();
  const [consent, allow] = useState(false);
  const [working, busy] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [status, tell] = useState('');
  const [preview, listen] = useState<{url:string;blob:Blob}>();
  const control = useRef<AbortController | null>(null);
  const cloud = useLive(modelLists).imagineart?.models.find(m => m.id === online && m.slots.start && m.slots.audio);
  const model = paid ? cloud : local;
  const durations = paid ? frameLengths : muse ? frameLengths.slice(0,30) : local.duration!.values;
  const duration = muse ? (durations.includes(now.duration) ? now.duration : '5') :
    paid ? now.duration : settle(now.duration, local.duration);
  const resolution = settle(now.resolution ?? '', cloud?.resolution);
  const quote = useImagineQuote(paid && cloud ? {model:cloud, prompt:direction, resolution, duration} : undefined, 1);
  const service = paid ? 'imagineart' : 'comfyui';
  const openApp = paid && !localImagine();
  const source = useLive(sources)[service];
  const connected = isOn(service);
  const remote = !paid && !muse && !/^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?(\/|$)/.test(contextOf(service).url);
  useEffect(() => {
    if (!id) return;
    let active = true;
    void fromCreation(id).then(media => {
      if (active && media?.kind === 'image') update({portrait:media});
      else {
        if (media) URL.revokeObjectURL(media.url);
        if (active) toast('Choose a portrait from your library.', { bad: true });
      }
    }).catch(e => { if (active) toast(e.message, { bad: true }); }).finally(() => { if (active) wait(false); });
    return () => { active = false; };
  }, [id]);
  // Length changes the price of a paid render, so ask again. Local renders are free.
  useEffect(() => { allow(false); }, [portrait,audio,paid,muse,source,connected,paid && start,paid && duration]);
  useEffect(() => () => control.current?.abort(), []);
  useEffect(() => { measure(undefined); }, [audio]);
  useEffect(() => { listen(undefined); }, [audio,start,duration]);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview.url); }, [preview]);
  useEffect(() => { tell(''); }, [now,portrait]);
  const invalid = !Number.isFinite(start) || start < 0;
  const short = seconds !== undefined && seconds + .02 < start + Number(duration);
  const connect = () => askForSource(paid ? 'Connect ImagineArt with your own key for paid animation.' : 'Connect ComfyUI for local lip sync.',service);
  async function make(render: boolean) {
    if (working || !audio || invalid || short) return;
    if (render && (openApp || !consent || !portrait || (paid && (!resolution || !quote)))) return;
    if (render && !connected) return connect();
    const task = new AbortController();
    control.current = task;
    busy(true);
    tell('Trimming your recording…');
    try {
      const blob = await speechCut(audio.blob,start,Number(duration),task.signal);
      task.signal.throwIfAborted();
      if (!render) {
        listen({url:URL.createObjectURL(blob),blob});
        tell('Your selection is ready.');
        return;
      }
      if (!model) throw Error('This source no longer offers portrait animation. Choose a different source.');
      if (sources.get()[service] !== source || !isOn(service)) throw Error('The connection changed. Check the source before continuing.');
      const result = await run({model, prompt:direction, start:input(portrait), duration,
        audio:{blob,name:'selection.wav',assetId:audio.assetId},
        ...(paid ? {resolution} : {aspect})}, 'video/lip-sync', {signal:task.signal,onStatus:tell});
      task.signal.throwIfAborted();
      tell(!result ? 'Nothing sent.' : result.status === 'done' ? 'Saved to your video library.' : result.error ?? 'Check your video library for progress.');
    } catch (error) {
      tell(task.signal.aborted ? 'Stopped waiting. An accepted render may still finish at the source.' : (error as Error).message);
    } finally { busy(false); }
  }
  const disabled = working || syncing || pending;
  return <>
    {standalone && <div className="stack panel">
      <h3>Your character</h3>
      {pending ? <p>Opening portrait…</p> : <div inert={disabled}>
        <MediaSlot accept="image" label="Add portrait" hint="Upload or choose from Library" value={portrait} onChange={portrait => update({portrait})}/>
      </div>}
      <p className="dim small">Use a clear, front-facing portrait. Try the singer under Examples with a recording of yourself introducing a show.</p>
      <div className="stack" inert={disabled}>{controls}</div>
    </div>}
    <div className="panel stack">
      <div className="stack" inert={disabled}>
        <h3>{paid ? 'Paid lip sync' : remote ? 'Remote lip sync' : 'Local lip sync'}</h3>
        <Field label="Render with"><select className="input" value={muse?'muse':paid?'paid':'local'} onChange={e => update({paid:e.target.value==='paid', muse:e.target.value==='muse'})}>
          <option value="paid">ImagineArt · Frame 1.0 · {rateLabel(online) ?? 'paid'}</option>
          <option value="local">ComfyUI · LTX 2.5</option>
          <option value="muse">MuseTalk · Local NVIDIA graphics</option>
        </select></Field>
        {!muse && <p className="small dim">{paid ? <>Use your key in the app. ImagineArt receives your portrait, expression and only the selected audio. <a href="https://platform.imagine.art/" target="_blank" rel="noreferrer"><u>Get your API key</u></a></>
          : <>Requires ComfyUI and the LTX community licence. <a href="#/gpu"><u>Check the model files</u></a> before rendering.</>}</p>}
        {remote && <p className="note">Your ComfyUI server is on another computer. The portrait and selected recording will be sent there.</p>}
        {!muse && !connected && <Button onClick={connect}>{paid ? 'Connect ImagineArt' : 'Connect ComfyUI'}</Button>}
        {paid && (!model || !resolution) && <p role="alert">Frame 1.0 is unavailable. Choose local animation or reconnect your source.</p>}
        <MediaSlot label="Recording" accept="audio" value={audio} onChange={audio => update({audio,start:0})} />
        {audio && <audio key={audio.url} aria-label="Original recording" src={audio.url} controls preload="metadata"
          onLoadedMetadata={e => { if (Number.isFinite(e.currentTarget.duration)) measure(e.currentTarget.duration); }}
          onError={() => tell('The player could not open this recording. Try WAV or MP3.')}/>}
        {audio && <Field label="Start in recording (seconds)"><input className="input" type="number" step=".01" min={0}
          value={Number.isFinite(start)?start:''} onChange={e=>update({start:e.target.valueAsNumber})}/></Field>}
        <select aria-label="Lip sync duration" className="input" value={duration} onChange={e => update({duration:e.target.value})}>{durations.map(s => <option key={s} value={s}>{s} {s === '1' ? 'second' : 'seconds'}</option>)}</select>
        {invalid ? <p role="alert">Choose a start time of zero or more.</p> : short ? <p role="alert" className="small">The recording is too short for this duration. Start earlier or choose a shorter shot.</p> :
          audio && <Button onClick={()=>void make(false)}>Preview selection</Button>}
        {preview && <><audio controls aria-label="Selected recording" src={preview.url}/>
          <Button onClick={()=>save(preview.blob,'selection.wav')}>Download selection</Button></>}
        {!paid && !muse && <select aria-label="Lip sync aspect" className="input" value={aspect} onChange={e => update({aspect:e.target.value})}>{local.aspect!.values.map(a => <option key={a} value={a}>{a}</option>)}</select>}
        {paid && cloud?.resolution && <Field label="Resolution">
          <select className="input" value={resolution} onChange={e => update({resolution:e.target.value})}>
            {cloud.resolution.values.map(value => <option key={value} value={value}>{value}</option>)}
          </select>
        </Field>}
        {!muse && <Field label="Expression"><input className="input" value={direction} maxLength={model?.promptMax ?? 500} onChange={e=>update({direction:e.target.value})}/></Field>}
        {paid && <p className="small" aria-live="polite">
          {quote ?? 'The total is unavailable. Check the connection and try again.'} <a href="#/rates"><u>Compare rates</u></a>
        </p>}
        <label><input type="checkbox" checked={consent} onChange={e => allow(e.target.checked)} /> I have permission to animate this person with this recording{paid ? ' and upload both to ImagineArt' : ''}.</label>
      </div>
      {working ? <Button onClick={()=>control.current?.abort()}>Stop</Button> :
        muse ? <MuseTalk from="video/lip-sync" picture={portrait} audio={audio} allowed={consent} onBusy={setSyncing}
          selection={{start,duration:Number(duration)}} disabled={disabled || invalid || short}/> :
        openApp ? <LinkButton tone="lime" href={appDownload}>Open the app to use your key</LinkButton> :
        <Button tone="lime" disabled={!audio || !portrait || !consent || invalid || short || pending || (connected && !model) || (paid && (!resolution || !quote))} onClick={() => void make(true)}>{paid ? 'Animate with ImagineArt · paid' : remote ? 'Animate on my server' : 'Animate portrait locally'}</Button>}
      <small role="status">{status}</small>
    </div>
  </>;
}
