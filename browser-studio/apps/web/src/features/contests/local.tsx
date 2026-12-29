import { forget, keep, newId } from '@openhiggsfield/studio-core';
import { Button, Field, toast } from '@openhiggsfield/ui';
import { createStore, get, update } from 'idb-keyval';
import { useEffect, useState } from 'react';
import { inspectSharedMedia } from '../../kit/duration.ts';
import { useAssetState } from '../../kit/live.ts';
import { save, checkMedia } from '../../kit/media.ts';

interface Entry { id: string; name: string; asset: string; kind: 'image' | 'video' }
export interface Contest {
  id: string; brief: string; closes: number; ends: number; entries: Entry[];
  ballots: { code: string; vote?: string; at?: number }[];
}
export const phase = (c: Contest, now = Date.now()) => now < c.closes ? 'Entries open' : now < c.ends ? 'Voting' : 'Results';
export function vote(c: Contest, code: string, entry: string, now = Date.now()) {
  if (phase(c, now) !== 'Voting') throw Error('Voting is closed.');
  if (!c.entries.some(e => e.id === entry)) throw Error('Choose an entry.');
  if (!c.ballots.some(b => b.code === code && !b.vote)) throw Error('That code is invalid or already used.');
  return { ...c, ballots: c.ballots.map(b => b.code === code ? { ...b, vote: entry, at: now } : b) };
}
const storage = createStore('openhiggsfield-contests', 'events');
function legacy(): Contest[] {
  try { return JSON.parse(localStorage.getItem('openhiggsfield.local.contests') ?? '[]'); }
  catch { return []; }
}
export async function commit(apply: (old: Contest[]) => Contest[]) {
  let result!: Contest[];
  await update<Contest[]>('local', old => {
    result = apply(old ?? legacy());
    return result;
  }, storage);
  return result;
}
function Submission({ entry, onVote, disabled }: { entry: Entry; onVote?: () => void; disabled: boolean }) {
  const { url, missing } = useAssetState(entry.asset);
  const [opened, setOpened] = useState<'loading' | 'ready' | 'failed'>('loading');
  if (missing || opened === 'failed') return <p role="alert">This entry could not open. Check browser storage and reload.</p>;
  if (!url) return <p className="dim">Loading entry…</p>;
  const ready = () => setOpened('ready');
  const failed = () => setOpened('failed');
  return <>
    {entry.kind === 'video' ? <video src={url} controls playsInline onPlaying={ready} onError={failed}/> :
      <img src={url} alt="Contest entry" onLoad={ready} onError={failed}/>}
    {onVote && <Button disabled={disabled || opened !== 'ready'} onClick={onVote}>Vote for this entry</Button>}
  </>;
}
export default function Local({ example = '' }: { example?: string }) {
  const [all, store] = useState<Contest[]>([]);
  const [selected, select] = useState('');
  const [brief, describe] = useState(example);
  const [closes, deadline] = useState('');
  const [ends, finish] = useState('');
  const [judges, seats] = useState(3);
  const [now, tick] = useState(Date.now);
  const [name, identify] = useState('');
  const [code, type] = useState('');
  const [busy, wait] = useState(false);
  useEffect(() => {
    const reload = () => void get<Contest[]>('local', storage).then(list => store(list ?? legacy()),
      () => toast('Could not open your contests. Allow browser storage and refresh.', { bad: true }));
    reload();
    window.addEventListener('focus', reload);
    return () => window.removeEventListener('focus', reload);
  }, []);
  useEffect(() => { const timer = setInterval(() => tick(Date.now()), 1000); return () => clearInterval(timer); }, []);
  const current = all.find(c => c.id === selected) ?? all[0];
  const revise = async (apply: (c: Contest) => Contest) => store(await commit(list => {
    if (!list.some(c => c.id === current?.id)) throw Error('Reopen this contest and try again.');
    return list.map(c => c.id === current?.id ? apply(c) : c);
  }));
  async function create() {
    const closesAt = Date.parse(closes), endsAt = Date.parse(ends);
    if (!brief.trim() || !(closesAt > Date.now() && endsAt > closesAt) || !Number.isInteger(judges) || judges < 1 || judges > 100) {
      toast('Enter a brief, two future deadlines in order and 1–100 judges.', { bad: true }); return;
    }
    const c: Contest = { id: newId('contest'), brief: brief.trim(), closes: closesAt, ends: endsAt, entries: [],
      ballots: Array.from({ length: judges }, () => ({ code: crypto.randomUUID() })) };
    wait(true);
    try {
      store(await commit(list => [c, ...list])); select(c.id); describe(''); type('');
    } catch { toast('Could not save this contest. Check your storage and try again.', { bad: true }); }
    finally { wait(false); }
  }
  async function enter(file: File) {
    if (!current || phase(current) !== 'Entries open') { toast('Submissions have closed.', {bad:true}); return; }
    wait(true);
    try {
      const kind = checkMedia(file, file.name);
      if (kind === 'audio') throw Error('Choose an image or video.');
      try { await inspectSharedMedia(file); }
      catch { throw Error('This entry could not be opened. Choose a different picture or video.'); }
      const entry: Entry = { name: name.trim(), id: newId('entry'), kind, asset: await keep(file) };
      try {
        await revise(c => {
          if (phase(c) !== 'Entries open') throw Error('Submissions have closed.');
          return { ...c, entries: [...c.entries, entry].sort((a, b) => a.id.localeCompare(b.id)) };
        });
      } catch (error) { await forget(entry.asset); throw error; }
      identify(''); toast('Entry saved.');
    } catch (e) { toast((e as Error).message, { bad: true }); }
    finally { wait(false); }
  }
  const state = current && phase(current, now);
  const result = state === 'Results';
  const count = (id: string) => current!.ballots.filter(b => b.vote === id).length;
  return <div className="stack">
    <p className="dim">For trusted groups sharing this device. Collect entries here and give each judge one code before voting starts. Anyone using this browser can see those codes. Use community contests for verified ballots.</p>
    <details className="panel" open={!current || !!example || undefined}><summary>New contest</summary>
      <div className="stack contest-create">
        <Field label="Creative brief"><textarea className="input" placeholder="Tell a story in a single shot" value={brief} onChange={e => describe(e.target.value)} /></Field>
        <div className="row wrap">
          <Field label="Entries close"><input type="datetime-local" className="input" value={closes} onChange={e => deadline(e.target.value)} /></Field>
          <Field label="Voting closes"><input type="datetime-local" className="input" value={ends} onChange={e => finish(e.target.value)} /></Field>
          <Field label="Judges"><input type="number" className="input" min="1" max="100" value={judges} onChange={e => seats(+e.target.value)} /></Field>
        </div>
        <Button tone="lime" disabled={busy} onClick={() => void create()}>Create contest</Button>
      </div>
    </details>
    {current && <>
      <select aria-label="Contest" className="input" disabled={busy} value={current.id} onChange={e => { select(e.target.value); type(''); }}>
        {all.map(c => <option key={c.id} value={c.id}>{c.brief.slice(0, 56)} · {phase(c, now)}</option>)}
      </select>
      <h2>{current.brief}</h2>
      <p>{state} · Entries close {new Date(current.closes).toLocaleString()} · Voting ends {new Date(current.ends).toLocaleString()}</p>
      {state === 'Entries open' && <div className="panel stack">
        <Button onClick={() => save(new Blob([current.ballots.map(b => b.code).join('\n')], { type: 'text/plain' }), 'ballot-codes.txt')}>Download judge codes</Button>
        <Field label="Creator name"><input className="input" disabled={busy} value={name} onChange={e => identify(e.target.value)} /></Field>
        <Field label="Submit one picture or video"><input className="input" type="file" disabled={!name.trim() || busy} accept="image/*,video/*" onChange={e => {
          const file = e.target.files?.[0]; e.target.value = ''; if (file) void enter(file);
        }} /></Field>
      </div>}
      {state === 'Voting' && current.entries.length > 0 && <>
        <p>Enter your one-time ballot code and choose one entry. Play a video before voting for it.</p>
        <input className="input" aria-label="Ballot code" disabled={busy} placeholder="One-time ballot code" value={code} onChange={e => type(e.target.value.trim())} />
      </>}
      {!current.entries.length && <p className="dim">No entries.</p>}
      <div className="grid grid-3">{(result ? current.entries.toSorted((a,b) => count(b.id)-count(a.id)) : current.entries).map((entry, i) =>
        <article className="panel stack contest-entry" key={entry.id}>
          <strong>{result ? entry.name + ' · ' + count(entry.id) + (count(entry.id) === 1 ? ' vote' : ' votes') : 'Entry ' + (i + 1)}</strong>
          <Submission entry={entry} disabled={!code || busy} onVote={state !== 'Voting' ? undefined : async () => {
            wait(true);
            try { await revise(c => vote(c, code, entry.id)); type(''); toast('Vote recorded.'); }
            catch (e) { toast((e as Error).message, { bad: true }); }
            finally { wait(false); }
          }} />
        </article>)}</div>
    </>}
  </div>;
}
