import { asset, assetLink } from '@openhiggsfield/studio-core';
import { Button, Dialog, LinkButton, Range, Segments, toast } from '@openhiggsfield/ui';
import { Pause, Play } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { ReactCompareSlider, ReactCompareSliderHandle } from 'react-compare-slider';
import { lengthOfMedia } from '../../kit/duration.ts';
import type { Round } from './ledger.ts';

type Slot = 0 | 1;
type View = 'pair' | 'divider';
export function Viewer({ round, loaded }: { round: Round; loaded: (i: Slot, ok: boolean) => void }) {
  const [urls, setUrls] = useState<(string | undefined)[]>();
  const [view, setView] = useState<View>('pair');
  const [zoom, enlarge] = useState<Slot>();
  const [broken, fail] = useState([false, false]);
  const [audio, listen] = useState('off');
  const [playing, setPlaying] = useState(false);
  const [lengths, duration] = useState([0, 0]);
  const [time, seek] = useState(0);
  const left = useRef<HTMLVideoElement>(null);
  const right = useRef<HTMLVideoElement>(null);
  const image = round.track === 'image';
  const length = Math.min(...lengths);
  const divider = view === 'divider';

  useEffect(() => {
    let here = true;
    void Promise.all(round.sides.map(s => assetLink(s.asset))).then(
      links => { if (here) setUrls(links); }, () => { if (here) setUrls([]); },
    );
    return () => { here = false; };
  }, [round.sides]);

  function pause() {
    left.current?.pause();
    right.current?.pause();
    setPlaying(false);
  }

  // Independent players can run to the end of each clip. Linked playback covers
  // the shared duration, keeping the shorter result from looping ahead.
  function jump(position: number) {
    seek(position);
    for (const clip of [left.current, right.current]) {
      if (clip && clip.readyState >= 1) clip.currentTime = position;
    }
  }
  async function play() {
    const a = left.current, b = right.current;
    if (!a || !b) return;
    jump(time >= length ? 0 : time);
    a.muted = audio !== 'A';
    b.muted = audio !== 'B';
    setPlaying(true);
    try { await Promise.all([a.play(), b.play()]); }
    catch (error) {
      if (left.current !== a || right.current !== b) return;
      pause();
      if ((error as Error).name !== 'AbortError') toast('Playback stopped. Try playing each clip separately.', { bad: true });
    }
  }
  function sync() {
    const a = left.current, b = right.current;
    if (!a || !b || !playing) return;
    const position = Math.min(a.currentTime, length);
    if (Math.abs(position - b.currentTime) > .08 && !b.seeking) b.currentTime = position;
    seek(position);
    if (position >= length) pause();
  }
  async function metadata(i: Slot, clip: HTMLVideoElement) {
    let seconds = clip.duration;
    // Some browser recordings only report a length after seeking to the end.
    // Probe a separate player so the result stays at the chosen frame.
    if (!Number.isFinite(seconds) || seconds <= 0) {
      const file = await asset(round.sides[i].asset);
      if (!file) return;
      try { seconds = await lengthOfMedia(file, 'video'); }
      catch {
        if ((i ? right : left).current === clip) {
          toast('Couldn’t read the clip length. Choose Side by side to play each result separately.', { bad: true });
        }
        return;
      }
    }
    if ((i ? right : left).current !== clip) return;
    duration(old => old.with(i, seconds));
    if (time > 0 && clip.paused) clip.currentTime = Math.min(time, seconds);
  }
  function player(i: Slot) {
    const url = urls?.[i], letter = i ? 'B' : 'A';
    const unavailable = () => {
      fail(old => old.with(i, true));
      loaded(i, false);
      pause();
    };
    const picture = <img src={url} draggable={false} alt={'Result ' + letter} onLoad={() => loaded(i, true)} onError={unavailable}/>;
    return <div className="arena-media">
      {!urls ? <p role="status">Opening result {letter}…</p> : !url || broken[i] ?
        <p role="alert">Can’t open result {letter}. Choose another pair or restore this file in Library.</p> :
        image ? divider ? picture : <button type="button" aria-label={'Enlarge ' + letter} onClick={() => enlarge(i)}>{picture}</button> :
        <video ref={i ? right : left} src={url} aria-label={'Result ' + letter} playsInline preload="auto"
          controls={!divider && !playing} loop={!divider && !playing} muted={audio !== letter} onPlaying={() => loaded(i, true)} onError={unavailable}
          onDurationChange={e => {
            const seconds = e.currentTarget.duration;
            if (Number.isFinite(seconds)) duration(old => old.with(i, seconds));
          }}
          onLoadedMetadata={e => void metadata(i, e.currentTarget)}
          onPause={() => { if (playing) pause(); }} onEnded={() => { if (playing) { pause(); jump(length); } }}
          onTimeUpdate={i ? undefined : sync} />}
      <b>{letter}</b>
    </div>;
  }
  const available = urls?.every(Boolean) && urls.length === 2 && !broken.some(Boolean);
  return <>
    <div className="row wrap between">
      <Segments label="Comparison view" value={view} options={[[ 'pair', 'Side by side' ], [ 'divider', 'Divider' ]]}
        onChange={next => { if (next !== view) { pause(); duration([0, 0]); setView(next); } }} />
      {divider && <p className="dim">Drag the handle or focus it and use the arrow keys.</p>}
    </div>
    {divider ? <ReactCompareSlider className="arena-divider" itemOne={player(0)} itemTwo={player(1)}
      handle={<ReactCompareSliderHandle buttonStyle={{ width: 44, height: 44, backgroundColor: '#0008' }}/>} /> :
      <div className="arena-split">{player(0)}{player(1)}</div>}
    {urls && !available && <div><LinkButton href="#/library">Open Library</LinkButton></div>}
    {!image && available && length > 0 && <div className="row wrap arena-transport">
      <Button onClick={() => playing ? pause() : void play()}>
        {playing ? <><Pause size={15}/> Pause both</> : <><Play size={15}/> Play both</>}
      </Button>
      <div className="grow"><Range label="Both clips" min={0} max={length} step={.01} value={time}
        show={time.toFixed(1) + ' / ' + length.toFixed(1) + ' s'} onChange={t => { pause(); jump(t); }}/></div>
      <select className="input" aria-label="Sound for both clips" value={audio} onChange={e => listen(e.target.value)}>
        <option value="off">Muted</option><option value="A">Listen to A</option><option value="B">Listen to B</option>
      </select>
    </div>}
    {image && zoom !== undefined && <Dialog open title={'Result ' + (zoom ? 'B' : 'A')} onClose={() => enlarge(undefined)} width={1080}>
      <img className="arena-full" src={urls?.[zoom]} alt={'Result ' + (zoom ? 'B' : 'A')}/>
    </Dialog>}
  </>;
}
