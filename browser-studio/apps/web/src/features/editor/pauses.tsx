import { lengthOf, planPauses, removePauses, timeAfter, type Edit, type PauseCut } from '@openhiggsfield/studio-core';
import { Button, Range } from '@openhiggsfield/ui';
import { AudioLines } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { mixSound } from '../../kit/edit-renderer/film.ts';
import { clock } from '../../kit/media.ts';

type Put = (f: (e: Edit) => Edit) => void;
type Scan = { edit: string; levels: Float32Array; find: (levels: Float32Array, level: number, shortest: number) => { start: number; end: number }[] };
const losses = { shot: 'removes a whole shot', title: 'a title is on screen', caption: 'removes a caption', effect: 'removes an effect', layer: 'removes a layer' };
const CLIPS = 'clips';
/** Everything that decides when something is heard or seen. Another title does not make a scan out of date. */
const timing = (e: Edit) => JSON.stringify([e.id, e.clips, e.sounds, e.layers?.map(l => [l.id, l.start, l.from, l.length, l.volume])]);

/** What can be listened to: the sound of the clips, then each sound file. */
function sourcesOf(edit: Edit) {
  const list = [...edit.clips, ...edit.layers ?? []].some(c => c.kind === 'video' && c.volume > 0) ? [{ id: CLIPS, name: 'Sound in clips', music: false }] : [];
  for (const s of edit.sounds) if (s.volume > 0 && !list.some(x => x.id === s.assetId))
    list.push({ id: s.assetId, name: s.name, music: !!s.follow && !s.follow.shotId });
  return list;
}

/** The scan and the choices, shared by the panel and the marks on the timeline. */
export function usePauses(edit?: Edit) {
  const [scan, setScan] = useState<Scan>();
  const [level, setLevel] = useState(-50);
  const [shortest, setShortest] = useState(0.7);
  const [keep, setKeep] = useState(0.15);
  const [choices, choose] = useState<Record<string, boolean>>({});
  const [listen, setListen] = useState<Record<string, boolean>>({});
  // The clips can hold long tracking paths. Playback redraws the editor often, so compare them only after a change.
  const stamp = useMemo(() => edit && timing(edit), [edit?.id, edit?.clips, edit?.sounds, edit?.layers]);
  const current = !!scan && scan.edit === stamp;
  const quiet = useMemo(() => current ? scan.find(scan.levels, level, shortest) : [], [current, scan, level, shortest]);
  const cuts = useMemo(() => current && edit ? planPauses(edit, quiet, keep) : [], [current, edit, quiet, keep]);
  const chosen = (cut: PauseCut) => choices[cut.id] ?? !cut.loses;
  return {
    scan: current ? scan : undefined, cuts, level, setLevel, shortest, setShortest, keep, setKeep, listen, setListen, chosen,
    toggle: (cut: PauseCut) => choose(now => ({ ...now, [cut.id]: !chosen(cut) })),
    start: (next: Scan, at: number) => { choose({}); setLevel(at); setScan(next); },
    clear: () => setScan(undefined),
  };
}
type Pauses = ReturnType<typeof usePauses>;

export function PauseTools({ edit, pauses, put, jump, time }: { edit: Edit; pauses: Pauses; put: Put; jump: (t: number) => void; time: number }) {
  const job = useRef<AbortController | undefined>(undefined);
  const now = useRef(edit); now.current = edit;
  const [busy, wait] = useState(false);
  const [message, say] = useState('');
  useEffect(() => () => job.current?.abort(), []);
  const sources = sourcesOf(edit);
  if (!sources.length) return null;
  const hears = (id: string) => pauses.listen[id] ?? !sources.find(s => s.id === id)?.music;
  const heard = new Set(edit.sounds.filter(s => s.volume > 0 && hears(s.assetId)).map(s => s.id));
  async function find() {
    if (job.current) return;
    const controller = job.current = new AbortController();
    wait(true); say('');
    try {
      if (typeof OfflineAudioContext === 'undefined') throw Error('This browser cannot read sound.');
      const quiet = <T extends { volume: number }>(item: T, on: boolean) => on ? item : { ...item, volume: 0 };
      const mix = await mixSound({ ...edit, clips: edit.clips.map(c => quiet(c, hears(CLIPS))), sounds: edit.sounds.map(s => quiet(s, heard.has(s.id))),
        layers: edit.layers?.map(l => quiet(l, hears(CLIPS))) },
        lengthOf(edit), true, controller.signal);
      const { soundLevels, pauseLevel, quietRanges } = await import('@openhiggsfield/on-device');
      if (controller.signal.aborted) return;
      if (timing(now.current) !== timing(edit)) throw Error('The timeline changed. Find pauses again.');
      const levels = mix && soundLevels(mix.getChannelData(0), mix.sampleRate);
      if (!levels?.some(v => v > -70)) throw Error('There is no sound here. Choose something else to listen to.');
      pauses.start({ edit: timing(edit), levels, find: quietRanges }, pauseLevel(levels));
    } catch (e) {
      if (!controller.signal.aborted) say((e as Error).message);
    } finally { job.current = undefined; wait(false); }
  }
  const picked = pauses.cuts.filter(pauses.chosen);
  const total = lengthOf(edit);
  const after = timeAfter(picked, total);
  const count = `${picked.length} ${picked.length === 1 ? 'pause' : 'pauses'}`;
  function remove() {
    const at = timeAfter(picked, time);
    put(e => removePauses(e, picked, heard));
    pauses.clear();
    say(`Removed ${count} and ${(total - after).toFixed(1)} s. Undo brings them back.`);
    jump(at);
  }
  return <section className="edit-props stack pause-tools" aria-label="Pauses">
    <div className="row"><AudioLines size={17} /><strong className="grow">Pauses</strong></div>
    {!pauses.scan ? <>
      {sources.length > 1 && <fieldset className="pause-list"><legend className="small dim">Listen to</legend>
        {sources.map(s => <label key={s.id}><input type="checkbox" checked={hears(s.id)} disabled={busy}
          onChange={e => { const on = e.target.checked; pauses.setListen(l => ({ ...l, [s.id]: on })); }} /><span className="cut">{s.name}</span></label>)}
      </fieldset>}
      <Button size="small" busy={busy} disabled={!sources.some(s => hears(s.id))} onClick={() => void find()}>Find pauses</Button>
      <p className="small dim">{sources.length > 1 ? 'Clear the box next to music. It will play on without cuts.' : 'Shows the silent parts so you can cut them out together.'}</p>
    </> : <>
      <Range label="Shortest pause" min={0.3} max={3} step={0.1} value={pauses.shortest} show={pauses.shortest.toFixed(1) + ' s'} onChange={pauses.setShortest} />
      <Range label="Keep on each side" min={0} max={0.5} step={0.05} value={pauses.keep} show={pauses.keep.toFixed(2) + ' s'} onChange={pauses.setKeep} />
      <Range label="Quieter than" min={-70} max={-10} value={pauses.level} show={pauses.level + ' dB'} onChange={pauses.setLevel} />
      {pauses.cuts.length > 0 && <div className="pause-list" role="group" aria-label="Pauses to remove">{pauses.cuts.map(cut => <div key={cut.id} className="row">
        <label><input type="checkbox" checked={pauses.chosen(cut)} onChange={() => pauses.toggle(cut)} aria-label={`Remove the pause at ${cut.start.toFixed(2)} s`} />
          <span>{(cut.end - cut.start).toFixed(2)} s{cut.loses && <small> · {losses[cut.loses]}</small>}</span></label>
        <Button size="small" tone="plain" aria-label={`Go to ${cut.start.toFixed(2)} s`} onClick={() => jump(cut.start)}>{clock(cut.start)}</Button>
      </div>)}</div>}
      <p className="small dim" role="status">{!pauses.cuts.length ? 'No pauses found. Raise the level, or listen without the music.'
        : picked.length ? `${clock(total)} becomes ${clock(after)}, ${(total - after).toFixed(1)} s shorter.` : 'Tick the pauses to remove.'}</p>
      <Button size="small" tone="lime" disabled={!picked.length} onClick={remove}>Remove {count}</Button>
      <Button size="small" tone="plain" onClick={pauses.clear}>Cancel</Button>
    </>}
    {message && <p className="small" role="status">{message}</p>}
  </section>;
}

export function PauseTrack({ pauses, zoom }: { pauses: Pauses; zoom: number }) {
  if (!pauses.cuts.length) return null;
  return <div className="track pause-track" role="group" aria-label="Pause track">{pauses.cuts.map(cut =>
    <button key={cut.id} type="button" className="pause-mark" aria-pressed={pauses.chosen(cut)} aria-label={`Remove the pause from ${cut.start.toFixed(2)} to ${cut.end.toFixed(2)} s`}
      style={{ left: cut.start * zoom, width: Math.max(6, (cut.end - cut.start) * zoom) }} onClick={() => pauses.toggle(cut)} />)}</div>;
}
