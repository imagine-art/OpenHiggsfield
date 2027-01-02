import type { Shot } from '@openhiggsfield/contracts';
import { Button, toast } from '@openhiggsfield/ui';
import { useEffect, useState } from 'react';
import { beatCuts, readBeat, type Beat, type BeatPlan } from '../../kit/beats.ts';
import { BeatTempo, type BeatGroup } from '../../kit/beat-tempo.tsx';
import type { DraftSound } from './sound.tsx';

export const seconds = (n: number) => String(Math.round(n * 100) / 100);

/** Beats, the soundtrack and old and new cuts on one line. */
function BeatStrip({ plan, before, bpm, anchor, every, music }: {
  plan: BeatPlan; before: number[]; bpm: number; anchor: number; every: number; music: [number, number];
}) {
  const end = Math.max(plan.cuts.at(-1)!, before.reduce((a, b) => a + b, 0), .01);
  const x = (t: number) => (t / end * 1000).toFixed(1);
  const period = 60 / bpm, ticks: [number, boolean][] = [];
  for (let k = Math.ceil(-anchor / period); anchor + k * period <= end && ticks.length < 2000; k++) ticks.push([anchor + k * period, k % every === 0]);
  let old = 0;
  return <svg className="story-beat-strip" viewBox="0 0 1000 56" preserveAspectRatio="none" role="img"
    aria-label={'Beat grid with ' + plan.cuts.length + ' cuts over ' + seconds(end) + ' seconds'}>
    <rect x={x(Math.min(music[0], end))} y="0" width={Math.max(0, +x(Math.min(music[1], end)) - +x(Math.min(music[0], end)))} height="56" className="music" />
    {plan.cuts.map((cut, i) => <rect key={'s' + i} x={x(i ? plan.cuts[i - 1]! : 0)} y="14" width={+x(cut) - +x(i ? plan.cuts[i - 1]! : 0)} height="28" className={i % 2 ? 'shot odd' : 'shot'} />)}
    {ticks.map(([t, group]) => <line key={t} x1={x(t)} x2={x(t)} y1={group ? 6 : 18} y2={group ? 50 : 38} className={group ? 'group' : 'beat'} />)}
    {before.slice(0, -1).map((length, i) => { old += length; return <path key={'o' + i} d={`M${+x(old) - 6} 0 L${x(old)} 9 L${+x(old) + 6} 0Z`} className="old" />; })}
    {plan.cuts.slice(0, -1).map((cut, i) => <line key={'c' + i} x1={x(cut)} x2={x(cut)} y1="10" y2="56" className="cut" />)}
  </svg>;
}

export function BeatCuts({ shots, score, apply }: { shots: Shot[]; score?: DraftSound; apply: (seconds: number[]) => void }) {
  const [beat, setBeat] = useState<Beat>();
  const [bpm, setBpm] = useState('');
  const [first, setFirst] = useState('');
  const [every, setEvery] = useState<BeatGroup>('2');
  const [listening, listen] = useState(false);
  const [error, warn] = useState('');
  const source = score?.file.url;
  useEffect(() => { setBeat(undefined); warn(''); }, [source]);
  if (!score) return null;
  const track = score;
  async function find() {
    listen(true); warn('');
    try {
      const found = await readBeat(track.file.blob);
      setBeat(found); setBpm(String(found.bpm)); setFirst(found.first.toFixed(2));
    } catch (e) { setBeat(undefined); warn((e as Error).message); }
    finally { listen(false); }
  }
  const tempo = { bpm: Number(bpm), first: Number(first) };
  let plan: BeatPlan | undefined, problem = '';
  if (beat) {
    try { plan = beatCuts(shots.map(s => s.durationSec), tempo, Number(every), track.delay); }
    catch (e) { problem = (e as Error).message; }
  }
  const changed = !!plan && plan.seconds.some((s, i) => s !== shots[i]!.durationSec);
  const musicEnd = track.delay + track.full;
  const late = plan ? plan.cuts.at(-1)! - musicEnd : 0;
  return <section className="story-beat" aria-label="Cut on the beat">
    <div className="row between wrap">
      <div><h3>Cut on the beat</h3>
        <p className="dim small">Find the soundtrack’s tempo on this device and move each cut to the nearest beat. Shots stay between 1 and 12 seconds. Undo restores the previous timing.</p></div>
      <Button size="small" disabled={listening} onClick={() => void find()}>{listening ? 'Listening…' : beat ? 'Listen again' : 'Find the beat'}</Button>
    </div>
    {error && <p role="alert" className="small">{error}</p>}
    {beat && <>
      <BeatTempo beat={beat} bpm={bpm} setBpm={setBpm} first={first} setFirst={setFirst} every={every} setEvery={setEvery} />
      {problem && <p role="alert" className="small">{problem}</p>}
      {plan && <>
        <BeatStrip plan={plan} before={shots.map(s => s.durationSec)} bpm={tempo.bpm} anchor={track.delay + tempo.first} every={Number(every)} music={[track.delay, musicEnd]} />
        <ol className="story-beat-list">{shots.map((shot, i) => <li key={shot.id}>
          <b>{i + 1}</b><span>{seconds(shot.durationSec)} s → <strong>{seconds(plan!.seconds[i]!)} s</strong></span>
          <small className="dim">{plan!.beats[i]! >= 1 ? 'cut on beat ' + plan!.beats[i] : 'before the music'}</small></li>)}</ol>
        {late > .01 && <p className="dim small">The film runs {seconds(late)} s past the end of the soundtrack.</p>}
      </>}
      <div className="row wrap">
        <Button tone="lime" disabled={!plan || !changed} onClick={() => {
          if (!plan) return;
          apply(plan.seconds);
          toast('Cuts moved onto the beat. Undo restores the previous timing.');
        }}>{plan && !changed ? 'Cuts are on the beat' : 'Move cuts onto the beat'}</Button>
      </div>
    </>}
  </section>;
}
