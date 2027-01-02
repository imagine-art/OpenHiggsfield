import { asset, creations } from '@openhiggsfield/studio-core';
import { Button, Dialog, Empty, Field, LinkButton, Segments, toast } from '@openhiggsfield/ui';
import { ArrowUpRight, Trophy } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { PageProps } from '../../features.ts';
import { useAsset, useKept, useLive } from '../../kit/live.ts';
import { fileName, save } from '../../kit/media.ts';
import { MakerMark } from '../../kit/model-pick.tsx';
import { to } from '../../kit/router.ts';
import { Create } from './create.tsx';
import { Breakdown } from './breakdown.tsx';
import { cast, change, criteriaFor, initial, rankings, read, undoVote, voteReport, type Journal, type Judgments, type Pick, type Round, type Side, type Track } from './ledger.ts';
import { Viewer } from './viewer.tsx';
import './arena.css';

const tracks = [
  ['video','Video','night-crossing','Compare light and camera movement'],
  ['code','Code to video','retro-3d','Watch short films made from code'],
  ['image','Image','packshots','Inspect texture and fine detail'],
] as const;
const short = (track: Track) => tracks.find(t => t[0] === track)![1];
const href = (track: Track, round?: string, options?: { repeat?: string; source?: string }) =>
  to('arena/' + (track === 'code' ? 'code-to-video' : track), { round, ...options });
const problem = () => toast('Could not read your votes. Allow storage in this browser and reload.', { bad: true });
const verdict = (r: Round) => r.ballot ? r.ballot.pick === 'neither' ? 'Neither' : r.ballot.pick === 'tie' ? 'Draw' : r.sides[r.ballot.pick].name + ' won' : 'Awaiting vote';

function Scoreboard({ track, journal, restart, removeLast, current }: {
  track: Track; journal: Journal; restart: () => void; removeLast?: () => void; current?: string;
}) {
  const [filter, setFilter] = useState<Round['origin'] | 'all'>('all');
  const rows = rankings(journal, track, filter === 'all' ? undefined : filter);
  const all = filter === 'all' ? rows : rankings(journal, track);
  const matches = (r: Round) => filter === 'all' || r.origin === filter || r.basis === filter;
  const history = journal.rounds.toReversed().filter(matches);
  const voted = journal.rounds.slice(journal.season).filter(r => r.ballot && matches(r));
  const models = rows.map(([key, { name, rating }]) => ({ key, name, rating }));
  return <>
    <section className="section stack">
      <div className="row between wrap">
        <Segments label="Rankings by source" value={filter} onChange={setFilter} options={[
          ['all','Overall'],['prompt','Prompt'],...(track === 'code' ? [] : [['reference','Reference']] as const),['files','Files'],
        ]}/>
        {removeLast && <LinkButton tone="lime" href={href(track,'new',{ source: filter })}>Start a comparison <ArrowUpRight size={16}/></LinkButton>}
      </div>
      <div className="row between wrap"><h2>Your {short(track).toLowerCase()} ranking</h2>
        <div className="row wrap">
          {(journal.rounds.some(r => r.ballot) || all.length > 0) &&
            <Button size="small" onClick={() => save(new Blob([JSON.stringify(voteReport(journal, track), null, 2)],
              { type: 'application/json' }), 'arena-' + track + '.json')}>Export votes</Button>}
          {all.length > 0 && <Button size="small" tone="plain" onClick={restart}>Start over</Button>}
        </div>
      </div>
      <p className="dim">Scores start at 1,000 and change with your votes in this browser.</p>
      {rows.length ? <>
        <div className="panel arena-table">
          <header className="small dim"><span>#</span><span>Model</span><span>Score</span><span>Win rate</span><span>Votes</span></header>
          {rows.map(([id,s],i) => <div key={id}>
            <span>{i+1}</span><MakerMark name={s.maker || s.name} size={28} />
            <div><strong>{s.name}</strong><p className="small dim">{s.maker}</p>
              {s.games > 0 && <meter min={0} max={s.games} value={s.wins} aria-label={'Wins for ' + s.name}/>}</div>
            <strong>{Math.round(s.rating)}</strong><span>{s.games ? Math.round(100 * s.wins / s.games) + '%' : '—'}</span><span>{s.games}</span>
          </div>)}
        </div>
        <Breakdown track={track} models={models} rounds={voted}/>
      </> : <Empty icon={<Trophy size={24} />} title="No votes here yet">
        {filter === 'all' ? 'Compare a pair to start the list.' : 'Choose Overall to see all sources, or vote on a pair from this source.'}
      </Empty>}
    </section>
    {history.length > 0 && <section className="section stack">
      <div className="row between wrap"><h2>History</h2>
        {removeLast && filter === 'all' && <Button size="small" tone="plain" onClick={removeLast}>Remove latest pair</Button>}
      </div>
      {history.map(r => <a key={r.id} className="panel arena-log" href={href(track, r.id)}
        aria-current={current === r.id ? 'page' : undefined} onClick={() => window.scrollTo({ top: 0 })}>
        <span>{r.brief}</span><span>{verdict(r)}</span><span className="small dim">{new Date(r.created).toLocaleString()}</span>
      </a>)}</section>}
  </>;
}

function Result({ side, i, won, image }: { side: Side; i: number; won: boolean; image: boolean }) {
  const creation = useLive(creations.items).find(item => item.assetId === side.asset);
  async function download() {
    const blob = await asset(side.asset);
    if (!blob) { toast('This file is missing. Restore it in Library and try again.', { bad: true }); return; }
    save(blob, fileName(side.name, blob.type));
  }
  return <article className="stack panel">
    <strong className="row"><MakerMark name={side.maker || side.name} size={24}/>
      {i ? 'B' : 'A'} · {side.name}{won && <Trophy size={16} color="var(--lime)" />}</strong>
    <div className="row wrap">
      {creation && <>
        <LinkButton size="small" href={to('library', { open: creation.id })}>Open in Library</LinkButton>
        <LinkButton size="small" href={image ? to('layers', { use: creation.id }) : to('editor', { add: creation.id })}>
          {image ? 'Edit picture' : 'Edit clip'}
        </LinkButton>
      </>}
      <Button size="small" onClick={() => void download()}>Download</Button>
      {side.script && <Button size="small" onClick={() => save(new Blob([side.script!], { type: 'application/json' }), 'motion-' + i + '.json')}>Save code</Button>}
    </div>
  </article>;
}

function Duel({ round, record, archived }: {
  round: Round; record: (changeRound: (journal: Journal) => Journal) => Promise<void>; archived: boolean;
}) {
  const [loaded, setLoaded] = useState([false,false]);
  const [saving, wait] = useState(false);
  const [note, write] = useState(round.ballot?.note ?? '');
  const [judgments, judge] = useState<Judgments>(round.ballot?.judgments ?? {});
  const reference = useAsset(round.referenceAsset);
  const [showReference, enlarge] = useState(false);
  const canVote = !saving && loaded.every(Boolean);
  const made = useLive(creations.items), clips = round.sides.flatMap(s => made.find(c => c.assetId === s.asset)?.id ?? []);
  const vote = async (pick: Pick) => {
    if (!canVote || round.ballot) return;
    wait(true);
    try { await record(old => cast(old, round.id, pick, Date.now(), note, judgments)); } finally { wait(false); }
  };
  return <section className="stack arena-duel">
    <div className="row between wrap"><h2>{round.brief}</h2><span className="dim">{new Date(round.created).toLocaleString()}</span></div>
    {reference && <div>
      <Button onClick={() => enlarge(true)}><img className="arena-reference" alt="" src={reference}/> View reference</Button>
      <Dialog open={showReference} title="Reference picture" width={1080} onClose={() => enlarge(false)}>
        <img className="arena-full" src={reference} alt="Reference for both results"/>
      </Dialog>
    </div>}
    {archived && <p className="dim">This pair is from an earlier ranking. It won’t affect your current scores.</p>}
    {!round.ballot && <p className="dim">{round.track === 'image' ? 'Open either picture for a closer look.' : 'Play both clips to unlock your vote.'} Names appear after you choose.</p>}
    <Viewer round={round} loaded={(i, ok) => setLoaded(prev => prev.with(i, ok))}/>
    {round.ballot ? <>
      <div className="arena-split">{round.sides.map((side, i) =>
        <Result key={side.asset} side={side} i={i} image={round.track === 'image'} won={round.ballot?.pick === i}/>)}</div>
      {round.ballot.judgments && <ul className="row wrap">
        {(Object.entries(round.ballot.judgments) as [string, number | string | undefined][]).map(([name, pick]) => <li className="pill" key={name}>
          {name} · {pick === 0 ? 'A' : pick === 1 ? 'B' : pick === 'tie' ? 'Draw' : 'Neither'}
        </li>)}
      </ul>}
      {round.ballot.note && <p className="arena-note">{round.ballot.note}</p>}
      <div className="row between wrap">
        <p className="arena-verdict" role="status">{verdict(round)} · Vote saved</p>
        <div className="row wrap">
          <Button onClick={() => void record(old => undoVote(old, round.id, round.ballot!.at))}>Undo vote</Button>
          {round.track !== 'image' && clips.length === 2 && <LinkButton href={to('video/side-by-side', { use: clips.join(','), names: round.sides.map(s => s.name.replaceAll('|', '/')).join('|') })}>Share as one video</LinkButton>}
          <LinkButton href={href(round.track, 'new', { repeat: round.id })}>Reuse brief</LinkButton>
        </div>
      </div>
    </> : <>
      <details className="arena-judging">
        <summary>Rate individual details (optional)</summary>
        <p className="small dim">These ratings are saved with your vote. Only the overall choice changes the score.</p>
        <div className="arena-split">{criteriaFor(round).map(name => <Field key={name} label={name}>
          <select className="input" value={judgments[name] ?? ''} onChange={e => {
            const value = e.target.value;
            const choice = value === '0' ? 0 : value === '1' ? 1 : value === 'tie' || value === 'neither' ? value : undefined;
            judge(old => ({ ...old, [name]: choice }));
          }}>
            <option value="">Skip</option><option value="0">A</option><option value="1">B</option>
            <option value="tie">Draw</option><option value="neither">Neither</option>
          </select>
        </Field>)}</div>
      </details>
      <Field label="Notes (optional)"><textarea rows={2} className="input" maxLength={1000}
        placeholder="What stood out?" value={note} onChange={e => write(e.target.value)} /></Field>
      <div className="arena-votes">
        <Button disabled={!canVote} tone="line" onClick={() => void vote(0)}>A is better</Button>
        <Button disabled={!canVote} tone="line" onClick={() => void vote(1)}>B is better</Button>
        <Button disabled={!canVote} onClick={() => void vote('tie')}>Too close to call</Button>
        <Button disabled={!canVote} tone="plain" onClick={() => void vote('neither')}>Neither works</Button>
      </div>
    </>}
  </section>;
}

function useJournal(track: Track) {
  const [journal, set] = useState(initial);
  const [ready, loaded] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let alive = true;
    const refresh = () => void read(track).then(value => {
      if (alive) { set(value); loaded(true); setFailed(false); }
    }, () => { if (alive) setFailed(true); });
    refresh();
    window.addEventListener('focus', refresh);
    return () => { alive = false; window.removeEventListener('focus', refresh); };
  }, [track]);
  async function record(apply: (journal: Journal) => Journal) {
    try { set(await change(track, apply)); }
    catch (e) {
      toast((e as Error).message || 'Could not save your vote. Try again.', { bad: true });
      await read(track).then(set, problem);
    }
  }
  function restart() {
    if (!window.confirm('Start a fresh ' + short(track) + ' ranking? Your previous votes will remain in history.')) return;
    void record(old => ({ ...old, legacy: {}, season: old.rounds.length }));
  }
  function removeLast() {
    const latest = journal.rounds.at(-1);
    if (!latest || !window.confirm('Remove the latest comparison and its vote? The files will stay in Library.')) return;
    void record(old => {
      const current = old.rounds.at(-1);
      if (!current || current.id !== latest.id || current.ballot?.at !== latest.ballot?.at) {
        throw Error('This ranking changed. Review the latest pair and try again.');
      }
      const rounds = old.rounds.slice(0, -1);
      return { ...old, rounds, season: Math.min(rounds.length, old.season) };
    });
  }
  return { journal, set, ready, failed, record, restart, removeLast };
}
function StorageError() {
  return <div className="row wrap"><p role="alert">Can’t open your votes. Allow storage for this site and reload.</p>
    <Button onClick={() => window.location.reload()}>Reload</Button>
  </div>;
}
function Compare({ track, query }: { track: Track; query: URLSearchParams }) {
  const { journal, set, ready, failed, record, restart } = useJournal(track);
  const active = query.get('round'), repeat = query.get('repeat'), source = query.get('source');
  const current = active === null ? journal.rounds.at(-1) : journal.rounds.find(r => r.id === active);
  const previous = repeat && active === 'new' ? journal.rounds.find(r => r.id === repeat && r.ballot) : undefined;
  useEffect(() => { window.scrollTo({ top: 0 }); }, [active, repeat]);
  return <div className="page stack arena-page arena-room">
    <div className="row between wrap"><a href="#/arena">← Arena</a><nav className="row wrap" aria-label="Compare models">{tracks.map(([id,title]) => <a href={href(id)} key={id} aria-current={track === id ? 'page' : undefined}>{title}</a>)}</nav></div>
    <div className="row between wrap"><h1 className="display page-title">{short(track)} arena</h1>
      {current && <LinkButton tone="lime" href={href(track, 'new')}>New pair</LinkButton>}</div>
    <p className="dim">Compare two results without the names, then vote to see who made each one.</p>
    {failed ? <StorageError/> : !ready ? <p role="status">Opening your comparisons…</p> : current ?
      <Duel key={current.id} round={current} record={record} archived={journal.rounds.indexOf(current) < journal.season}/> :
      <>
        {active && active !== 'new' && <p role="alert">This pair isn’t saved in this browser. Choose a pair below.</p>}
        <Create key={previous?.id ?? source ?? 'new'} repeat={previous} track={track} source={source}
          onSaved={(j,id) => { set(j); window.location.hash = href(track, id); }}/>
      </>}
    {ready && !failed && <Scoreboard track={track} journal={journal} restart={restart} current={current?.id}/>}
  </div>;
}

function Summary({ selected }: { selected: typeof tracks[number] }) {
  const [track, title, picture] = selected;
  const { journal, ready, failed, restart, removeLast } = useJournal(track);
  const top = ready && !failed ? rankings(journal, track).slice(0,5) : [];
  const completed = journal.rounds.slice(journal.season).filter(r => r.ballot).length;
  return <div className="stack">
    <section className="arena-hero">
      <img alt="" src={import.meta.env.BASE_URL + 'reel/' + picture + '.avif'}/>
      <div>
        <div className="display"><h1>Arena</h1>{title} rankings</div>
        <p>Compare two results with the names hidden, then vote to build your own ranking.</p>
        <LinkButton tone="lime" size="big" href={href(track, 'new')}>Compare models <ArrowUpRight size={17}/></LinkButton>
      </div>
      {top.length > 0 && <aside className="arena-leaders">
        <div className="row between wrap"><h2>Top {top.length}</h2><span className="small dim">{completed} saved {completed === 1 ? 'vote' : 'votes'}</span></div>
        <ol>{top.map(([id,s], i) => <li className="row" key={id}>
          <span className="dim">{i+1}</span><MakerMark name={s.maker || s.name} size={22}/>
          <span className="grow cut">{s.name}</span><strong>{Math.round(s.rating)}</strong>
        </li>)}</ol>
      </aside>}
    </section>
    <div className="stack arena-scores">
      {failed ? <StorageError/> : ready ? <Scoreboard track={track} journal={journal} restart={restart} removeLast={removeLast}/> :
        <p role="status">Opening your rankings…</p>}
    </div>
  </div>;
}
export default function Arena({ path, query }: PageProps) {
  const [tab, setTab] = useKept<Track>('arena.track', 'video');
  const route = path[0] ?? query.get('board');
  const track = tracks.find(([id]) => (id === 'code' ? 'code-to-video' : id) === route)?.[0];
  useEffect(() => { if (track) setTab(track); }, [track]);
  if (path[0] && track) return <Compare key={track} track={track} query={query}/>;
  const selected = tracks.find(([id]) => id === (track ?? tab)) ?? tracks[0];
  return <div className="arena-page arena-home">
    <nav className="arena-tiles" aria-label="Arena">
      <h2>Rankings</h2>
      <Segments label="Rankings" value={selected[0]} options={tracks.map(([id,label]) => [id,label] as const)}
        onChange={id => { setTab(id); if (route) window.location.hash = '#/arena'; }}/>
      <h2>Blind comparisons</h2>
      {tracks.map(([id,name,pic,about]) => <a href={href(id)} key={id} aria-label={'Compare ' + name.toLowerCase() + ' models'}>
        <img alt="" src={import.meta.env.BASE_URL + 'reel/' + pic + '.avif'} />
        <strong>{name}</strong><ArrowUpRight size={16}/><span>{about}</span>
      </a>)}
    </nav>
    <Summary key={selected[0]} selected={selected}/>
  </div>;
}
