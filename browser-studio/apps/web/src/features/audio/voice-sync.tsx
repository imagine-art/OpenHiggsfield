import type { GenerateRequest } from '@openhiggsfield/contracts';
import { browserSpeech, LOCAL_MODELS } from '@openhiggsfield/providers';
import { sources } from '@openhiggsfield/studio-core';
import { Button, Field, Range, Segments } from '@openhiggsfield/ui';
import { useEffect, useRef, useState } from 'react';
import { useAsset, useLive } from '../../kit/live.ts';
import { MediaSlot } from '../../kit/media-pick.tsx';
import { MuseTalk } from '../../kit/muse-talk.tsx';
import { fromCreation, input, type Media } from '../../kit/media.ts';
import { Results, useMade } from '../../kit/results.tsx';
import { to } from '../../kit/router.ts';
import { run } from '../../kit/studio.ts';
import { ConnectSound, SCRIPT } from './speech-controls.tsx';
import { RecordVoice } from './voice-input.tsx';
import { portraitModel, syncModel } from './voice-models.ts';
import './voice-tools.css';

const localModel = LOCAL_MODELS.find(m => m.id === 'lip-sync')!;
const tool = 'audio/lip-sync';
const track = tool + '/speech';

export function VoiceSync({ query }: { query: URLSearchParams }) {
  const [kind, choose] = useState(query.has('video') ? 'video' : 'image');
  const [paidPhoto, hosted] = useState(false);
  const [muse, setMuse] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [image, portrait] = useState<Media>();
  const [video, movie] = useState<Media>();
  const [file, select] = useState<Media>();
  const [seconds, measure] = useState<number>();
  const [text, write] = useState(query.get('prompt') || SCRIPT);
  const [voice, speaker] = useState(browserSpeech.voice!.initial!);
  const [speed, pace] = useState('1');
  const [aspect, shape] = useState(localModel.aspect!.initial!);
  const [duration, length] = useState('3');
  const [motion, describe] = useState('The speaker looks into the camera and gives a small smile.');
  const [loop, repeat] = useState('pingpong');
  const [guidance, guide] = useState(1);
  const [allowed, permit] = useState(false);
  const [capturing, record] = useState(false);
  const [opening, wait] = useState(Boolean(query.get('audio') || query.get('ref') || query.get('video')));
  const [task, working] = useState('');
  const [status, tell] = useState('');
  const [error, fail] = useState('');
  const job = useRef<AbortController | null>(null);
  const clip = kind === 'video';
  const picture = clip ? video : image;
  const model = clip ? syncModel : paidPhoto ? portraitModel : localModel;
  const local = !muse && model === localModel;
  const ready = Boolean(useLive(sources)[model.provider]?.on);
  const made = useMade(c => c.from === tool);
  const latest = made.find(c => c.status === 'done' && c.assetId);
  const link = useAsset(latest?.assetId);
  const busy = Boolean(task || opening || capturing || syncing);
  const issue = !file ? '' : seconds === undefined ? 'Checking the recording…' :
    !Number.isFinite(seconds) || seconds <= 0 ? 'Choose a playable recording, such as an MP3 or WAV.' :
    muse && (seconds < .25 || seconds > 30.02) ? 'Use a recording between 0.25 and 30 seconds with MuseTalk.' :
    local && seconds + .02 < Number(duration) ? 'The recording is too short. Choose a shorter clip or add more speech.' :
    !local && !muse && !/^audio\/(mpeg|mp3|ogg|wav|x-wav|mp4|aac|x-m4a)$/i.test(file.blob.type.split(';')[0]!) ?
      'Choose an MP3, OGG, WAV, M4A or AAC file.' : '';
  const wrongPhoto = Boolean(!muse && !clip && paidPhoto && image && !/^image\/(png|jpeg|webp)$/i.test(image.blob.type));
  const canStart = !busy && ready && file && picture && allowed && !issue && !wrongPhoto;
  const changeVoice = (value?: Media) => { permit(false); measure(undefined); select(value); };
  useEffect(() => () => { if (file) URL.revokeObjectURL(file.url); }, [file]);
  useEffect(() => () => { if (image) URL.revokeObjectURL(image.url); }, [image]);
  useEffect(() => () => { if (video) URL.revokeObjectURL(video.url); }, [video]);
  useEffect(() => {
    let here = true;
    async function open() {
      for (const [key, type, set] of [['audio', 'audio', changeVoice], ['ref', 'image', portrait], ['video', 'video', movie]] as const) {
        const id = query.get(key);
        if (!id) continue;
        try {
          const media = await fromCreation(id);
          if (here && media?.kind === type) set(media);
          else {
            if (media) URL.revokeObjectURL(media.url);
            if (here) fail('A linked file is missing. Choose it again from Library or this device.');
          }
        } catch { if (here) fail('Could not open a linked file. Upload it again.'); }
      }
      if (here) wait(false);
    }
    void open();
    return () => { here = false; };
  }, [query]);

  async function make(speech: boolean) {
    if (busy || job.current || (!speech && !canStart)) return;
    const control = new AbortController();
    job.current = control;
    working(speech ? track : tool); fail(''); tell('Preparing…');
    try {
      const request: GenerateRequest = speech ? { model: browserSpeech, prompt: text, voice, extras: { speed } } : {
        model, prompt: local ? motion : '', audio: input(file),
        ...(clip ? { video: input(video), extras: { loop_mode: loop, guidance_scale: String(guidance) } } :
          { start: input(image), ...(local ? { aspect, duration } : {}) }),
      };
      const result = await run(request, speech ? track : tool, { signal: control.signal, onStatus: tell });
      control.signal.throwIfAborted();
      if (!result) { tell('Nothing sent.'); return; }
      if (result.status !== 'done') throw Error(result.error || 'The model returned no file. Check its setup.');
      if (speech) {
        const media = await fromCreation(result.id);
        if (!media) throw Error('Could not open the speech. Check Library and try again.');
        changeVoice(media);
      }
      tell(speech ? 'Speech saved in Library and selected below.' : 'Clip saved in Library.');
    } catch (reason) {
      tell('');
      fail((control.signal.aborted ? 'Stopped.' : (reason as Error).message) +
        (!speech && !local ? ' Check your fal history before making another paid request.' : ''));
    } finally { job.current = null; working(''); }
  }

  return <div className="page page-narrow voice-tool">
    <header className="page-head"><div>
      <h1 className="display page-title">Lip sync</h1>
      <p>Make a portrait talk or match a speaker in a video to a new recording.</p>
    </div><a href="#/video/lip-sync" className="btn btn-soft">Trim and animate a portrait</a><a href="#/audio" className="btn btn-soft">Audio</a></header>
    <div className="voice-columns">
      <section className="panel stack">
        <h2>Picture or clip</h2>
        <fieldset className="stack" disabled={busy}>
          <Segments label="Starting media" value={kind} options={[['image', 'Portrait'], ['video', 'Video']]} onChange={value => { choose(value); permit(false); }}/>
          <MediaSlot key={kind} label={clip ? 'Choose a video' : 'Choose a portrait'} value={picture} accept={clip ? 'video' : 'image'}
            hint="Use a clear view of one face" onChange={value => { if (!busy) { (clip ? movie : portrait)(value); permit(false); } }}/>
          <Field label={clip ? 'Video model' : 'Portrait model'}><select className="input" value={muse ? 'muse' : clip || paidPhoto ? 'paid' : 'local'}
            onChange={e => { setMuse(e.target.value === 'muse'); if (!clip) hosted(e.target.value === 'paid'); permit(false); }}>
            {!clip && <option value="local">LTX 2.5 · On your computer</option>}
            <option value="muse">MuseTalk · Local NVIDIA graphics</option>
            <option value="paid">{clip ? 'LatentSync' : 'Sync 3'} · Paid with fal</option>
          </select></Field>
          {wrongPhoto && <p role="alert" className="note">Choose a JPEG, PNG or WebP portrait.</p>}
          {muse ? <p className="dim small">Use a front-facing speaker. The lip movement follows your entire recording.</p> : local ? <>
            <p className="dim small">Requires ComfyUI with LTX 2.5 and its community licence. The video uses the beginning of your recording. <a href="#/gpu"><u>Check installed models</u></a></p>
            <Field label="Frame shape"><select className="input" value={aspect} onChange={e => shape(e.target.value)}>
              {localModel.aspect!.values.map(id => <option key={id}>{id}</option>)}
            </select></Field>
            <Field label="Clip length"><select className="input" value={duration} onChange={e => length(e.target.value)}>
              {localModel.duration!.values.map(id => <option key={id} value={id}>{id} seconds</option>)}
            </select></Field>
            <Field label="Expression and movement"><textarea className="input" value={motion} onChange={e => describe(e.target.value)}/></Field>
          </> : <>
            <p className="dim small">{model.name} uses your fal key. Sending your {clip ? 'video' : 'photo'} and recording to fal costs money.</p>
            {clip && <>
              <Field label="When speech is longer than the video"><select className="input" value={loop} onChange={e => repeat(e.target.value)}>
                <option value="pingpong">Play back and forth</option><option value="loop">Repeat from the start</option>
              </select></Field>
              <details><summary>Advanced</summary>
                <Range label="Guidance" min={1} max={2} step={.05} value={guidance} onChange={guide}/>
                <a href="https://github.com/bytedance/LatentSync/blob/main/LICENSE" target="_blank" rel="noreferrer">LatentSync · Apache 2.0 licence</a>
              </details>
            </>}
          </>}
        </fieldset>
        {!muse && !ready && <ConnectSound key={model.provider} id={model.provider}/>}
      </section>
      <section className="panel stack">
        <h2>Voice track</h2>
        <fieldset className="stack" disabled={busy}>
          <details open={!file && !opening}>
            <summary>Make speech from a script</summary>
            <div className="stack">
              <p className="dim small">{browserSpeech.about}</p>
              <Field label="Spoken words"><textarea className="input" rows={4} maxLength={browserSpeech.promptMax} value={text} onChange={e => write(e.target.value)}/></Field>
              <Field label="Voice"><select className="input" value={voice} onChange={e => speaker(e.target.value)}>
                {browserSpeech.voice!.values.map(id => <option key={id} value={id}>{browserSpeech.voice!.labels?.[id]}</option>)}
              </select></Field>
              <Field label="Speed"><select className="input" value={speed} onChange={e => pace(e.target.value)}>
                {browserSpeech.extras[0]!.values.map(id => <option key={id} value={id}>{id}×</option>)}
              </select></Field>
              <Button disabled={!text.trim()} onClick={() => void make(true)}>Make and select speech</Button>
            </div>
          </details>
          <MediaSlot label="Choose a recording" hint="Upload or open Library" accept="audio" value={file} onChange={value => { if (!busy) changeVoice(value); }}/>
        </fieldset>
        {!task && !opening && !syncing && <RecordVoice onReady={changeVoice} onBusy={record}/>}
        {file && <audio controls key={file.url} aria-label="Selected recording" preload="metadata" src={file.url}
          onLoadedMetadata={e => measure(e.currentTarget.duration)} onError={() => measure(NaN)}/>}
        {issue && <p role="alert" className="note">{issue}</p>}
        <label><input type="checkbox" disabled={busy || !file || !picture} checked={allowed} onChange={e => permit(e.target.checked)}/> I have permission to animate this person with this recording.</label>
        {status && <p role="status">{status}</p>}
        {error && <p role="alert" className="bad-text">{error}</p>}
        {task ? <Button onClick={() => job.current?.abort()}>{task === track ? 'Stop speech' : 'Stop waiting'}</Button> :
          muse ? <MuseTalk from="audio/lip-sync" picture={picture} audio={file} allowed={allowed}
            disabled={busy || Boolean(issue)} onBusy={setSyncing}/> :
          <Button tone="lime" disabled={!canStart} onClick={() => void make(false)}>{local ? 'Animate portrait locally' : 'Make paid clip'}</Button>}
      </section>
    </div>
    {made.length > 0 && <section className="section"><div className="section-head"><h2>Your clips</h2>
      {latest && <a href={to('editor', { add: latest.id })} className="btn btn-soft">Edit latest clip</a>}
    </div>
    {link && <video className="voice-video" src={link} controls playsInline/>}
    <Results list={made}/></section>}
  </div>;
}
