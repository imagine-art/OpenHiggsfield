import { asset, beatSources, beatTimes, captionsLost, moveOntoBeat, planBeatCuts, type BeatCut, type Edit } from '@openhiggsfield/studio-core';
import { Button } from '@openhiggsfield/ui';
import { Drum } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { readBeat, type Beat } from '../../kit/beats.ts';
import { BeatTempo, type BeatGroup } from '../../kit/beat-tempo.tsx';
import { clock } from '../../kit/media.ts';

type Put = (f: (e: Edit) => Edit) => void;
const reasons = { footage: 'no beat within its footage', music: 'outside the music', rendered: 'has a rendered section' };
const moved = (c: BeatCut) => Math.abs(c.after - c.before) > 0.0015;

/** The beat that was found and the cuts it leads to, shared by the panel and the marks on the timeline. */
export function useBeat(edit?: Edit) {
  const [found, setFound] = useState<{ edit: string; soundId: string; assetId: string; beat: Beat }>();
  const [bpm, setBpm] = useState('');
  const [first, setFirst] = useState('');
  const [every, setEvery] = useState<BeatGroup>('2');
  const [picked, pick] = useState<string>();
  const sources = edit ? beatSources(edit) : [];
  const sound = sources.find(s => s.id === picked) ?? sources[0];
  const current = found && sound && found.edit === edit?.id && found.soundId === sound.id && found.assetId === sound.assetId ? found.beat : undefined;
  // Playback redraws the editor often, so plan again only after a change.
  const plan = useMemo(() => {
    if (!edit || !sound || !current) return {};
    const grid = { bpm: Number(bpm), first: first === '' ? NaN : Number(first), every: Number(every) };
    try {
      const cuts = planBeatCuts(edit, sound, grid);
      return { grid, cuts, lost: captionsLost(edit, sound, cuts) };
    } catch (e) { return { problem: (e as Error).message }; }
  }, [edit, sound, current, bpm, first, every]);
  return {
    ...plan, sources, sound, beat: current, bpm, setBpm, first, setFirst, every, setEvery, pick,
    start: (edit: string, source: { id: string; assetId: string }, beat: Beat) => {
      setFound({ edit, soundId: source.id, assetId: source.assetId, beat }); setBpm(String(beat.bpm)); setFirst(beat.first.toFixed(2));
    },
    clear: () => setFound(undefined),
  };
}
type Beats = ReturnType<typeof useBeat>;

export function BeatTools({ edit, beat: b, put, jump }: { edit: Edit; beat: Beats; put: Put; jump: (t: number) => void }) {
  const [busy, wait] = useState(false);
  const [message, say] = useState('');
  const here = useRef(true);
  useEffect(() => { here.current = true; return () => { here.current = false; }; }, []);
  const { sound, cuts } = b;
  if (!sound || !edit.clips.length) return null;
  async function find() {
    const source = sound!;
    wait(true); say('');
    try {
      const blob = await asset(source.assetId);
      if (!blob) throw Error('An original file is missing. Add ' + source.name + ' again.');
      // Only the part on the timeline counts. A track can change its tempo after a slow opening.
      const heard = await readBeat(blob, source.from);
      if (here.current) b.start(edit.id, source, { ...heard, first: Math.round((heard.first + source.from) * 1000) / 1000 });
    } catch (e) { if (here.current) say((e as Error).message); }
    finally { if (here.current) wait(false); }
  }
  const changes = cuts?.filter(moved).length ?? 0;
  const count = `${changes} ${changes === 1 ? 'cut' : 'cuts'}`;
  const ends = cuts?.at(-1)?.after ?? 0; const ended = cuts?.at(-1)?.before ?? 0;
  function apply() {
    put(e => moveOntoBeat(e, sound!, cuts!));
    b.clear();
    say(`Moved ${count} onto the beat. Undo brings the old timing back.`);
    jump(0);
  }
  return <section className="edit-props stack beat-tools" aria-label="Cut on the beat">
    <div className="row"><Drum size={17} /><strong className="grow">Cut on the beat</strong></div>
    {b.sources.length > 1 && <label className="field"><span>Sound with the beat</span>
      <select className="input" value={sound.id} disabled={busy} onChange={e => b.pick(e.target.value)}>
        {b.sources.map(s => <option key={s.id} value={s.id}>{s.name} · {clock(s.start)}</option>)}</select></label>}
    {!b.beat ? <>
      <Button size="small" busy={busy} onClick={() => void find()}>Find the beat</Button>
      <p className="small dim">Trims or extends each shot so that the picture changes with the music.</p>
    </> : <>
      <BeatTempo beat={b.beat} bpm={b.bpm} setBpm={b.setBpm} first={b.first} setFirst={b.setFirst} every={b.every} setEvery={b.setEvery} />
      {b.problem && <p role="alert" className="small">{b.problem}</p>}
      {cuts && <>
        <div className="beat-list" role="group" aria-label="New cuts">{cuts.map((c, i) => <button type="button" key={c.id} onClick={() => jump(c.before)} aria-label={`Shot ${i + 1}, go to its cut`}>
          <b>{i + 1}</b><span>{edit.clips[i]!.length.toFixed(2)} → {c.length.toFixed(2)} s</span>
          <small>{c.beat !== undefined ? 'beat ' + c.beat : reasons[c.off!]}</small></button>)}</div>
        <p className="small dim">{changes ? `The film ${Math.abs(ends - ended) < 0.005 ? 'keeps its length' : `goes from ${ended.toFixed(2)} to ${ends.toFixed(2)} s`}.` : 'Every cut that can be on the beat already is.'}
          {!!b.lost && ` ${b.lost} ${b.lost === 1 ? 'caption goes' : 'captions go'} with the footage that is trimmed away.`}</p>
      </>}
      <Button size="small" tone="lime" disabled={!changes} onClick={apply}>Move {count} onto the beat</Button>
      <Button size="small" tone="plain" onClick={b.clear}>Cancel</Button>
    </>}
    {message && <p className="small" role="status">{message}</p>}
  </section>;
}

/** Every beat of the music, the old cuts as arrows and the new ones in colour. */
export function BeatTrack({ beat: b, zoom }: { beat: Beats; zoom: number }) {
  const { sound, grid, cuts } = b;
  const beats = useMemo(() => sound && grid && cuts ? beatTimes(sound, grid) : [], [sound, grid, cuts]);
  if (!cuts || !grid) return null;
  const width = Math.max(cuts.at(-1)!.after, cuts.at(-1)!.before, beats.at(-1)?.time ?? 0) * zoom + 8;
  return <div className="track beat-track"><svg width={width} height={24} role="img" aria-label={`Beats, with ${cuts.filter(c => c.beat !== undefined).length} of ${cuts.length} cuts on one`}>
    {beats.map(({ time, beat }) => { const group = (beat - 1) % grid.every === 0; return <line key={beat} x1={time * zoom} x2={time * zoom} y1={group ? 5 : 11} y2={24} className={group ? 'group' : undefined} />; })}
    {cuts.filter(moved).map(c => <path key={c.id} d={`M${c.before * zoom - 5} 0h10l-5 8Z`} />)}
    {cuts.filter(c => c.beat !== undefined).map(c => <line key={c.id} x1={c.after * zoom} x2={c.after * zoom} y1={2} y2={24} className="cut" />)}
  </svg></div>;
}
