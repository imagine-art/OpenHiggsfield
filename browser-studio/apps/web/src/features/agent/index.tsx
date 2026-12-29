import { creations, describeRule, MAX_SCHEDULE_CAP_USD, newId, sources, type AgentItem, type AgentJob, type AgentSettings } from '@openhiggsfield/studio-core';
import { Button, IconButton, Spinner, toast } from '@openhiggsfield/ui';
import { ArrowUp, Clapperboard, Image as ImageIcon, Users, Video, Wrench } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { PageProps } from '../../features.ts';
import { belongsHere, chatSource, jobs, oldChat, queueError, queueRequest, retryRequest, transferRequest } from '../../kit/agent.ts';
import { money } from '../../kit/agent-plan.ts';
import { PromptBox } from '../../kit/composer.tsx';
import { useKept, useLive } from '../../kit/live.ts';
import { save } from '../../kit/media.ts';
import { Media, Viewer } from '../../kit/results.tsx';
import { askForSource } from '../../kit/studio.ts';
import { usage } from '../../kit/usage.ts';
import { AddFiles, Files } from './attachments.tsx';
import { Conversations } from './conversations.tsx';
import { useComposer } from './draft.ts';
import { MemoryPanel } from './memory.tsx';
import { Skills } from './skills.tsx';
import './agent.css';

const STARTS = [
  [Clapperboard, 'Plan a one-minute film about a lost letter that arrives forty years late'],
  [ImageIcon, 'Make three pictures of a tiny island with one tree, in different light'],
  [Video, 'Make a slow clip of a glass greenhouse emerging from fog'],
  [Users, 'Invent a detective and save her so I can use her later'],
] as const;

function Made({ id, onOpen }: { id: string; onOpen: () => void }) {
  const c = useLive(creations.items).find(x => x.id === id);
  if (!c) return <span>Check Library or Trash for this result.</span>;
  if (c.status !== 'done') return <a href="#/library"><u>{c.status === 'failed' ? 'Check Library' : c.note || 'In progress'}</u></a>;
  return <button type="button" className="agent-made" onClick={onOpen} aria-label="Open result"><Media creation={c} /></button>;
}
function Line({ item, show, running }: { item: AgentItem; show: (id: string) => void; running?: boolean }) {
  if (item.kind === 'plan') return <details className="agent-plan" open={running && item.state === 'review'}>
    <summary>Plan · {money(item.estimateUsd)} · {item.state === 'approved' ? 'Approved' : item.state === 'review' && running ? 'Review' : 'Stopped'}</summary>
    <p className="say">{item.text}</p>
  </details>;
  if (item.kind !== 'tool') return <p className={'say say-' + item.kind}>{item.text}</p>;
  const result = item.done;
  const media = result?.creation || item.creation;
  return <div className="agent-tool"><Wrench size={14} /><span>{item.words}{result ? ' · Done' : ''}</span>
    {result?.link && <a className="btn btn-small btn-soft" href={result.link.href}>Open {result.link.name}</a>}
    {media && <Made id={media} onOpen={() => show(media)} />}
    {result && !media && !result.link && <p className="say small">{result.text}</p>}</div>;
}

function Run({ job, show, copy }: { job: AgentJob; show: (id:string) => void; copy: () => void }) {
  const cap = job.settings?.capUsd;
  const repeat = job.settings?.repeat;
  const running = job.status === 'running';
  const answer = job.items.flatMap(item => item.kind === 'answer' ? [item.text] : []).join('\n\n');
  return <article id={job.id} tabIndex={-1} className="stack">
    <p className="say say-user">{job.text}</p>
    <Files list={job.settings?.attachments ?? []} open={show}/>
    <div className="row wrap small dim">
      {job.status === 'failed' && <strong className="say-bad">failed</strong>}
      <time dateTime={new Date(job.createdAt).toISOString()}>{new Date(job.createdAt).toLocaleString()}</time>
      {job.settings?.skill && <span>{job.settings.skill.name}</span>}
      {job.settings?.memory && <span>Memory on</span>}
      {repeat && <span>{describeRule(repeat.rule)} · {repeat.zone}</span>}
      {cap !== undefined && <span>Limit per run {cap} USD</span>}
      {job.reservedUsd !== undefined && <span>Reserved · {money(job.reservedUsd)}</span>}
      {job.attempts && <span>Attempt {job.attempts}</span>}
    </div>
    {job.items.map((item, i) => <Line key={i} item={item} show={show} running={running}/>)}
    {job.status === 'waiting' && <p className="dim small">Waiting · {new Date(job.startAt).toLocaleString()}</p>}
    {job.status === 'waiting' && !belongsHere(job) && <div className="stack">
      <small>This request belongs to another tab. Moving it uses your current connections, estimates and limits. Overdue work will start now.</small>
      <Button size="small" onClick={() => void transferRequest(job)}>Move to this tab</Button>
    </div>}
    {running && <p className="dim small row"><Spinner/>Running</p>}
    {job.error && <p className="say say-bad">{job.error}</p>}
    {job.status === 'failed' && <div className="stack">
      <small className="dim">Check Library and any charges first. Retry keeps completed steps and the same limit. A service may charge for another attempt.</small>
      <div className="row wrap"><Button size="small" onClick={() => void retryRequest(job.id)}>Retry unfinished steps</Button>
        <Button size="small" onClick={copy}>Edit as new request</Button></div>
    </div>}
    {answer && <div><Button size="small" onClick={() => save(new Blob([answer], {type:'text/plain'}), 'agent-answer.txt')}>Download answer</Button></div>}
  </article>;
}

export default function Agent({path}: PageProps) {
  const all = useLive(jobs); const error = useLive(queueError);
  const { thread, draft, edit, switchThread, clearSent } = useComposer();
  const { prompt, start, attachments, repeat, limit, skill } = draft;
  const setPrompt = (value:string | ((text:string) => string)) => edit(d => ({prompt:typeof value === 'function' ? value(d.prompt) : value}));
  const [old] = useState(oldChat); const [open, setOpen] = useState<string>();
  const [saving, setSaving] = useState(false); const end = useRef<HTMLDivElement>(null); const time = useRef<HTMLInputElement>(null);
  const [memoryOpen, setMemoryOpen] = useState(false);
  const [memory, enableMemory] = useKept('agent.memoryOn', false);
  const earlier = thread === 'first' ? old.items : []; const here = all.filter(j => j.thread === thread); const empty = !earlier.length && !here.length;
  useLive(sources); useLive(usage);
  const source = chatSource();
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const clear = () => edit({start:'',repeat:'once'});
  useEffect(() => { end.current?.scrollIntoView({ block: 'nearest' }); }, [thread, here.length, here.at(-1)?.items.length]);
  const setup = () => askForSource('Connect OpenRouter or a local chat model for the agent.');
  const send = async () => {
    if (!prompt.trim() || saving || error) return;
    if (!skill && !source) { setup(); return; }
    const at = start ? new Date(start).getTime() : undefined;
    if (!time.current?.reportValidity() || (at !== undefined && !(at > Date.now()))) { toast('Choose a future time or clear the time.', { bad: true }); return; }
    const capUsd = limit === '' ? (at ? 0 : undefined) : Number(limit);
    if (capUsd !== undefined && (!Number.isFinite(capUsd) || capUsd < 0 || capUsd > MAX_SCHEDULE_CAP_USD || Math.round(capUsd * 1e6) / 1e6 !== capUsd)) {
      toast('Set a limit between $0 and $500 with up to six decimal places.', {bad:true}); return;
    }
    const settings: AgentSettings = { capUsd };
    if (skill) settings.skill = skill;
    else if (source) {
      if (capUsd !== undefined && (source.estimateUsd === null || source.estimateUsd > capUsd)) {
        toast('This chat has no estimate within your limit. Add a price in GPU or choose a local chat model.', {bad:true}); return;
      }
      settings.chat = {provider:source.provider, model:source.model};
      settings.attachments = attachments; settings.memory = memory;
    }
    if (at && repeat !== 'once') {
      const time = start.slice(11, 16);
      const rule = repeat === 'weekly' ? {kind:'weekly' as const, days:[new Date(at).getDay()], time} :
        repeat === 'daily' ? {kind:'daily' as const, time} : {kind:'hours' as const, every:Number(repeat), from:at};
      settings.repeat = {rule, zone};
    }
    setSaving(true);
    try { if (await queueRequest(prompt, thread, at, settings)) clearSent(); }
    finally { setSaving(false); }
  };
  if (path[0] === 'skills') return <Skills draft={prompt} useSkill={(text, chosen) => {
    switchThread(newId('chat'),{prompt:text, skill:chosen}); window.location.hash = '/agent';
  }}/>;
  return <div className={'agent ' + (empty ? '' : 'agent-on')}>
    <Conversations all={all} current={thread} busy={saving} hasLegacyChat={!!old.items.length} open={switchThread}>
    <section className="agent-main">{empty ? <div className="agent-hero"><h1 className="display">Agent</h1><p className="dim">Plan films, make pictures and clips, or save a character.</p></div> :
      <div className="agent-log" aria-live="polite">{earlier.map((item, i) => <Line key={i} item={item} show={setOpen}/>)}
        {here.map(job => <Run job={job} key={job.id} show={setOpen} copy={() => {
          switchThread(newId('chat'), {prompt:job.text, attachments:job.settings?.attachments ?? [], skill:job.settings?.skill, limit:job.settings?.capUsd?.toString() ?? ''});
          enableMemory(job.settings?.memory ?? false);
        }}/>)}
        <div ref={end}/></div>}
      <div className="agent-compose stack">
        {error && <p role="alert" className="say-bad">{error}</p>}
        <div className="row wrap small dim">
          {skill ? <><span>{skill.name} · $0 · Runs here</span><Button size="small" onClick={() => edit({skill:undefined})}>Use chat instead</Button></> :
            source ? <span>{source.name} · {money(source.estimateUsd)} per reply. Each tool plan is priced separately.</span> :
              <><span>Chat needs a text model.</span><Button tone="lime" size="small" onClick={setup}>Connect a model</Button></>}
        </div>
        <Files list={attachments} open={setOpen} remove={i => edit({attachments:attachments.filter((_, n) => i !== n)})}/>
        <div className="agent-box"><PromptBox draft={{prompt, setPrompt}} placeholder="What should we make?" rows={2} onSend={() => void send()} improve={false}/>
          {(source || skill) && <IconButton label="Add to queue" className="agent-send" disabled={saving || !!error || !prompt.trim()} onClick={() => void send()}><ArrowUp size={18}/></IconButton>}</div>
        <div className="row wrap small">
          {!skill && <AddFiles disabled={saving} room={4 - attachments.length} add={file => edit(d => ({attachments:[...d.attachments,file]}))} setBusy={setSaving}/>}
          <a className="btn btn-small btn-soft" href="#/supercomputer/marketplace/skills">Skills</a>
          {!skill && <><Button size="small" onClick={() => setMemoryOpen(true)}>Memory</Button>
            <label className="row"><input type="checkbox" checked={memory} onChange={e => enableMemory(e.target.checked)}/>Use preferences</label></>}
        </div>
        {!!attachments.length && <p className="small dim">Text files go to chat. Pictures stay in Library and go to the selected image or video tool when approved.</p>}
        <div className="row wrap agent-schedule">
          <label className="small dim">Start time (optional)<input className="input" ref={time} type="datetime-local" value={start} onChange={e => edit({start:e.target.value})}/></label>
          {start && <label className="small dim">Repeat<select className="input" value={repeat} onChange={e => edit({repeat:e.target.value})}>
            <option value="once">Once</option><option value="1">Hourly</option><option value="6">Every 6 hours</option><option value="daily">Daily</option><option value="weekly">Weekly</option>
          </select></label>}
          {!skill && <label className="small dim">Limit per run (USD)<input className="input" type="number" min={0} max={MAX_SCHEDULE_CAP_USD} step="0.000001" placeholder={start ? '0 · local only' : 'No limit'} value={limit} onChange={e => edit({limit:e.target.value})}/></label>}
          {start && <Button size="small" onClick={clear}>Clear</Button>}
        </div>
        {(start || limit) && <p className="dim small">{start && 'Times use ' + zone + '. '}{!skill && 'Limits use your GPU estimates and block unpriced requests. Actual bills can vary. Hosted requests always ask first.'}</p>}
      </div>
      {empty && !skill && <div className="agent-starts">{STARTS.map(([Icon, words]) => <button key={words} type="button" onClick={() => setPrompt(words)}><Icon size={17}/>{words}</button>)}</div>}
    </section>
    </Conversations>
    <Viewer id={open} onClose={() => setOpen(undefined)}/>
    {memoryOpen && <MemoryPanel close={() => setMemoryOpen(false)}/>}</div>;
}
