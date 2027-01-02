import { Button, Segments } from '@openhiggsfield/ui';
import type { Beat } from './beats.ts';

const GROUPS = [['1', '1 beat'], ['2', '2 beats'], ['4', '4 beats'], ['8', '8 beats']] as const;
export type BeatGroup = (typeof GROUPS)[number][0];
const tenth = (n: number) => Math.round(n * 10) / 10;

/** What was heard, with the tempo, first beat and spacing to correct by ear. */
export function BeatTempo({ beat, bpm, setBpm, first, setFirst, every, setEvery }: {
  beat: Beat; bpm: string; setBpm: (v: string) => void; first: string; setFirst: (v: string) => void; every: BeatGroup; setEvery: (v: BeatGroup) => void;
}) {
  return <>
    <p className="small" role="status">{beat.steady ? 'Steady beat at ' + beat.bpm + ' BPM' : 'Possible beat at ' + beat.bpm + ' BPM. Check it by ear and adjust the tempo if needed'}
      {' · first beat ' + beat.first.toFixed(2) + ' s into the track'}</p>
    <div className="row wrap beat-tempo">
      <label className="field"><span>Tempo (BPM)</span>
        <input className="input" type="number" min={20} max={400} step={0.1} value={bpm} onChange={e => setBpm(e.target.value)} /></label>
      <Button size="small" aria-label="Half tempo" onClick={() => setBpm(String(tenth(Number(bpm) / 2)))}>½×</Button>
      <Button size="small" aria-label="Double tempo" onClick={() => setBpm(String(tenth(Number(bpm) * 2)))}>2×</Button>
      <label className="field"><span>First beat (s)</span>
        <input className="input" type="number" min={0} step={0.01} value={first} onChange={e => setFirst(e.target.value)} /></label>
    </div>
    <div className="row wrap"><span className="small dim">Cut every</span>
      <Segments label="Cut every" value={every} onChange={setEvery} options={GROUPS} /></div>
  </>;
}
