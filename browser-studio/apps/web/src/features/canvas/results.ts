import type { Flow, FlowNode } from '@openhiggsfield/contracts';

function sameSettings(a: FlowNode | undefined, b: FlowNode) {
  return a && a.type === b.type && (a.data === b.data ||
    Object.keys(a.data).length === Object.keys(b.data).length &&
    Object.keys(a.data).every(key => a.data[key] === b.data[key]));
}

/** Keep the last output available to download, but don't show changed steps as complete. */
function invalidate(flow: Flow, changed: Set<string>): Flow {
  if (!changed.size) return flow;
  for (const id of changed) for (const edge of flow.edges) if (edge.from === id) changed.add(edge.to);
  return { ...flow, nodes: flow.nodes.map(node => {
    if (!changed.has(node.id) || node.data.runState !== 'done') return node;
    const data = { ...node.data };
    delete data.runState;
    delete data.runKey;
    delete data.runNote;
    return { ...node, data };
  }) };
}

/** Room updates rebuild each object, including unchanged boxes and wires. */
export function invalidateResults(previous: Flow, next: Flow): Flow {
  const changed = new Set<string>();
  const nodes = new Map(previous.nodes.map(n => [n.id, n]));
  for (const node of next.nodes) if (!sameSettings(nodes.get(node.id), node)) changed.add(node.id);
  if (next.edges !== previous.edges) {
    const old = new Map(previous.edges.map(e => [e.id, e]));
    for (const edge of next.edges) {
      const prior = old.get(edge.id);
      if (!prior || prior.from !== edge.from || prior.to !== edge.to || prior.input !== edge.input) {
        if (prior) changed.add(prior.to);
        changed.add(edge.to);
      }
      old.delete(edge.id);
    }
    for (const edge of old.values()) changed.add(edge.to);
  }
  return invalidate(next, changed);
}

export function invalidateDependents(flow: Flow, id: string) {
  return invalidate(flow, new Set(flow.edges.filter(e => e.from === id).map(e => e.to)));
}
