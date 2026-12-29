import type { Flow, FlowNode } from '@openhiggsfield/contracts';
import { boxOf, type StepState } from '@openhiggsfield/studio-core';
import { Button } from '@openhiggsfield/ui';
import { useState } from 'react';

export type State = { state: StepState; note?: string };
const labels = { running: 'Running', done: 'Done', failed: 'Failed', skipped: 'Skipped', stopped: 'Stopped' };

export { invalidateResults } from './results.ts';

export function lastRun(flow: Flow): Record<string, State> {
  const states: Record<string, State> = {};
  for (const { id, data } of flow.nodes) {
    const state = data.runState;
    if (state && Object.hasOwn(labels, state)) {
      states[id] = state === 'running' ? { state: 'stopped', note: 'Interrupted. Check any external job before retrying.' } :
        { state: state as StepState, note: data.runNote };
    }
  }
  return states;
}

export function Progress({ flow, states, busy, retry, focus }: {
  flow: Flow; states: Record<string, State>; busy: boolean;
  retry: (id: string) => void; focus: (node: FlowNode) => void;
}) {
  const [expanded, toggle] = useState(true);
  const steps = flow.nodes.filter(n => n.type !== 'note');
  if (!steps.some(n => states[n.id])) return null;
  const done = steps.filter(n => states[n.id]?.state === 'done').length;
  const failed = steps.filter(n => states[n.id]?.state === 'failed').length;
  return <section className="desk-progress" onPointerDown={e => e.stopPropagation()} onWheel={e => e.stopPropagation()} aria-label="Workflow progress">
    <button type="button" className="desk-summary" onClick={() => toggle(!expanded)} aria-expanded={expanded}>
      <span aria-live="polite">{done} of {steps.length} complete{failed ? ' · ' + failed + ' failed' : ''}</span>
      <span>{expanded ? 'Hide' : 'Show'}</span>
    </button>
    {expanded && <ol>{steps.map((node, i) => {
      const current = states[node.id];
      return <li key={node.id} data-state={current?.state}>
        <button type="button" onClick={() => {
          focus(node);
          if (window.matchMedia('(max-width: 700px)').matches) toggle(false);
        }}>
          <strong>{i + 1}. {boxOf(node.type)?.name}</strong>
          <small>{current ? labels[current.state] : 'Waiting'}{current?.note && ' · ' + current.note}</small>
        </button>
        {current && ['failed', 'stopped'].includes(current.state) &&
          <Button size="small" disabled={busy} onClick={() => retry(node.id)}>Retry</Button>}
      </li>;
    })}</ol>}
  </section>;
}
