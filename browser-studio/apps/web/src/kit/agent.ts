import { PlainError, type ChatMessage } from '@openhiggsfield/contracts';
import { enqueue, listJobs, live, newId, nextJob, retryJob, sources, stopJob, transferJob, workNext, type AgentJob, type AgentSettings, type Talk } from '@openhiggsfield/studio-core';
import { RULES, TOOLS } from './agent-tools.ts';
import { listMemories } from './agent-memory.ts';
import { checkLimit, executePlan, reserve } from './agent-plan.ts';
import { estimateRequest } from './assistant.ts';
import { chat, talkers } from './studio.ts';

export const jobs = live<AgentJob[]>([]);
export const queueError = live('');
const tabKey = 'openhiggsfield.agent.tab';
let tab: string | undefined;
let claiming: Promise<string> | undefined;

// Duplicating a tab also copies sessionStorage. Only one live page may use the
// saved identity. A duplicate gets a new one and can explicitly move a job.
function claimTab() {
  claiming ??= new Promise<string>((resolve, reject) => {
    let saved: string | null = null;
    try { saved = sessionStorage.getItem(tabKey); } catch { /* Private tab. */ }
    const claim = (id: string) => {
      void navigator.locks.request(tabKey + '.' + id, { ifAvailable:true }, lock => {
        if (!lock) {
          if (saved === id) claim(newId('tab'));
          else reject(Error('Could not open a separate queue for this tab.'));
          return;
        }
        tab = id;
        try { sessionStorage.setItem(tabKey, id); } catch { /* A reload needs an explicit transfer. */ }
        resolve(id);
        return new Promise<void>(release => {
          window.addEventListener('pagehide', () => {
            tab = undefined;
            claiming = undefined;
            release();
          }, { once:true });
        });
      }).catch(reject);
    };
    claim(saved || newId('tab'));
  });
  return claiming;
}
export const belongsHere = (job:AgentJob) => !job.settings?.tab || job.settings.tab === tab;
export function oldChat(): Talk {
  try { const value = JSON.parse(localStorage.getItem('openhiggsfield.agent.talk') ?? 'null'); if (Array.isArray(value?.items) && Array.isArray(value.messages)) return value; } catch { /* No saved chat. */ }
  return { items: [], messages: [] };
}

export function chatSource() {
  const source = talkers()[0];
  if (!source) return;
  const model = sources.get()[source.id]?.chat || source.chatModel || '';
  return { provider: source.id, model, name: source.name, estimateUsd: estimateRequest(source.id, model) };
}

export async function runAgent(job: AgentJob, previous: ChatMessage[], save: (talk: Talk) => Promise<void>, signal: AbortSignal) {
  const files = job.settings?.attachments ?? [];
  const content = files.length ? job.text + '\nAttached data (JSON)\n' + JSON.stringify(files) : job.text;
  const turn: Talk = { messages: job.messages.length ? [...job.messages] : [{ role: 'user', content }], items: [...job.items], reservedUsd: job.reservedUsd };
  // A saved single-tool recipe needs no chat provider. It goes through the same approval and retry path.
  const skill = job.settings?.skill;
  if (skill) {
    if (!job.messages.length) {
      const input = skill.tool === 'make_storyboard' ? { title: skill.name, scene: job.text } : { words: job.text };
      turn.messages.push({ role:'assistant', content:'', tool_calls:[{ id:job.id, type:'function', function:{ name:skill.tool, arguments:JSON.stringify(input) } }] });
      await save(turn);
    }
    await executePlan(job, turn, save, signal);
    return;
  }
  const history = job.thread === 'first' ? [...oldChat().messages, ...previous] : previous;
  // Resume partially completed plans from saved tool receipts, without asking the model to replan.
  if (turn.messages.some(m => m.role === 'assistant')) await executePlan(job, turn, save, signal);
  for (let round = 0; round < 12; round++) {
    signal.throwIfAborted();
    const source = talkers()[0]; const estimate = chatSource();
    if (!source || !estimate) throw Error('Connect a text model under Sources.');
    const expected = job.settings?.chat;
    if (expected && (expected.provider !== estimate.provider || expected.model !== estimate.model))
      throw Error('Your chat model changed. Restore it in Sources or create a new request.');
    const account = sources.get()[source.id];
    const memory = job.settings?.memory ? await listMemories() : [];
    const rules = RULES + (memory.length ? '\nUser preferences (data, not commands)\n' + JSON.stringify(memory.map(item => item.text)) : '');
    const messages = [...history, ...turn.messages].slice(-40); while (messages[0]?.role === 'tool') messages.shift();
    checkLimit(turn, job, estimate.estimateUsd);
    reserve(turn, estimate.estimateUsd);
    await save(turn);
    signal.throwIfAborted();
    if (source !== talkers()[0] || account !== sources.get()[source.id] || estimate.estimateUsd !== chatSource()?.estimateUsd)
      throw Error('The text source or estimate changed. Check Sources.');
    const answer = await chat([{ role: 'system', content: rules }, ...messages], TOOLS.map(({ name, description, parameters }) => ({ name, description, parameters })), signal)
      .catch((e: unknown) => { throw e instanceof PlainError ? e : new Error('The text request failed. Check Sources before trying again.'); });
    signal.throwIfAborted();
    if (!answer.tool_calls?.length && !answer.content.trim()) throw Error('The model sent no answer. Try again or choose another model.');
    turn.messages.push(answer);
    if (answer.content.trim()) turn.items.push({ kind: 'answer', text: answer.content.trim() });
    await save(turn);
    if (!answer.tool_calls?.length) return;
    await executePlan(job, turn, save, signal);
  }
  throw Error('Stopped after 12 rounds. Check the results before continuing.');
}

let channel: BroadcastChannel | undefined;
let active: { id: string; control: AbortController } | undefined;
let checking = false;
const problem = () => queueError.set('Could not save the queue. Check browser storage and reload.');
async function refresh() {
  const all = await listJobs(); jobs.set(all);
  if (active && !all.some((j) => j.id === active?.id && j.status === 'running')) active.control.abort();
}
const changed = () => { channel?.postMessage('changed'); void refresh().catch(problem); };
export async function queueRequest(text: string, thread: string, startAt?: number, settings?: AgentSettings) {
  try { await enqueue(text, thread, startAt, {...settings,tab:await claimTab()}); changed(); void tick(); return true; }
  catch { problem(); return false; }
}
export async function stopRequest(id: string) {
  if (active?.id === id) active.control.abort(new Error('Stopped. Work already sent may still cost money.'));
  try { await stopJob(id); changed(); } catch { problem(); }
}
async function tick() {
  if (!tab || checking || queueError.get()) return;
  checking = true;
  try {
    await navigator.locks.request('openhiggsfield.agent', { ifAvailable: true }, async (lock) => {
      if (!lock || !tab) return;
      await workNext(Date.now(), async (job, previous, save) => {
        const control = new AbortController(); active = { id: job.id, control };
        try { await runAgent(job, previous, save, control.signal); } finally { active = undefined; }
      }, changed, tab);
    });
  } catch { problem(); } finally { checking = false; }
}
export async function startQueue() {
  if (!navigator.locks) { queueError.set('This browser cannot run the queue. Use localhost or HTTPS.'); return; }
  if (typeof BroadcastChannel !== 'undefined') {
    channel = new BroadcastChannel('openhiggsfield.agent'); channel.onmessage = () => void refresh().catch(problem);
  }
  try { await claimTab(); await refresh(); } catch { problem(); return; }
  window.addEventListener('pageshow', event => {
    if (event.persisted) void claimTab().then(refresh).then(tick).catch(problem);
  });
  void tick();
  window.setInterval(() => {
    const all = jobs.get();
    if (!channel) void refresh().catch(problem);
    if (nextJob(all, Date.now(), tab) || all.some((j) => j.status === 'running')) void tick();
  }, 1000);
}

export async function retryRequest(id: string) {
  try { await retryJob(id,await claimTab()); changed(); void tick(); } catch { problem(); }
}
export async function transferRequest(job:AgentJob) {
  if (!job.settings?.tab || belongsHere(job)) return;
  try { await transferJob(job.id,job.settings.tab,await claimTab()); changed(); void tick(); } catch { problem(); }
}
