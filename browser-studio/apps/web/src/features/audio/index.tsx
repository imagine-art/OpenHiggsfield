import { browserSpeech, providerById } from '@openhiggsfield/providers';
import { edits, isRunning, stop } from '@openhiggsfield/studio-core';
import { Button, Pick, Segments } from '@openhiggsfield/ui';
import { AudioWaveform, Languages, Mic, Music, Sparkles } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { PageProps } from '../../features.ts';
import { GenerateButton, SettingChips } from '../../kit/composer.tsx';
import { useDraft } from '../../kit/draft.ts';
import { useLive } from '../../kit/live.ts';
import { MediaSlot } from '../../kit/media-pick.tsx';
import { ModelChip } from '../../kit/model-pick.tsx';
import { audioTab } from '../../kit/model-route.ts';
import { Results, useMade } from '../../kit/results.tsx';
import { go } from '../../kit/router.ts';
import { isOn, run } from '../../kit/studio.ts';
import { Translate } from './translate.tsx';
import { VoiceSync } from './voice-sync.tsx';
import { Cards } from './cards.tsx';
import { VoiceStudio } from './voice-studio.tsx';
import { VoiceClone } from './voice-clone.tsx';
import { Dialogue } from './dialogue.tsx';
import { CleanSound } from './clean-sound.tsx';
import { Audition, ConnectSound, LatestSound, SCRIPT } from './speech-controls.tsx';
import './audio.css';

type Tab = 'speech' | 'change' | 'sound' | 'music' | 'translate';
const WORDS: Record<Tab, { title: string; hint: string; about: string }> = {
  speech: { title: 'Give it a voice', hint: SCRIPT, about: 'Choose a voice and turn your script into a recording you can download.' },
  change: { title: 'Same words, new voice', hint: '', about: 'Keep the performance and replace the voice in a recording you have permission to use.' },
  sound: { title: 'Any sound you can name', hint: 'Heavy wooden door, slow creak, echo in a stone hall', about: 'Describe a sound and choose how long it should last.' },
  music: { title: 'Music for the scene', hint: 'Slow piano, warm tape noise, a cello joins later', about: 'Describe the instruments, the pace and the feeling.' },
  translate: { title: 'One voice, many languages', hint: '', about: 'Replace a soundtrack with your own recording or translate the voices in a clip.' },
};

export default function AudioPage({ path, query }: PageProps) {
  if (path[0] === 'cards') return <Cards/>;
  if (path[0] === 'voice' || path[0] === 'qwen') return <VoiceStudio key={path[0]} clone={path[0] === 'qwen'}/>;
  if (path[0] === 'lip-sync') return <VoiceSync key={query.toString()} query={query}/>;
  if (path[0] === 'clone') return <VoiceClone key={query.toString()} initial={query.get('prompt') ?? ''}/>;
  if (path[0] === 'dialogue') return <Dialogue/>;
  if (path[0] === 'clean') return <CleanSound key={query.toString()} query={query}/>;
  return <SoundEditor key={path[0] + '?' + query.toString()} path={path} query={query}/>;
}

function SoundEditor({ path, query }: PageProps) {
  const tab = (path[0] && Object.hasOwn(WORDS, path[0]) ? path[0] : 'speech') as Tab;
  const draft = useDraft({ kind: 'audio', from: `audio/${tab}`, keep: `audio/${tab}`,
    filter: model => audioTab(model) === tab && (!model.slots.audio?.required || tab === 'change'),
    prompt: query.get('prompt') ?? '', model: query.get('model') ?? undefined });
  const effects = tab === 'sound' && query.get('mode') !== 'generate';
  const mix = tab === 'translate' || effects;
  const made = useMade(c => effects ? c.from === 'audio/sound' && c.kind === 'video' :
    tab === 'translate' ? c.from === 'audio/translate' : c.kind === 'audio');
  const latest = made.find(c => c.status === 'done' && c.assetId && c.kind === 'audio');
  const words = WORDS[tab];
  const m = draft.model;
  const provider = providerById(m?.provider ?? 'elevenlabs')!;
  const connected = m && isOn(provider.id);
  const local = m?.provider === browserSpeech.provider;
  const speed = local && m.extras.find(e => e.key === 'speed');
  const edit = useLive(edits.items).find(e => e.id === query.get('edit') && tab === 'speech');
  const active = !mix && made.find(c => c.from === draft.from && isRunning(c.id) && (c.status === 'waiting' || c.status === 'running'));
  const recording = draft.slots.audio;
  const [allowed, allow] = useState(false);
  const [problem, fail] = useState('');
  const [sending, wait] = useState(false);
  useEffect(() => { allow(false); }, [m?.provider, m?.id]);
  useEffect(() => () => { if (recording) URL.revokeObjectURL(recording.url); }, [recording]);
  const blocked = tab === 'change' ? (!recording || !allowed ? 'Choose a recording and confirm permission.' : '') :
    m?.promptRequired && !draft.prompt.trim() ? 'Add some words first.' :
    m?.promptMax && draft.prompt.length > m.promptMax ? `Shorten this to ${m.promptMax} characters.` : '';
  async function send() {
    if (sending || blocked || active || !connected) return;
    // Read the script exactly as written. @handles in a script must never
    // expand into visual character instructions or send their pictures.
    const request = draft.request(draft.prompt);
    if (!request) return;
    const here = location.hash;
    fail(''); wait(true);
    try {
      const sound = await run(request, draft.from);
      if (edit && sound?.status === 'done' && location.hash === here) go('editor/' + encodeURIComponent(edit.id), { add: sound.id });
    } catch (reason) { fail((reason as Error).message || 'Could not make the recording. Check the source and try again.'); }
    finally { wait(false); }
  }

  return <div className="split"><aside className="side audio-panel"><div className="side-body">
    <Segments label="Kind of sound" look="tabs" value={tab}
      options={[['speech', 'Speech'], ['change', 'Voice change'], ['sound', 'Sounds'], ['music', 'Music'], ['translate', 'Translate']]}
      onChange={t => go(t === 'speech' ? 'audio' : `audio/${t}`)} />
    {tab === 'sound' && <Segments label="Sound tools" value={effects ? 'mix' : 'generate'}
      options={[['mix','Mix with video'], ['generate','Generate a sound']]}
      onChange={value => go('audio/sound', value === 'mix' ? {} : { mode: 'generate' })} />}
    {mix ? <Translate effects={effects} /> : <>
      <p className="dim small">{words.about}</p>
      {(tab === 'speech' || tab === 'change') && <nav className="voice-links" aria-label="Voice tools">
        <a href="#/audio/dialogue">Two speakers</a>
        <a href="#/audio/voice">Record and edit</a>
        <a href="#/audio/clean">Remove noise</a>
        <a href="#/audio/qwen">Local clone or design</a>
        <a href="#/voice-cloning">Clone a voice</a>
        <a href="#/lipsync-studio">Lip sync</a>
      </nav>}
      {(tab === 'speech' || tab === 'music') && <a className="btn btn-soft" href="#/audio/cards">Make a greeting card</a>}
      {m && <ModelChip draft={draft} look="row" />}
      {draft.unknownModel && <p className="note small" role="status">The linked model is unavailable. Review the selected model before generating.</p>}
      {local && <p className="note small">{m.about}</p>}
      {!provider.local && <p className="small dim">{provider.name} receives your {tab === 'change' ? 'recording' : 'text'} and may charge your account.</p>}
      {!connected && (m || !isOn(provider.id) ? <ConnectSound id={provider.id}/> :
        <p className="note small" role="alert">This account has no model for this tool. <a href="#/sources">Check connected services</a>.</p>)}
      {tab === 'change' && <>
        <MediaSlot accept="audio" label="Your recording" value={recording} onChange={x => { draft.setSlot('audio', x); allow(false); }} />
        {recording && <audio controls src={recording.url} aria-label="Original recording"/>}
        <label className="small"><input type="checkbox" checked={allowed} onChange={e => allow(e.target.checked)} /> I have permission to use this recording and voice.</label>
      </>}
      {m?.voice && <div className="row between"><span className="label">Voice</span>
        <Pick label="Voice" value={draft.now.voice} values={m.voice.values} names={m.voice.labels}
          onChange={voice => { draft.set({ voice }); allow(false); }} icon={<Mic size={14} />} /></div>}
      {speed && <div className="row between"><span className="label">Speed</span>
        <Pick label="Speed" value={draft.now.extras.speed!} values={speed.values} names={speed.labels}
          onChange={speed => draft.set({ extras: { ...draft.settings.extras, speed } })} /></div>}
      {tab !== 'change' && <>
        <div className="prompt-box">
          <div className="prompt"><textarea aria-label="Prompt" rows={5} placeholder={words.hint}
            value={draft.prompt} onChange={e => draft.setPrompt(e.target.value)} /></div>
          <div className="row wrap between">
            <span className="faint small">{draft.prompt.length}{m?.promptMax ? ` / ${m.promptMax}` : ''} characters</span>
            <Button size="small" onClick={() => draft.setPrompt(draft.prompt ? '' : words.hint)}>{draft.prompt ? 'Clear text' : 'Use example'}</Button>
          </div>
        </div>
        {speed && <Audition voice={draft.now.voice} speed={draft.now.extras.speed!} text={draft.prompt} disabled={Boolean(active)}/>}
      </>}
      {!local && <div className="row wrap"><SettingChips draft={draft} /></div>}
    </>}
  </div>
  {!mix && connected && <div className="side-foot">
    {problem && <p role="alert" className="bad-text">{problem}</p>}
    {edit && <span className="small cut">Editing room · {edit.name}</span>}
    {active ? <>
      <span className="small dim" role="status">{active.note || 'Starting'}</span>
      <Button onClick={() => stop(active.id)}>{local ? 'Stop speech' : 'Stop waiting'}</Button>
    </> : <GenerateButton draft={{ sending }} blocked={blocked} onClick={() => void send()}>{edit ? 'Generate and add to edit' : 'Generate'}</GenerateButton>}
  </div>}</aside>
  <div className="main">{made.length ? <>
    <h1 className="section-title">{effects ? 'Your video mixes' : tab === 'translate' ? 'Your dubbed videos' : 'Your sounds'}</h1>
    <div style={{ height: 14 }} />
    {latest && <LatestSound sound={latest}/>}
    <Results list={made} />
  </> : <div className="audio-hero">
    <div className="bars" aria-hidden>{Array.from({ length: 56 }, (_, i) => <i key={i} style={{ '--h': `${18 + Math.abs(Math.sin(i * 0.55) * Math.cos(i * 0.21)) * 82}%`, '--d': `${(i % 11) * -0.13}s` } as React.CSSProperties} />)}</div>
    <h1 className="display page-title">{effects ? 'Sound in sync' : words.title}</h1>
    <p className="dim">{effects ? 'Keep the original sound and make room for dialogue, ambience or effects. Everything stays on this device.' : words.about}</p>
    <div className="audio-kinds">{([[Mic, 'Speech', 'text-to-speech'], [AudioWaveform, 'Voice change', 'audio/change'], [Sparkles, 'Sounds', 'audio/sound'], [Music, 'Music', 'audio/music'], [Languages, 'Translate', 'audio/translate']] as const)
      .map(([Icon, name, href]) => <a key={name} href={`#/${href}`} className="panel"><Icon size={20} />{name}</a>)}</div>
  </div>}</div></div>;
}
