import type { CleanStrength } from '@openhiggsfield/on-device';
import { addCreation, sourceIds } from '@openhiggsfield/studio-core';
import { Button, LinkButton, Segments, toast } from '@openhiggsfield/ui';
import { Download } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { fileName, fromCreation, save, type Media } from '../../kit/media.ts';
import { MediaSlot } from '../../kit/media-pick.tsx';
import { to } from '../../kit/router.ts';
import { decodeSpeech } from '../../kit/speech-cut.ts';
import { wave } from './voice-audio.ts';
import './clean-sound.css';

type Kind = 'audio' | 'video';
interface Result { url: string; blob: Blob; id?: string; words: string }
const LONGEST = 600;
const ABOUT: Record<CleanStrength, string> = {
  light: 'Lowers noise by up to 10 dB. The most natural sound.',
  standard: 'Lowers noise by up to 18 dB. Good for most recordings.',
  strong: 'Lowers noise by up to 28 dB. Quiet words may sound thinner.',
};

/** What changed, in words someone can check by ear. */
export function cleanSummary(before: number | null, after: number | null) {
  // Below this level, noise is hard to hear at a normal volume.
  if (before === null || before < -70) return 'This recording was already quiet between sounds, so little has changed.';
  if (after === null) return 'The background is now silent.';
  const less = Math.round(before - after);
  return less < 2 ? 'No steady background noise was found, so little has changed.' : `Quiet moments are ${less} dB quieter.`;
}

async function soundOf(source: Media, signal: AbortSignal) {
  let blob = source.blob;
  if (source.kind === 'video') {
    const { audioForMix } = await import('@openhiggsfield/on-device');
    const track = await audioForMix(blob, signal);
    if (!track) throw Error('This video has no sound to clean.');
    blob = new Blob([track.bytes]);
  }
  const sound = await decodeSpeech(blob);
  signal.throwIfAborted();
  if (sound.duration > LONGEST) throw Error('Use a file up to 10 minutes long. Trim it first.');
  if (sound.numberOfChannels <= 2) return sound;
  const stereo = new OfflineAudioContext(2, sound.length, sound.sampleRate);
  const player = stereo.createBufferSource();
  player.buffer = sound;
  player.connect(stereo.destination);
  player.start();
  return stereo.startRendering();
}

/** One player that swaps between both versions at the same moment, which makes the difference easy to hear. */
function Listen({ kind, before, after }: { kind: Kind; before: string; after: string }) {
  const [side, choose] = useState<'before' | 'after'>('after');
  const player = useRef<HTMLMediaElement | null>(null);
  const resume = useRef<{ at: number; playing: boolean } | null>(null);
  function swap(next: 'before' | 'after') {
    const el = player.current;
    if (!el || next === side) return;
    resume.current ??= { at: el.currentTime, playing: !el.paused && !el.ended };
    choose(next);
  }
  function loaded() {
    const el = player.current, last = resume.current;
    resume.current = null;
    if (!el || !last) return;
    el.currentTime = last.at;
    if (last.playing) void el.play().catch(error => {
      if (error?.name !== 'AbortError') toast('Press play to go on listening.');
    });
  }
  const props = { src: side === 'before' ? before : after, controls: true, onLoadedMetadata: loaded,
    'aria-label': side === 'before' ? 'Original sound' : 'Cleaned sound' };
  return <div className="clean-listen">
    {kind === 'video' ? <video ref={el => { player.current = el; }} playsInline {...props}/> : <audio ref={el => { player.current = el; }} {...props}/>}
    <Segments<'before' | 'after'> label="Listen to" value={side} options={[['before', 'Original'], ['after', 'Cleaned']]} onChange={swap}/>
  </div>;
}

export function CleanSound({ query }: { query: URLSearchParams }) {
  const [kind, setKind] = useState<Kind>('audio');
  const [source, setSource] = useState<Media>();
  const [strength, choose] = useState<CleanStrength>('standard');
  const [result, show] = useState<Result>();
  const [busy, report] = useState<{ words: string; at?: number }>();
  const [error, fail] = useState('');
  const task = useRef<AbortController | null>(null);
  const linked = query.get('use');
  useEffect(() => () => task.current?.abort(), []);
  useEffect(() => () => { if (source) URL.revokeObjectURL(source.url); }, [source]);
  useEffect(() => () => { if (result) URL.revokeObjectURL(result.url); }, [result]);
  useEffect(() => {
    if (!linked) return;
    let active = true;
    void fromCreation(linked).then(found => {
      if (active && found && found.kind !== 'image') { setKind(found.kind); setSource(found); return; }
      if (found) URL.revokeObjectURL(found.url);
      if (active) fail('That file is not in this browser’s Library. Choose another.');
    }).catch(() => {
      if (active) fail('Could not read this file from Library. Check browser storage or choose a local file.');
    });
    return () => { active = false; };
  }, [linked]);

  const pick = (next?: Media) => { setSource(next); show(undefined); fail(''); };
  async function start() {
    if (!source || task.current) return;
    const { signal } = task.current = new AbortController();
    const tell = (words: string, at?: number) => { if (!signal.aborted) report({ words, at }); };
    tell('Opening your file…'); fail('');
    try {
      const sound = await soundOf(source, signal);
      const { cleanSound, dubMux } = await import('@openhiggsfield/on-device');
      const input = Array.from({ length: sound.numberOfChannels }, (_, c) => sound.getChannelData(c));
      const made = await cleanSound(input, sound.sampleRate, strength, signal, at => tell('Removing noise…', at));
      const clean = new AudioBuffer({ length: sound.length, numberOfChannels: input.length, sampleRate: sound.sampleRate });
      made.channels.forEach((channel, c) => clean.copyToChannel(channel, c));
      let blob = wave(clean);
      if (source.kind === 'video') blob = await dubMux(source.blob, blob, signal, words => tell(words));
      signal.throwIfAborted();
      let id: string | undefined;
      try {
        id = (await addCreation(blob, { kind: source.kind, from: 'audio/clean', modelName: 'Noise removed', sourceIds: sourceIds(source.assetId),
          prompt: 'Noise removed · ' + source.name })).id;
      } catch { toast('Library storage is full or unavailable. Download your result now.', { bad: true }); }
      if (signal.aborted) return;
      show({ url: URL.createObjectURL(blob), blob, id, words: cleanSummary(made.before, made.after) });
    } catch (e) {
      if (signal.aborted) toast('Stopped. Your file is unchanged.');
      else fail((e as Error).message || 'Could not clean this file. Try a shorter one.');
    } finally { task.current = null; report(undefined); }
  }

  return <div className="page page-narrow clean">
    <div className="page-head"><div>
      <h1 className="display page-title">Remove background noise</h1>
      <p>Clean hiss, fans and hum from a recording or a video in this browser. Your file is not uploaded.</p>
    </div></div>
    <div className="clean-view" inert={!!busy}>
      {!source && <Segments<Kind> label="Kind of file" value={kind} options={[['audio', 'Recording'], ['video', 'Video']]} onChange={next => { setKind(next); fail(''); }}/>}
      {source && result ? <Listen key={result.url} kind={source.kind as Kind} before={source.url} after={result.url}/> : <>
        <MediaSlot key={kind} accept={kind} label={kind === 'audio' ? 'Add a recording' : 'Add a video'} hint="Up to 10 minutes" value={source} onChange={pick}/>
        {source?.kind === 'audio' && <audio controls src={source.url} aria-label="Original sound"/>}
      </>}
    </div>
    {result && <p role="status"><strong>{result.words}</strong>{result.id && ' · Saved to Library'}</p>}
    <fieldset className="clean-bar" disabled={!!busy}>
      <div className="stack">
        <Segments<CleanStrength> label="Strength" value={strength} options={[['light', 'Light'], ['standard', 'Standard'], ['strong', 'Strong']]}
          onChange={next => { if (next !== strength) { choose(next); show(undefined); fail(''); } }}/>
        <small className="dim">{ABOUT[strength]}</small>
      </div>
      <span className="grow"/>
      {result ? <>
        <Button onClick={() => pick(undefined)}>Choose another file</Button>
        {result.id && <LinkButton href={to('editor', { add: result.id })}>Open in Editing Room</LinkButton>}
        <Button tone="lime" onClick={() => save(result.blob, fileName('clean ' + source!.name.replace(/\.\w+$/, ''), result.blob.type))}><Download size={15}/>Download</Button>
      </> : <Button tone="lime" disabled={!source || !!busy} onClick={() => void start()}>Remove noise</Button>}
    </fieldset>
    {busy && <div className="clean-busy" role="status">
      <span>{busy.words}</span><progress aria-label="Progress" value={busy.at} max={1}/>
      <Button onClick={() => task.current?.abort()}>Stop</Button>
    </div>}
    {error && <p role="alert">{error}</p>}
    <p className="small dim">Made for speech over steady noise. It keeps sudden sounds such as a door or a cough, other voices and echo. Long held notes in music can be lowered too. To split a voice from music, use <a href="#/audio/voice">Clean and split speech</a>.</p>
  </div>;
}
