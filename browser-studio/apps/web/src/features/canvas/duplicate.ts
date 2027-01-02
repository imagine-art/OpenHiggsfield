import type { Flow } from '@openhiggsfield/contracts';
import { newId } from '@openhiggsfield/studio-core';

export function duplicateBoxes(flow: Flow, selected: ReadonlySet<string>) {
  const group = flow.nodes.filter(node => selected.has(node.id));
  if (!group.length) return flow;

  const ids = new Map(group.map(node => [node.id, newId('box')]));
  const offset = Math.max(...flow.nodes.map(node => node.x)) - Math.min(...group.map(node => node.x)) + 340;
  const copies = group.map(node => {
    const data = { ...node.data };
    for (const key of ['answer', 'result', 'runKey', 'runState', 'runNote']) delete data[key];
    return { ...node, id: ids.get(node.id)!, x: node.x + offset, data };
  });
  const wires = flow.edges.flatMap(edge => {
    const from = ids.get(edge.from);
    const to = ids.get(edge.to);
    return from && to ? [{ ...edge, id: newId('line'), from, to }] : [];
  });
  return { ...flow, nodes: [...flow.nodes, ...copies], edges: [...flow.edges, ...wires] };
}
