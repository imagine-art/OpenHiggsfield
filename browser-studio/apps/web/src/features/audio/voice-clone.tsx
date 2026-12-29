import { addCreation, isRunning, sourceIds, sources, stop } from '@openhiggsfield/studio-core';
import { Button, Field, Range, Segments } from '@openhiggsfield/ui';
import { useEffect, useRef, useState } from 'react';
import { useLive } from '../../kit/live.ts';
import { MediaSlot } from '../../kit/media-pick.tsx';
import { fromCreation, input, type Media } from '../../kit/media.ts';
import { Results, useMade } from '../../kit/results.tsx';
import { runBatch } from '../../kit/studio.ts';
import { ConnectSound, LatestSound, SCRIPT } from './speech-controls.tsx';
import { RecordVoice } from './voice-input.tsx';
import { cloneModel, languageCodes, languages, multilingualModel } from './voice-models.ts';
import { ModuleRun } from '../../kit/modules/index.tsx';
import './voice-tools.css';

const sampleTag = 'audio/saved-voice';
const tool = 'audio/clone';
const readAloud = 'A line of little blue boats crossed the lake this morning. I watched from the dock until the last one turned behind the island, then I put my shoes back on and walked home.';

export function VoiceClone({ initial = '' }: { initial?: string }) {
  const [sample, choose] = useState<Media>();
  const [name, rename] = useState('');
  const [allowed, permit] = useState(false);
  const [seconds, measure] = useState<number>();
  const [loading, wait] = useState(false);
  const [capturing, record] = useState(false);
  const [status, tell] = useState('');
  const [error, fail] = useState('');
  const [text, write] = useState(initial);
  const [mode, setMode] = useState('english');
  const [route, setRoute] = useState('fal');
  const [cpu, setCpu] = useState(false);
  const [localBusy, setLocalBusy] = useState(false);
  const [language, select] = useState('english');
  const [expression, express] = useState(.25);
  const [temperature, vary] = useState(.7);
  const [guidance, guide] = useState(.5);
  const [seed, repeat] = useState('');
  const [takes, count] = useState(1);
  const [pending, start] = useState(false);
  const selection = useRef(0);
  useEffect(() => () => { selection.current++; }, []);
  useEffect(() => () => { if (sample) URL.revokeObjectURL(sample.url); }, [sample]);
  const saved = useMade(c => c.from === sampleTag && c.kind === 'audio' && c.status === 'done');
  const made = useMade(c => c.from === tool);
  const latest = made.find(c => c.status === 'done' && c.assetId);
  const running = made.filter(c => isRunning(c.id) && (c.status === 'waiting' || c.status === 'running'));
  const busy = localBusy || pending || running.length > 0;
  const ready = Boolean(useLive(sources).fal?.on);
  const local = route !== 'fal', clone = route !== 'builtin';
  const multi = local || mode === 'multi';
  const model = multi ? multilingualModel : cloneModel;
  const sampleError = !sample ? '' : !/^audio\/(wav|x-wav|mpeg|mp3)$/i.test(sample.blob.type.split(';')[0]!) ?
    'Choose an MP3 or WAV file.' : sample.blob.size > 11 * 1024 * 1024 ? 'Choose a sample up to 11 MB.' :
    seconds === undefined ? 'Checking the recording…' : !Number.isFinite(seconds) ? 'The recording could not be read. Try another MP3 or WAV.' :
    seconds < 10 || seconds > 180 ? 'Choose a sample between 10 seconds and 3 minutes.' : '';
  const canUse = sample && !sampleError && allowed && !loading && !capturing && !busy;
  const savedVoice = saved.find(c => c.assetId === sample?.assetId);

  function useSample(next?: Media, title = '') {
    selection.current++;
    choose(next); rename(title); permit(false); measure(undefined);
    fail(''); tell(''); wait(false);
  }
  async function open(id: string) {
    if (!id) { useSample(); return; }
    permit(false); wait(true);
    const token = ++selection.current;
    try {
      const voice = await fromCreation(id);
      if (selection.current !== token) { if (voice) URL.revokeObjectURL(voice.url); return; }
      if (voice?.kind !== 'audio') throw Error('The saved recording is missing. Choose a new sample.');
      useSample(voice, saved.find(c => c.id === id)?.prompt);
    } catch (reason) {
      if (selection.current === token) { fail((reason as Error).message); wait(false); }
    }
  }

  async function save() {
    if (!sample || !canUse || !name.trim()) return;
    const token = ++selection.current;
    wait(true); fail('');
    try {
      const item = await addCreation(sample.blob, { kind: 'audio', from: sampleTag, prompt: name.trim(), modelName: 'Saved voice sample' });
      if (token === selection.current) {
        choose({ ...sample, assetId: item.assetId });
        tell('Voice sample saved in Library. You can pick it again in this browser.');
      }
    } catch { if (token === selection.current) fail('Could not save the sample. Check your browser storage and try again.'); }
    finally { if (token === selection.current) wait(false); }
  }

  async function make() {
    if (local || !sample || !canUse || !ready || !text.trim() || text.length > model.promptMax!) return;
    fail(''); tell(''); start(true);
    try {
      const jobs = runBatch({ model, prompt: text, audio: input(sample),
        seed: seed ? Number(seed) : undefined,
        extras: { exaggeration: String(expression), temperature: String(temperature),
          ...(multi ? { custom_audio_language: language, cfg_scale: String(guidance) } : { cfg: String(guidance) }) },
      }, tool, takes);
      if (!jobs.length) return;
      const results = await Promise.all(jobs);
      const kept = results.filter(c => c.status === 'done').length;
      if (kept) tell(`Saved ${kept} of ${takes} takes to Library.`);
      if (kept < takes) fail('Check each unfinished take below and review your fal history before trying again.');
    } catch (reason) { fail((reason as Error).message + ' Check your fal history before trying again.'); }
    finally { start(false); }
  }

  return <div className="page page-narrow voice-tool">
    <header className="page-head">
      <div><h1 className="display page-title">Clone a voice</h1>
        <p>Make a recording of your script using a voice you have permission to copy.</p></div>
      <a href="#/audio/qwen" className="btn btn-soft">Clone or design locally</a>
      <a href="#/text-to-speech" className="btn btn-soft">Use a built-in voice</a>
    </header>
    <fieldset disabled={busy || capturing || loading} className="panel">
      <Segments label="Chatterbox voice" value={route}
        options={[['fal', 'Clone with fal · paid'], ['clone', 'Clone locally'], ['builtin', 'Local narrator']]}
        onChange={next => {
          setRoute(next); permit(false); tell(''); fail('');
          const multilingual = next !== 'fal' || mode === 'multi';
          express(multilingual ? .5 : .25); vary(multilingual ? .8 : .7); guide(.5);
        }}/>
    </fieldset>
    <div className="voice-columns">
      {!clone ? <section className="panel stack">
        <h2>Built-in voice</h2>
        <p>Choose a language and write a short script. The narrator uses the voice included with Chatterbox.</p>
        <Button onClick={() => write(SCRIPT)} disabled={busy}>Try a sample script</Button>
      </section> :
      <section className="panel stack">
        <h2>Voice sample</h2>
        <p className="dim small">Record one speaker in a quiet room or choose an MP3 or WAV. Use 10 seconds to 3 minutes, up to 11 MB.</p>
        <details><summary>Example to read aloud</summary><p>{readAloud}</p></details>
        <fieldset className="stack" disabled={busy || loading || capturing}>
          {saved.length > 0 && <Field label="Saved voices"><select className="input" value={savedVoice?.id ?? ''} onChange={e => void open(e.target.value)}>
            <option value="">New sample</option>
            {saved.map(c => <option key={c.id} value={c.id}>{c.prompt}</option>)}
          </select></Field>}
          <MediaSlot label="Choose a voice sample" accept="audio" value={sample} onChange={value => { if (!busy && !capturing && !loading) useSample(value); }}/>
        </fieldset>
        {!busy && !loading && <RecordVoice onBusy={record} onReady={useSample}/>}
        {sample && <audio key={sample.url} src={sample.url} aria-label="Sample playback" controls preload="metadata"
          onLoadedMetadata={e => measure(e.currentTarget.duration)} onError={() => measure(NaN)}/>}
        {sampleError && <small className="note">{sampleError}</small>}
        {sample && <fieldset className="stack" disabled={busy || loading || capturing}>
          <label><input type="checkbox" checked={allowed} onChange={e => permit(e.target.checked)}/> This is my voice or I have the speaker’s permission to save and clone it.</label>
          {!savedVoice && <>
            <Field label="Voice name"><input className="input" placeholder="For example, Studio narration" value={name} maxLength={80} onChange={e => rename(e.target.value)}/></Field>
            <Button disabled={!canUse || !name.trim()} onClick={() => void save()}>Save sample for reuse</Button>
          </>}
          <p className="dim small">Saved samples stay in this browser. Remove them in <a href="#/assets"><u>Library</u></a> and empty Trash to delete them permanently.</p>
        </fieldset>}
      </section>}
      <section className="panel stack">
        <h2>New recording</h2>
        {local ? <p className="dim small">Make one watermarked take on your computer. Choose the language of your script.</p> :
          <p className="dim small">Chatterbox uses your fal key. Each take sends the sample and text to fal for a separate paid request.</p>}
        {!local && !ready && <ConnectSound id="fal"/>}
        <fieldset className="stack" disabled={busy}>
          {!local && <Segments label="Speech model" value={mode} options={[['english', 'English'], ['multi', 'Multilingual']]}
            onChange={next => { setMode(next); express(next === 'multi' ? .5 : .25); vary(next === 'multi' ? .8 : .7); guide(.5); }}/>}
          {multi && <Field label={local ? 'Script language' : 'Language of the recording'}><select className="input" value={language} onChange={e => select(e.target.value)}>
            {languages.map(id => <option key={id} value={id}>{id[0]!.toUpperCase() + id.slice(1)}</option>)}
          </select></Field>}
          <Field label="Script"><textarea className="input" placeholder={SCRIPT} rows={5} value={text} onChange={e => write(e.target.value)}/></Field>
          <div className="row wrap between"><small className={text.length > model.promptMax! ? 'bad-text' : 'dim'}>{text.length} / {model.promptMax} characters</small>
            <Button size="small" onClick={() => write(text ? '' : SCRIPT)}>{text ? 'Clear text' : 'Use example'}</Button></div>
          <Range label="Expression" min={multi ? .25 : 0} max={multi ? 2 : 1} step={.05} value={expression} onChange={express}/>
          {!local && <Field label="Takes"><select className="input" value={takes} onChange={e => count(Number(e.target.value))}>
            {[1,2,3,4].map(n => <option key={n}>{n}</option>)}
          </select></Field>}
          <details><summary>Advanced</summary><div className="stack">
            {local && <label><input type="checkbox" checked={cpu} onChange={e => setCpu(e.target.checked)}/> Use CPU only (slower)</label>}
            <Range label="Variation" min={.05} max={2} step={.05} value={temperature} onChange={vary}/>
            <Range label="Guidance" min={multi ? 0 : .1} max={1} step={.05} value={guidance} onChange={guide}/>
            <Field label="Seed"><input className="input" inputMode="numeric" placeholder="Random" value={seed} onChange={e => repeat(e.target.value.replace(/\D/g,'').slice(0,9))}/></Field>
            <a href="https://github.com/resemble-ai/chatterbox/blob/master/LICENSE" target="_blank" rel="noreferrer">Chatterbox · MIT licence</a>
          </div></details>
        </fieldset>
        {local ? <ModuleRun id="chatterbox" title="Chatterbox" label="Make a local recording"
          requirements="About 3.2 GB of models plus software. Allow 12 GB of disk space and 8 GB of memory. Apple silicon, Linux or Windows with Git."
          options={{ clone, allowed, text, language: languageCodes[language], expression, temperature, guidance, seed, cpu }}
          files={clone && sample ? { 'voice.wav': sample.blob } : {}}
          disabled={busy || (clone && !canUse) || !text.trim() || text.length > model.promptMax!}
          onBusy={setLocalBusy} onResult={async file => {
            await addCreation(file, { kind: 'audio', from: tool, prompt: text, modelName: 'Chatterbox · ' + language,
              sourceIds: sourceIds(clone ? sample?.assetId : undefined) });
          }}/> : busy ? <div className="stack"><p role="status">{running[0]?.note || 'Preparing takes…'}</p>
          {running.length > 0 && <Button onClick={() => running.forEach(c => stop(c.id))}>Stop waiting for all takes</Button>}</div> :
          <Button tone="lime" disabled={!ready || !canUse || !text.trim() || text.length > model.promptMax!} onClick={() => void make()}>Generate {takes > 1 ? takes + ' paid takes' : 'paid take'}</Button>}
        {status && <p role="status">{status}</p>}
        {error && <p role="alert" className="bad-text">{error}</p>}
      </section>
    </div>
    {made.length > 0 && <section className="section"><div className="section-head"><h2>Your takes</h2></div>
      {latest && <LatestSound sound={latest}/>}<Results list={made}/></section>}
  </div>;
}
