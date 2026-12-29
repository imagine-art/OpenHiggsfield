import type { ChatToolCall } from '@openhiggsfield/contracts';
import { creations, isRunning, withinCap, type AgentItem, type AgentJob, type Talk, type ToolResult } from '@openhiggsfield/studio-core';
import { TOOLS } from './agent-tools.ts';
import { prepareMedia } from './assistant.ts';
import { confirmStep } from './approval.tsx';
import { pickUp } from './studio.ts';

const labels: Record<string, string> = {
  make_image: 'Make a picture', make_video: 'Make a clip', make_storyboard: 'Write a shot list',
  save_element: 'Save an element', list_models: 'Check available models', find_ideas: 'Find ideas',
};
export const money = (price: number | null) => price === null ? 'Price unknown' :
  price === 0 ? '$0' : '$' + price.toFixed(6).replace(/0{1,4}$/, '') + ' estimated';

export function checkLimit(turn: Talk, job: AgentJob, price: number | null) {
  const result = withinCap(job.settings?.capUsd ?? null, turn.reservedUsd ?? 0, price);
  if (!result.ok) throw Error('Stopped before sending because ' + result.reason + '. Check your estimates in GPU or start a new request with a different limit.');
}

// Record the reservation before submission. A lost provider response can still mean a charge.
export function reserve(turn: Talk, price: number | null) {
  turn.reservedUsd = price === null || turn.reservedUsd === null ? null : Math.round(((turn.reservedUsd ?? 0) + price) * 1e6) / 1e6;
}

type Step = {
  id: string; label: string; details: string; price: number | null; ask: boolean;
  run: (link: (id: string) => Promise<void>) => Promise<ToolResult>;
};

async function propose(call: ChatToolCall, job: AgentJob, signal: AbortSignal, pendingId?: string): Promise<Step> {
  const tool = TOOLS.find(t => t.name === call.function.name);
  if (!tool) throw Error('The model asked for an unknown tool. Try a simpler request.');
  const label = labels[tool.name]!;
  const id = call.id;
  let args: Record<string,string>;
  try {
    args = Object.fromEntries(Object.entries(JSON.parse(call.function.arguments || '{}')).map(([key, value]) => [key, String(value ?? '')]));
  } catch { throw Error('The model sent unreadable settings. Try a simpler request.'); }

  if ('media' in tool) {
    const earlier = pendingId && creations.find(pendingId);
    const result = (creation: string) => ({ text: 'Made the ' + tool.media + ' with id ' + creation + '.', creation });
    if (earlier && (earlier.handle || earlier.note === 'resume' || earlier.status === 'done' || isRunning(earlier.id))) {
      return { id, label, details: 'Collect the existing result', price: 0, ask: false, async run(link) {
        await link(earlier.id);
        if (isRunning(earlier.id)) throw Error('This is still running in Library. Wait for it to finish, then retry.');
        const collected = earlier.status === 'done' ? earlier : await pickUp(earlier);
        if (collected?.status !== 'done') throw Error('Check this job in Library. No new request was sent.');
        return result(collected.id);
      } };
    }
    const references = job.settings?.attachments?.flatMap(a => 'image' in a ? [a.image] : []) ?? [];
    const from = args.from || (references.length === 1 ? references[0] : undefined);
    if (!from && references.length > 1) throw Error('Choose one reference for each step. Try sending the pictures separately.');
    const prepared = await prepareMedia(tool.media, { ...args, from, seconds: args.seconds ? Number(args.seconds) : undefined });
    const details = [prepared.words, from && ('Reference · ' + (creations.find(from)?.title || creations.find(from)?.prompt || 'Library picture'))].filter(Boolean).join('\n');
    return { id, label, details, price: prepared.quote.estimateUsd, ask: true, async run(link) {
      const { jobId, done } = prepared.start('Agent', signal);
      await link(jobId);
      const made = await done;
      if (made.status !== 'done') throw Error(made.error || 'Generation failed. Check Library before trying again.');
      return result(made.id);
    } };
  }
  const write = tool.name === 'save_element' || tool.name === 'make_storyboard';
  if (tool.name === 'save_element' && !args.from) {
    const ref = job.settings?.attachments?.find(a => 'image' in a);
    if (ref) args.from = ref.image;
  }
  if (tool.name === 'save_element' && args.from && !creations.find(args.from)?.assetId) throw Error('Choose the reference picture again.');
  const details = [label, args.name, args.about, args.title, args.scene, args.look, args.aspect, args.words, args.kind].filter(Boolean).join('\n');
  return { id, label, details, price: 0, ask: write, run: () => tool.run(args, signal) };
}

/** Only skip tool calls for which the matching result was committed after this exact answer. */
export function outstanding(turn: Talk) {
  const index = turn.messages.findLastIndex(message => message.role === 'assistant');
  const calls = turn.messages[index]?.tool_calls ?? [];
  const completed = new Set(turn.messages.slice(index + 1).map(message => message.tool_call_id));
  if (calls.length > 24 || calls.some(call => !call.id) || new Set(calls.map(call => call.id)).size !== calls.length)
    throw Error('The model sent an invalid plan. Ask for fewer steps.');
  return calls.filter(call => !completed.has(call.id));
}

export async function executePlan(job: AgentJob, turn: Talk, save: (talk: Talk) => Promise<void>, signal: AbortSignal) {
  const calls = outstanding(turn);
  if (!calls.length) return;
  const pending = turn.items.at(-1);
  const pendingId = pending?.kind === 'tool' && !pending.done ? pending.creation : undefined;
  const steps: Step[] = [];
  for (const call of calls) {
    signal.throwIfAborted();
    steps.push(await propose(call, job, signal, steps.length === 0 ? pendingId : undefined));
  }
  const estimateUsd = steps.some(s => s.price === null) ? null : Math.round(steps.reduce((sum, step) => sum + (step.price ?? 0), 0) * 1e6) / 1e6;
  if (steps.some(s => s.ask)) {
    const text = steps.map((step, i) => (i + 1) + '. ' + step.details + '\n' + money(step.price)).join('\n\n');
    const plan: Extract<AgentItem, {kind:'plan'}> = { kind:'plan', text, estimateUsd, state:'review' };
    turn.items.push(plan);
    await save(turn);
    try {
      checkLimit(turn, job, estimateUsd);
      const summary = ['Review ' + steps.length + (steps.length === 1 ? ' step' : ' steps') + ' · ' + money(estimateUsd), text].join('\n\n');
      if (!await confirmStep('Agent', summary, signal)) throw Error('Declined. No step in this plan started.');
    } catch (error) {
      plan.state = 'blocked';
      await save(turn);
      throw error;
    }
    plan.state = 'approved';
  }
  for (const step of steps) {
    signal.throwIfAborted();
    const item: Extract<AgentItem, {kind:'tool'}> = { kind:'tool', words:step.label };
    turn.items.push(item);
    checkLimit(turn, job, step.price);
    reserve(turn, step.price);
    await save(turn);
    signal.throwIfAborted();
    const done = await step.run(async id => { item.creation = id; await save(turn); });
    signal.throwIfAborted();
    item.done = done;
    turn.messages.push({ role:'tool', tool_call_id:step.id, content:done.text });
    await save(turn);
  }
}
