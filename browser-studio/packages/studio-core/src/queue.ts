import type { ChatMessage } from '@openhiggsfield/contracts';
import { changeRow, readAll, write } from './database.ts';
import { newId } from './store.ts';
import { MAX_SCHEDULE_CAP_USD, nextRun, type ScheduleRule } from './agent-schedule.ts';
export { describeRule, nextRun, SCHEDULE_HOURS, MAX_SCHEDULE_CAP_USD, withinCap, type ScheduleRule } from './agent-schedule.ts';

export interface ToolResult { text: string; creation?: string; link?: { name: string; href: string } }
export type Attachment = { name: string; image: string } | { name: string; text: string };
export interface AgentSettings {
  /** Only the submitting tab has the approved accounts, estimates and usage counters. */
  tab?: string;
  attachments?: Attachment[];
  memory?: boolean;
  skill?: { name: string; tool: 'make_storyboard' | 'find_ideas' };
  capUsd?: number;
  chat?: { provider: string; model: string };
  repeat?: { rule: Exclude<ScheduleRule, {kind:'once'}>; zone: string };
}
export type AgentItem = { kind: 'user' | 'answer' | 'bad'; text: string }
  | { kind: 'plan'; text: string; estimateUsd: number | null; state: 'review' | 'approved' | 'blocked' }
  | { kind: 'tool'; words: string; done?: ToolResult; creation?: string };
export interface Talk { items: AgentItem[]; messages: ChatMessage[]; reservedUsd?: number | null }
export interface AgentJob extends Talk {
  id: string; thread: string; text: string; createdAt: number; startAt: number;
  settings?: AgentSettings;
  attempts?: number;
  status: 'waiting' | 'running' | 'finished' | 'failed'; error?: string;
}
export async function enqueue(text: string, thread: string, startAt = Date.now(), settings?: AgentSettings) {
  if (!text.trim() || !Number.isFinite(startAt)) throw new Error('Check the request and start time.');
  const { capUsd, repeat } = settings ?? {};
  if (capUsd !== undefined && (!Number.isFinite(capUsd) || capUsd < 0 || capUsd > MAX_SCHEDULE_CAP_USD))
    throw Error('Check the spending limit.');
  if (repeat && (capUsd === undefined || !Number.isFinite(nextRun(repeat.rule, repeat.zone, startAt))))
    throw Error('Choose a valid schedule and spending limit.');
  const job: AgentJob = { id: newId('agent'), thread, text: text.trim(), createdAt: Date.now(), startAt, status: 'waiting', items: [], messages: [], settings };
  await write('agentJobs', job); return job;
}
export const listJobs = async () => (await readAll<AgentJob>('agentJobs')).sort((a, b) => a.createdAt - b.createdAt);
const update = (id: string, status: AgentJob['status'], patch: Partial<AgentJob>) =>
  changeRow<AgentJob>('agentJobs', id, (old) => old.status === status ? { ...old, ...patch } : undefined);
export const stopJob = (id: string) => changeRow<AgentJob>('agentJobs', id, (j) => {
  if (j.status !== 'waiting' && j.status !== 'running') return;
  return { ...j, status: 'failed', error: j.status === 'waiting' ? 'Stopped.' : 'Stopped. Work already sent may still cost money.' };
});
/** Resume only an explicitly requested failed run. Never fork a second repeating schedule. */
export const retryJob = (id: string, tab?: string) => changeRow<AgentJob>('agentJobs', id, (j) => {
  if (j.status !== 'failed') return;
  const { repeat: _repeat, ...settings } = j.settings ?? {};
  return { ...j, settings:{...settings,tab:tab ?? settings.tab}, status: 'waiting', startAt: Date.now(), error: undefined, attempts: (j.attempts ?? 1) + 1 };
});
export const transferJob = (id:string, previous:string, tab:string) => changeRow<AgentJob>('agentJobs', id, old => {
  if (old.status !== 'waiting' || old.settings?.tab !== previous) return;
  return {...old, settings:{...old.settings,tab}};
});
const eligible = (j:AgentJob, now:number, tab?:string) => j.status === 'waiting' && j.startAt <= now && (!j.settings?.tab || j.settings.tab === tab);
export const nextJob = (all: AgentJob[], now: number, tab?:string) => all.filter(j => eligible(j,now,tab)).sort((a, b) => a.startAt - b.startAt)[0];

type Worker = (job: AgentJob, previous: ChatMessage[], save: (talk: Talk) => Promise<void>) => Promise<void>;
/** Called only while holding the queue's exclusive Web Lock. Any old running row lost its worker. */
export async function workNext(now: number, work: Worker, changed: () => void, tab?:string) {
  const all = await listJobs();
  for (const old of all) if (old.status === 'running') {
    await update(old.id, 'running', { status: 'failed', error: 'The tab closed during this job. Check the library. No step was repeated.' }); changed();
  }
  const next = nextJob(all, now, tab); if (!next) return;
  // Wait for the transaction to commit before any paid work. A failed claim never starts a request.
  const job = await changeRow<AgentJob>('agentJobs', next.id, (old, append) => {
    if (!eligible(old, now, tab)) return;
    const repeat = old.settings?.repeat;
    if (repeat) {
      // Claim and schedule atomically. Sleeping through several runs starts just one.
      const startAt = nextRun(repeat.rule, repeat.zone, now);
      if (startAt !== null && Number.isFinite(startAt)) append({
        id: newId('agent'), thread: newId('chat'), status: 'waiting', createdAt: now, startAt,
        settings: old.settings, text: old.text, items: [], messages: [],
      });
    }
    return { ...old, status: 'running' };
  });
  if (!job) return;
  changed();
  const previous = all.filter((j) => j.thread === job.thread && j.status === 'finished').flatMap((j) => j.messages);
  try {
    await work(job, previous, async ({ items, messages, reservedUsd }) => {
      if (!await update(job.id, 'running', { items, messages, reservedUsd })) throw new Error('Stopped.');
      changed();
    });
    await update(job.id, 'running', { status: 'finished' });
  } catch (e) {
    await update(job.id, 'running', { status: 'failed', error: e instanceof Error ? e.message : 'The request failed.' });
  }
  changed();
}
