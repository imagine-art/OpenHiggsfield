import { Button, Field, LinkButton, Segments, toast } from '@openhiggsfield/ui';
import type PocketBase from 'pocketbase';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { useCommunityHost } from '../../kit/community-host.ts';
import type { Post } from '../../kit/community-publish.ts';
import { save } from '../../kit/media.ts';
import { Apply, EntryCard, type Act } from './entry.tsx';
import { kindTitle, localTime, message, request, route, type Category, type Competition, type Directory, type Summary } from './hosted.ts';

interface Props { category: Category; pb: PocketBase }
function Create({ category, pb }: Props) {
  const [error, show] = useState('');
  const [busy, wait] = useState(false);
  const contest = category === 'contest';
  const label = kindTitle[category].toLowerCase();
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    wait(true); show('');
    try {
      const form = new FormData(e.currentTarget);
      const event = await request<Competition>(pb, {
        action: 'create', category, title: form.get('title'), brief: form.get('brief'), rules: form.get('rules'), reward: form.get('reward'),
        closes: Date.parse(String(form.get('closes'))), ends: Date.parse(String(form.get('ends'))), jury: form.get('jury')
      });
      window.location.hash = route(category,event.id);
    } catch (err) { show(message(err)); }
    finally { wait(false); }
  }
  return <details className="panel"><summary>New {label}</summary>
    <form className="stack contest-create" onSubmit={submit}>
      <p>This opens to verified members immediately. The rules, deadlines and reward are final when you publish.</p>
      <Field label="Title"><input name="title" className="input" maxLength={100} required placeholder="The last train" /></Field>
      <Field label="Creative brief"><textarea className="input" rows={4} name="brief" maxLength={2500} required placeholder="Make a one-minute scene in a railway station after midnight." /></Field>
      <Field label="Eligibility and review criteria"><textarea className="input" rows={4} name="rules" maxLength={1800} required placeholder="Who can apply? Which rights and supporting documents are needed?" /></Field>
      <Field label="Reward and delivery terms"><input className="input" maxLength={240} name="reward" required placeholder="An invitation to screen your work at our next showcase" /></Field>
      <div className="row wrap">
        <Field label="Entries close"><input type="datetime-local" name="closes" className="input" required /></Field>
        <Field label={contest ? 'Voting closes' : 'Review closes'}><input type="datetime-local" name="ends" className="input" required /></Field>
      </div>
      {contest && <Field label="Judge emails (1–100, separate with commas)"><textarea className="input" name="jury" required maxLength={20000}/></Field>}
      <p className="dim">After you publish, share the page link with participants{contest ? ' and judges' : ''}. The studio records awards. You arrange delivery directly.</p>
      {error && <p role="alert">{error}</p>}
      <Button type="submit" tone="lime" busy={busy}>Publish {label}</Button>
    </form>
  </details>;
}
function Dates({ event }: { event: Summary }) {
  return <div className="event-dates">
    <div><span>Opened</span><strong>{localTime(event.opens)}</strong></div>
    <div><span>Entries close</span><strong>{localTime(event.closes)}</strong></div>
    <div><span>{event.category === 'contest' ? 'Voting closes' : 'Review closes'}</span><strong>{localTime(event.ends)}</strong></div>
  </div>;
}
function Browse({ pb, category }: Props) {
  const [data, set] = useState<Directory>();
  const [filter, choose] = useState<'all' | 'active' | 'closed'>('all');
  const [offset, go] = useState(0);
  const [error, show] = useState('');
  const [version, refresh] = useState(0);
  useEffect(() => {
    let active = true;
    set(undefined); show('');
    void request<Directory>(pb, { action:'list', offset, category }).then(x => { if (active) set(x); }, err => { if (active) show(message(err)); });
    return () => { active = false; };
  }, [pb, offset, version, category]);
  const items = data?.items.filter(c => c.category === category && (filter === 'all' || (filter === 'closed') === (c.phase === 'Results')));
  return <div className="stack">
    <div className="row wrap between"><h2>Community {kindTitle[category].toLowerCase()}s</h2>
      <Button size="small" onClick={() => refresh(x => x+1)}>Refresh</Button></div>
    {error ? <p role="alert">{error}</p> : !data ? <p role="status">Loading opportunities…</p> : <>
      {data.manager && <Create category={category} pb={pb} />}
      <Segments label="Filter opportunities" value={filter} options={[[ 'all','All' ], [ 'active','In progress' ], [ 'closed','Finished' ]]} onChange={choose} />
      {!items?.length && <p className="dim">No {kindTitle[category].toLowerCase()}s on this page.</p>}
      {items?.map(item => <a className="panel stack contest-item" key={item.id} href={route(category, item.id)}>
        <div className="row between wrap"><h3>{item.title}</h3><strong>{item.phase}</strong></div>
        <p>{item.brief}</p><Dates event={item}/>
        <p>{item.count} approved · {item.reward}</p>
        {item.winners.length > 0 && <p>Awarded to {item.winners.join(', ')}</p>}
        <strong>{item.owner ? 'Manage' : item.judge ? 'Review as a judge' : item.mine ? 'Check your entry' : 'Open details'} →</strong>
      </a>)}
      <div className="row wrap">
        {offset > 0 && <Button onClick={() => go(offset-30)}>Previous page</Button>}
        {data.more && <Button onClick={() => go(offset+30)}>Next page</Button>}
      </div>
    </>}
  </div>;
}
function Nominations({ pb, act, busy }: { pb: PocketBase; act: Act; busy: boolean }) {
  const [page, go] = useState(1);
  const [items, setItems] = useState<Post[]>([]);
  const [more, setMore] = useState(false);
  const [error, show] = useState('');
  useEffect(() => {
    let active = true;
    setItems([]); show('');
    void pb.collection<Post>('studio_posts').getList(page, 15, {
      filter: 'listed = true && blocked = false && creator.blocked = false',
      sort: '-created', expand: 'creator', requestKey: null
    }).then(res => {
      if (active) { setItems(res.items); setMore(page < res.totalPages); }
    }, err => { if (active) show(message(err)); });
    return () => { active = false; };
  }, [pb, page]);
  return <details className="panel">
    <summary>Review published projects</summary>
    <div className="stack contest-create">
      <p>Select a public project for grant consideration. Only the original creator can receive the award. Changes or withdrawal before the decision invalidate the nomination.</p>
      {error ? <p role="alert">{error}</p> : items.map(post => <div className="row between wrap" key={post.id}>
        <a href={'#/community/projects/' + encodeURIComponent(post.id)}>{post.title} · {post.expand?.creator?.displayName} ↗</a>
        <Button size="small" disabled={busy} onClick={() => void act('nominate', { post: post.id })}>Nominate</Button>
      </div>)}
      <div className="row wrap">
        {page > 1 && <Button onClick={() => go(page - 1)}>Previous projects</Button>}
        {more && <Button onClick={() => go(page + 1)}>More projects</Button>}
      </div>
    </div>
  </details>;
}
function Detail({ pb, id, category }: Props & { id: string }) {
  const [event, set] = useState<Competition>();
  const [error, show] = useState('');
  const [token, authorize] = useState('');
  const [busy, wait] = useState(false);
  const generation = useRef(0);
  const saved = useRef(false);
  const act = useCallback<Act>(async (action, payload = {}, file) => {
    if (saved.current) return;
    const write = action !== 'read';
    saved.current = write;
    const serial = ++generation.current;
    wait(true); show('');
    try {
      const response = await request<Competition>(pb, { action, id, ...payload }, file);
      if (generation.current !== serial) return;
      set(response);
      if (write) toast('Change saved.');
      if (response.entries.length) {
        const nextToken = await pb.files.getToken({ requestKey: null });
        if (generation.current === serial) authorize(nextToken);
      }
    } catch (err) { if (generation.current === serial) show(message(err)); }
    finally {
      if (generation.current === serial) { saved.current = false; wait(false); }
    }
  }, [pb,id]);
  useEffect(() => {
    void act('read');
    const timer = window.setInterval(() => { if (!document.hidden) void act('read'); }, 60_000);
    return () => { ++generation.current; window.clearInterval(timer); };
  }, [act]);
  useEffect(() => {
    if (!event || event.phase === 'Results') return;
    const until = (event.phase === 'Open' ? event.closes : event.ends) - Date.now();
    if (until < 0 || until > 60_000) return;
    const timer = window.setTimeout(() => void act('read'), until + 300);
    return () => window.clearTimeout(timer);
  }, [event,act]);
  const copy = async () => {
    try { await navigator.clipboard.writeText(location.href); toast('Link copied. Share it with members of this community.'); }
    catch { toast('Copy the address from this page to share it.', { bad: true }); }
  };
  return <section className="stack">
    <div className="row between wrap">
      <a href={route(event?.category ?? category)}>← All {kindTitle[event?.category ?? category].toLowerCase()}s</a>
      <div className="row wrap">
        <Button size="small" onClick={() => void copy()}>Copy link</Button>
        <Button size="small" busy={busy} onClick={() => void act('read')}>Refresh</Button>
      </div>
    </div>
    {error && <p role="alert">{error}</p>}
    {event && <>
      <div className="panel stack">
        <div className="row between wrap"><h2>{event.title}</h2><strong>{event.phase}</strong></div>
        <p>{event.brief}</p>
        <Dates event={event}/>
        <h3>Eligibility and review</h3>
        <p>{event.rules}</p>
        <h3>Reward</h3><p>{event.reward}</p>
        <p className="dim">The organizer arranges awards separately. Delivery and receipt are recorded here.</p>
      </div>
      {event.phase === 'Open' && !event.owner && !event.judge && !event.mine && <Apply event={event} act={act} busy={busy} />}
      {event.owner && event.category === 'grant' && event.phase !== 'Results' && <Nominations pb={pb} act={act} busy={busy}/>}
      {event.owner && <details className="panel">
        <summary>Manage decisions{event.category === 'contest' ? ' and jury' : ''}</summary>
        <div className="stack contest-create">
          {!!event.jury?.length && <><p>Send this page link to each judge. Their email and vote status stay private. Tallies appear after voting.</p>
            {event.jury.map(j => <p key={j.email}>{j.email} · {j.hasVoted ? 'Voted' : 'Waiting'}</p>)}</>}
          {event.category === 'contest' && <p>The organizer confirms the entry with the most votes and resolves ties among leaders. A winner needs a verified vote.</p>}
          <p>{event.history?.length ?? 0} decisions recorded</p>
          <Button onClick={() => save(new Blob([JSON.stringify(event, null, 2)], { type:'application/json' }), 'decisions-' + event.id + '.json')}>Save private review record</Button>
        </div>
      </details>}
      {event.owner && event.phase === 'Review' && event.category === 'contest' && <p>Finish every pending review to open the ballot for the jury.</p>}
      {event.judge && <p role="status">{event.vote ? 'Your vote is recorded.' : event.phase === 'Voting' ? 'Choose one entry. Your vote is final.' : event.phase === 'Results' ? 'Voting has ended.' : 'You are a judge. Voting opens when entries close and the organizer completes review.'}</p>}
      <h2>Entries</h2>
      {!event.entries.length && <p className="dim">No visible entries yet.</p>}
      <div className="grid grid-3">
        {event.entries.map((row,index) => <EntryCard key={row.id + row.state + row.award} {...{ pb, row, event, index, act, busy, token }}/>)}
      </div>
    </>}
  </section>;
}

export function Hosted({ category, id }: { category: Category; id?: string }) {
  const { pb, account } = useCommunityHost();
  if (!pb || !account) return <section className="panel stack">
    <h2>Join a community</h2>
    <p>{pb ? 'Verify your email to see the current calls and your invitations.' : 'Connect your community host and verify your email to see open calls, apply and track decisions across devices.'}</p>
    <div className="row"><LinkButton tone="lime" href="#/community/cloud">{pb ? 'Verify email' : 'Connect community'}</LinkButton></div>
    <details><summary>Advanced · hosting</summary>
      <p>Install the studio’s pb_migrations and pb_hooks folders together beside PocketBase. Configure email delivery and assign organizers in studio_moderators. Members must use their verified community email.</p>
    </details>
  </section>;
  const key = [pb.baseURL, account.id, category, id].join('/');
  return id ? <Detail key={key} pb={pb} category={category} id={id}/> : <Browse key={key} pb={pb} category={category}/>;
}
