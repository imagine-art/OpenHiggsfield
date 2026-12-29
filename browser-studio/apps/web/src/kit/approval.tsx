import { live } from '@openhiggsfield/studio-core';
import { Button, Dialog, Switch } from '@openhiggsfield/ui';
import { useLive } from './live.ts';

type Caller = 'Agent' | 'MCP';
let serial = 0;
interface Question { id: number; caller: Caller; words: string; answer(yes: boolean): void }
const questions = live<Question[]>([]);
const ask = { Agent: live(true), MCP: live(true) };
export function confirmStep(caller: Caller, words: string, signal: AbortSignal) {
  signal.throwIfAborted();
  if (!ask[caller].get()) return Promise.resolve(true);
  return new Promise<boolean>((resolve) => {
    const cancel = () => q.answer(false);
    const q = { id: ++serial, caller, words, answer(yes: boolean) {
      signal.removeEventListener('abort', cancel); questions.set((all) => all.filter((item) => item !== q)); resolve(yes);
    } };
    signal.addEventListener('abort', cancel, { once: true }); questions.set((all) => [...all, q]);
  });
}
export function AskFirst({ caller }: { caller: Caller }) {
  const on = useLive(ask[caller]); const label = caller === 'Agent' ? 'Ask before running a plan' : 'Ask before each picture or clip';
  return <div><div className="row between small"><span>{label}</span><Switch label={label} on={on} onChange={ask[caller].set} /></div>
    <p className="faint small">{on ? 'Turn this off to allow local jobs until reload. Paid requests always require approval.' : 'Local jobs can run until reload. Paid requests still require approval.'}</p></div>;
}
export function Approval() {
  const [q] = useLive(questions); if (!q) return null;
  return <Dialog key={q.id} open title={q.caller + ' request'} onClose={() => q.answer(false)}><div className="stack">
    <p style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', maxHeight: '40dvh', overflow: 'auto' }} tabIndex={0}>{q.words}</p>
    <p className="dim">Your source may charge for this step.</p>
    <div className="row wrap"><Button data-focus onClick={() => q.answer(false)}>Decline</Button><Button tone="lime" onClick={() => q.answer(true)}>Allow once</Button></div>
  </div></Dialog>;
}
