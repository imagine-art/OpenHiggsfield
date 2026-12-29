import { describeRule, type AgentJob } from '@openhiggsfield/studio-core';
import { Button, SearchBox, Segments } from '@openhiggsfield/ui';
import { get, update } from 'idb-keyval';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { belongsHere, stopRequest } from '../../kit/agent.ts';
import { AskFirst } from '../../kit/approval.tsx';
import { AgentFrame, ConversationsDrawer } from '../../vendor/agent-rosesfield/agent-frame.tsx';
import { StudioProvider, type Conversation } from '../../vendor/agent-rosesfield/host.ts';
import { draftTitles } from './draft.ts';

// The queue owns the transcript. Titles and archive markers never overwrite job progress.
type Index = Record<string, { title?: string; archivedThrough?: string }>;
const key = 'openhiggsfield.agent.conversations.v1';
const storageError = 'Could not open chat names. Check browser storage and try again.';
function useIndex() {
  const [index, show] = useState<Index>();
  const [error, report] = useState('');
  const [version, refresh] = useState(0);
  const channel = useRef<BroadcastChannel | undefined>(undefined);
  const refetch = () => refresh(value => value + 1);
  useEffect(() => {
    if (typeof window.BroadcastChannel === 'undefined') return;
    const inbox = new window.BroadcastChannel(key);
    channel.current = inbox;
    inbox.onmessage = refetch;
    return () => { inbox.close(); channel.current = undefined; };
  }, []);
  useEffect(() => {
    let active = true;
    void get<Index>(key).then(value => {
      if (active) { show(value ?? {}); report(''); }
    }, () => { if (active) report(storageError); });
    return () => { active = false; };
  }, [version]);
  async function save(id: string, patch: Index[string]) {
    try {
      await update<Index>(key, old => ({ ...old, [id]: { ...old?.[id], ...patch } }));
    } catch { throw Error('Could not save this change. Check browser storage and try again.'); }
    channel.current?.postMessage('changed');
    refetch();
  }
  return { index, error, refetch, save };
}

type Props = {
  all: AgentJob[];
  current: string;
  hasLegacyChat: boolean;
  busy: boolean;
  open(id?: string): void;
  children: ReactNode;
};

export function Conversations({ all, current, hasLegacyChat, busy, open, children }: Props) {
  const { index, error, save, refetch } = useIndex();
  const [filter, select] = useState<'inbox' | 'archive'>('inbox');
  const [search, type] = useState('');
  const archived = filter === 'archive';
  const active = all.filter(job => job.status === 'waiting' || job.status === 'running');
  const pending = new Set(active.map(job => job.thread));
  const drafts = draftTitles();
  const rows = new Map<string, Conversation>();
  const through = new Map<string, string>();
  if (hasLegacyChat) rows.set('first', { id:'first', title:'Earlier chat', summary:'Saved conversation' });
  for (const job of all) {
    const id = job.thread;
    through.set(id, job.id);
    // Iteration is oldest first. Keep the opening words and order by the most recent message.
    const title = rows.get(id)?.title ?? job.text.slice(0,120);
    rows.delete(id);
    rows.set(id, { id, title, summary: job.status + ' · ' + new Date(job.createdAt).toLocaleDateString() });
  }
  for (const [id, title] of drafts) {
    rows.set(id, { id, title:rows.get(id)?.title ?? title, summary:'Draft · this tab' });
  }
  const data: Conversation[] = [];
  const needle = search.trim().toLowerCase();
  for (const row of rows.values()) {
    const meta = index?.[row.id];
    // A new job always puts the conversation back in the inbox, even if another tab submitted it.
    const hidden = meta?.archivedThrough === (through.get(row.id) ?? '') && !pending.has(row.id);
    const title = meta?.title || row.title;
    if (hidden === archived && title.toLowerCase().includes(needle)) data.push({ ...row, title });
  }

  return <StudioProvider value={{
    current: rows.has(current) ? current : null, busy, archived, data:data.reverse(), open,
    isPending: !index && !error, error, refetch,
    async change(id, patch) {
      if ('title' in patch) return save(id, patch);
      if (patch.archived && pending.has(id)) throw Error('Stop the waiting or running jobs in this chat before archiving it.');
      await save(id, { archivedThrough:patch.archived ? through.get(id) ?? '' : undefined });
      if (patch.archived && current === id) open();
    },
    filters: !!rows.size && <div className="stack">
      <Segments label="Show chats" value={filter} onChange={select} options={[[ 'inbox', 'Inbox' ], [ 'archive', 'Archive' ]]}/>
      <SearchBox label="Search chats" value={search} onChange={type}/>
      {!!index && !data.length && <span className="dim small">{needle ? 'No matching chats.' : archived ? 'No archived chats.' : 'No chats in your inbox.'}</span>}
    </div>,
    jobs: close => <>
      <h2>Jobs</h2>
      {!active.length ? <p className="faint small">No waiting or running jobs.</p> :
        <ul aria-label="Agent jobs">{active.map(job => <li key={job.id}>
          <button type="button" className="agent-job" disabled={busy} aria-current={current === job.thread} onClick={() => {
            open(job.thread);
            close?.();
            requestAnimationFrame(() => document.getElementById(job.id)?.focus());
          }}>
            <strong>{job.status}</strong><span>{job.text}</span><small>{new Date(job.startAt).toLocaleString()}</small>
            {job.status === 'waiting' && !belongsHere(job) && <small>Another tab · Open to move</small>}
            {job.status === 'waiting' && job.settings?.repeat && <small>{describeRule(job.settings.repeat.rule)}</small>}
          </button>
          <Button size="small" onClick={() => void stopRequest(job.id)}>
            {job.settings?.repeat ? job.status === 'waiting' ? 'End schedule' : 'Stop run' : 'Stop'}
          </Button>
        </li>)}</ul>}
      <p className="dim small">Keep this tab open. Missed times run once when you return. Open a waiting job to move it to this tab.</p>
      <AskFirst caller="Agent"/>
      <a href="#/gpu" className="small"><u>Provider usage and limits</u></a>
    </>,
  }}>
    <AgentFrame>
      <div className="agent-drawer">
        <ConversationsDrawer/>
        <span className="cut small">{index?.[current]?.title || rows.get(current)?.title || 'Chats and jobs'}</span>
        {!!active.length && <small>{active.length} active</small>}
        <a href="#/gpu" className="small"><u>Provider usage and limits</u></a>
      </div>
      {children}
    </AgentFrame>
  </StudioProvider>;
}
