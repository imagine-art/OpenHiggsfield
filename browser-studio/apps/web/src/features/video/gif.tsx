import type { GifLoop } from '@openhiggsfield/on-device';
import { addCreation, sourceIds } from '@openhiggsfield/studio-core';
import { Button, Range, Segments, toast } from '@openhiggsfield/ui';
import { Download } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { lengthOfMedia } from '../../kit/duration.ts';
import { fileName, fromCreation, save, type Media } from '../../kit/media.ts';
import { MediaSlot } from '../../kit/media-pick.tsx';
import './gif.css';

const LONGEST = 15, SHORTEST = .2;
const SIZES = [['320', 'Small'], ['480', 'Medium'], ['720', 'Large']] as const;
const SPEEDS = [['10', '10 fps'], ['7', '14 fps'], ['5', '20 fps']] as const;
const LOOPS: readonly (readonly [GifLoop, string])[] = [['forever', 'Repeat'], ['bounce', 'Back and forth'], ['once', 'Play once']];
interface Made { url: string; blob: Blob; about: string; saved: boolean }

export const fileSize = (bytes: number) => bytes < 1e6 ? Math.max(1, Math.round(bytes / 1e3)) + ' KB' : (bytes / 1e6).toFixed(1) + ' MB';
const tenth = (n: number) => Math.round(n * 10) / 10;

export function ClipToGif({ query }: { query: URLSearchParams }) {
  const [clip, setClip] = useState<Media>();
  const [full, setFull] = useState(0);
  const [from, setFrom] = useState(0);
  const [length, setLength] = useState(3);
  const [size, setSize] = useState<(typeof SIZES)[number][0]>('480');
  const [delay, setDelay] = useState<(typeof SPEEDS)[number][0]>('7');
  const [loop, setLoop] = useState<GifLoop>('forever');
  const [made, show] = useState<Made>();
  const [busy, report] = useState<{ words: string; at: number }>();
  const [error, fail] = useState('');
  const task = useRef<AbortController | null>(null);
  const player = useRef<HTMLVideoElement>(null);
  const linked = query.get('use') ?? query.get('video');
  useEffect(() => () => task.current?.abort(), []);
  useEffect(() => () => { if (made) URL.revokeObjectURL(made.url); }, [made]);
  useEffect(() => {
    if (!linked) return;
    let active = true;
    void fromCreation(linked).then(found => {
      if (active && found?.kind === 'video') return setClip(found);
      if (found) URL.revokeObjectURL(found.url);
      if (active) fail('That clip is not in this browser’s Library. Choose another.');
    }).catch(() => { if (active) fail('Could not read this clip from Library. Check browser storage or choose a local file.'); });
    return () => { active = false; };
  }, [linked]);
  useEffect(() => {
    setFull(0);
    if (!clip) return;
    let active = true;
    void lengthOfMedia(clip.blob, 'video').then(seconds => {
      if (!active) return;
      setFull(seconds); setFrom(0); setLength(tenth(Math.max(SHORTEST, Math.min(3, seconds))));
    }, e => { if (active) fail((e as Error).message); });
    return () => { active = false; URL.revokeObjectURL(clip.url); };
  }, [clip]);
  // Play only the chosen part. Looking often enough keeps the end of the loop close to where the GIF will end.
  useEffect(() => {
    const video = player.current;
    if (!video || made) return;
    let active = true;
    // A newer start interrupts an older one, which is not a problem.
    const play = () => void video.play()?.catch(error => {
      if (active && error?.name !== 'AbortError') fail('The preview could not play. You can still make the GIF.');
    });
    video.currentTime = from; play();
    const timer = setInterval(() => {
      if (video.ended || video.currentTime >= from + length || video.currentTime < from - .1) { video.currentTime = from; play(); }
    }, 40);
    return () => { active = false; clearInterval(timer); };
  }, [from, length, full, made]);

  const pick = (next?: Media) => { setClip(next); show(undefined); fail(''); };
  const change = <T,>(set: (v: T) => void) => (v: T) => { set(v); show(undefined); fail(''); };
  const most = tenth(Math.max(SHORTEST, Math.min(LONGEST, full)));
  async function start() {
    if (!clip || !full || task.current) return;
    const job = task.current = new AbortController();
    report({ words: 'Opening your clip…', at: 0 }); fail('');
    try {
      const { clipToGif } = await import('@openhiggsfield/on-device');
      const gif = await clipToGif(clip.blob, { from, length: Math.min(length, full - from), size: Number(size), delay: Number(delay), loop }, job.signal,
        (at, words) => { if (!job.signal.aborted) report({ words, at }); });
      job.signal.throwIfAborted();
      let saved = false;
      try {
        await addCreation(gif.blob, { kind: 'image', from: 'video', modelName: 'GIF', sourceIds: sourceIds(clip.assetId), prompt: 'GIF · ' + clip.name });
        saved = true;
      } catch { toast('Library storage is full or unavailable. Download your GIF now.', { bad: true }); }
      if (job.signal.aborted) return;
      show({ url: URL.createObjectURL(gif.blob), blob: gif.blob, saved, about: `${gif.width} × ${gif.height} · ${gif.seconds.toFixed(1)} s` });
    } catch (e) {
      if (job.signal.aborted) toast('Stopped. Your clip is unchanged.');
      else fail((e as Error).message || 'Could not make a GIF from this clip. Try an MP4.');
    } finally { task.current = null; report(undefined); }
  }

  return <div className="page page-narrow clip-gif">
    <div className="page-head"><div>
      <h1 className="display page-title">Save a clip as a GIF</h1>
      <p>For chats, documents and pages that don’t play video. Your clip is not uploaded.</p>
    </div></div>
    <div className="clip-gif-view" inert={!!busy}>
      {made ? <img src={made.url} alt="Your GIF"/> : clip && full ? <video ref={player} src={clip.url} muted playsInline aria-label="The chosen part of your clip"/> :
        <MediaSlot accept="video" label="Add a clip" hint="MP4 or WebM" value={clip} onChange={pick}/>}
    </div>
    {made && <p role="status"><strong>{fileSize(made.blob.size)}</strong> · {made.about}{made.saved && ' · Saved to Library'}</p>}
    <fieldset className="clip-gif-bar" disabled={!!busy || !full}>
      <div className="clip-gif-trim">
        <Range label="Start" min={0} max={Math.max(0, tenth(full - SHORTEST))} step={.1} value={from} show={from.toFixed(1) + ' s'}
          onChange={change(v => { setFrom(v); setLength(now => tenth(Math.max(SHORTEST, Math.min(now, full - v)))); })}/>
        <Range label="Length" min={SHORTEST} max={most} step={.1} value={length} show={length.toFixed(1) + ' s'}
          onChange={change(v => { setLength(v); setFrom(now => tenth(Math.max(0, Math.min(now, full - v)))); })}/>
      </div>
      <div className="stack"><span className="label">Size</span><Segments label="Size" value={size} options={SIZES} onChange={change(setSize)}/></div>
      <div className="stack"><span className="label">Frames per second</span><Segments label="Frames per second" value={delay} options={SPEEDS} onChange={change(setDelay)}/></div>
      <div className="stack"><span className="label">Playback</span><Segments<GifLoop> label="Playback" value={loop} options={LOOPS} onChange={change(setLoop)}/></div>
      <div className="row wrap clip-gif-go">
        {clip && <Button onClick={() => pick(undefined)}>Choose another clip</Button>}
        {made ? <Button tone="lime" onClick={() => save(made.blob, fileName(clip!.name.replace(/\.\w+$/, ''), 'image/gif'))}><Download size={15}/>Download GIF</Button>
          : <Button tone="lime" disabled={!full || !!busy} onClick={() => void start()}>Make GIF</Button>}
      </div>
    </fieldset>
    {busy && <div className="clip-gif-busy" role="status">
      <span>{busy.words}</span><progress aria-label="Progress" value={busy.at} max={1}/>
      <Button onClick={() => task.current?.abort()}>Stop</Button>
    </div>}
    {error && <p role="alert">{error}</p>}
    <p className="small dim">A GIF has no sound and up to 255 colours. Shorter, smaller and slower makes a smaller file. A clip with a still background needs far less space than a moving camera.</p>
  </div>;
}
