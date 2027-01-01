import { expect, it } from 'vitest';
import * as Y from 'yjs';
import type { Flow, FlowNode } from '@openhiggsfield/contracts';
import { connect, order } from '@openhiggsfield/studio-core';
import { CanvasGraph } from './graph.ts';
import { duplicateBoxes } from './duplicate.ts';

const node = (id: string, type: string, data: FlowNode['data'] = {}): FlowNode => ({ id, type, x: 1, y: 2, data });
const abc = () => {
  const source: Flow = {
    id: 'original', name: 'Board', updatedAt: 0, edges: [],
    nodes: [node('box_a', 'prompt', { text: 'Moon' }), node('box_b', 'image'), node('box_c', 'image')]
  };
  const a = new CanvasGraph(source), b = new CanvasGraph();
  sync(a, b);
  return { a, b, source };
};
function sync(a: CanvasGraph, b: CanvasGraph) {
  const left = Y.encodeStateAsUpdate(a.doc), right = Y.encodeStateAsUpdate(b.doc);
  Y.applyUpdate(a.doc, right);
  Y.applyUpdate(b.doc, left);
}

it('duplicates only the selected boxes and their internal wires in one undo step', () => {
  const { source } = abc();
  source.nodes[1] = { ...source.nodes[1]!, x: 410, data: { result: 'old', runState: 'done', runKey: 'old', model: 'test' } };
  source.edges = [
    { id: 'line_a', from: 'box_a', to: 'box_b', input: 'text' },
    { id: 'line_b', from: 'box_a', to: 'box_c', input: 'text' },
  ];
  const ids = new Set(['box_a', 'box_b']);
  const copy = duplicateBoxes(source, ids);
  const [first, second] = copy.nodes.slice(3);
  expect(first!.x).toBeGreaterThan(410);
  expect(second!.x - first!.x).toBe(409);
  expect(first!.data).toEqual({ text: 'Moon' });
  expect(second!.data).toEqual({ model: 'test' });
  expect(source.nodes[1]!.data.result).toBe('old');
  expect(new Set(copy.nodes.map(n => n.id)).size).toBe(5);
  expect(copy.edges).toHaveLength(3);
  expect(copy.edges[2]).toMatchObject({ from: first!.id, to: second!.id, input: 'text' });
  expect(copy.edges[2]!.id).not.toBe('line_a');
  expect(duplicateBoxes(source, new Set(['removed']))).toBe(source);

  const graph = new CanvasGraph(source);
  expect(graph.current.get().edges).toHaveLength(2);
  graph.change(flow => duplicateBoxes(flow, ids));
  expect(graph.current.get().nodes).toHaveLength(5);
  expect(graph.current.get().edges).toHaveLength(3);
  graph.actions.undo();
  graph.refresh();
  expect(graph.current.get().nodes).toHaveLength(3);
  expect(graph.current.get().edges).toHaveLength(2);
});

it('merges concurrent text, model settings and position edits on one box', () => {
  const { a, b } = abc();
  a.change(f => ({ ...f, nodes: f.nodes.map((n): FlowNode => n.id === 'box_a' ? { ...n, data: { text: 'Full Moon' } } : { ...n, x: -42 }) }));
  b.change(f => ({ ...f, nodes: f.nodes.map((n): FlowNode => n.id === 'box_a' ? { ...n, data: { text: 'Moon rises' } } : { ...n, data: { aspect: '1:1' } }) }));
  sync(a, b);
  expect(a.current.get().nodes).toEqual(b.current.get().nodes);
  expect(a.current.get().nodes[0]!.data.text).toBe('Full Moon rises');
  expect(a.current.get().nodes[1]).toMatchObject({ x: -42, data: { aspect: '1:1' } });
});

it('keeps source media, replies and unrecognized fields out of room updates', () => {
  const { source } = abc();
  const a = new CanvasGraph({ ...source, nodes: [
    node('box_upload', 'upload', { assetId: 'private-file', key: 'private-key' }),
    node('box_write', 'write', { answer: 'private-answer', text: 'Extend' }),
    node('box_c', 'image', { result: 'private-result', model: 'local/model' })
  ] });
  const b = new CanvasGraph();
  sync(a, b);
  expect(new TextDecoder().decode(Y.encodeStateAsUpdate(a.doc))).not.toContain('private-');
  expect(b.copy().nodes.map(n => n.data)).toEqual([{}, { text: 'Extend' }, { model: 'local/model' }]);
  b.change(f => ({ ...f, nodes: f.nodes.map(n => n.type === 'upload' ? { ...n, data: { assetId: 'different-file' } } : n) }));
  a.change(f => ({ ...f, name: 'Updated' }));
  sync(a, b);
  expect(a.copy().nodes[0]!.data).toEqual({ assetId: 'private-file' });
  expect(b.copy().nodes[0]!.data).toEqual({ assetId: 'different-file' });
});

it('preserves both independent additions and saves a snapshot without changing its source', () => {
  const { a, b, source } = abc();
  a.change(f => ({ ...f, nodes: [...f.nodes, node('box_d', 'note')] }));
  b.change(f => ({ ...f, nodes: [...f.nodes, node('box_e', 'upload')] }));
  sync(a, b);
  const copy = b.copy();
  expect(copy.id).not.toBe(source.id);
  expect(copy.id).not.toBe(a.copy().id);
  expect(copy.nodes).toHaveLength(5);
  expect(copy.nodes).toEqual(a.current.get().nodes);
  copy.nodes[0]!.data.text = 'Mine';
  expect(b.current.get().nodes[0]!.data.text).toBe('Moon');
  expect(source.nodes).toHaveLength(3);
});

it('converges to one acyclic graph after two valid edits would form a loop', () => {
  const { a, b } = abc();
  a.change(f => connect(f, { id: 'line_1', from: 'box_b', to: 'box_c', input: 'image' }));
  b.change(f => connect(f, { id: 'line_2', from: 'box_c', to: 'box_b', input: 'image' }));
  sync(a, b);
  expect(a.current.get().edges).toEqual(b.current.get().edges);
  expect(a.current.get().edges).toHaveLength(1);
  expect(order(b.current.get()).flat()).toHaveLength(3);
});

it('resolves competing inputs and removes dangling links on concurrent deletion', () => {
  const { a, b } = abc();
  a.change(f => ({ ...f, nodes: [...f.nodes, node('box_d', 'prompt')] }));
  sync(a, b);
  a.change(f => connect(f, { id: 'line_1', from: 'box_a', to: 'box_b', input: 'text' }));
  b.change(f => connect(f, { id: 'line_2', from: 'box_d', to: 'box_b', input: 'text' }));
  sync(a, b);
  expect(a.current.get().edges).toHaveLength(1);
  expect(b.current.get().edges).toEqual(a.current.get().edges);
  a.change(f => ({ ...f, nodes: f.nodes.filter(n => n.id !== 'box_b') }));
  b.change(f => connect(f, { id: 'line_3', from: 'box_b', to: 'box_c', input: 'image' }));
  sync(a, b);
  expect(a.current.get().edges).toEqual([]);
  expect(b.current.get().edges).toEqual([]);
});

it('drops unsupported peer nodes, invalid positions and private field injections', () => {
  const { a, b } = abc();
  const map = b.doc.getMap<Y.Map<unknown>>('boxes');
  map.get('box_b')!.set('x', Infinity);
  map.get('box_b')!.set('result', 'other-file');
  map.get('box_c')!.set('type', 'unsupported');
  sync(a, b);
  expect(a.current.get().nodes).toHaveLength(2);
  expect(a.current.get().nodes[1]).toMatchObject({ x: 0, data: {} });
});

it('shares speech settings without leaking a local run record or result', () => {
  const { source } = abc();
  const a = new CanvasGraph({ ...source, nodes: [
    node('box_voice', 'speech', { voice: 'af_bella', speed: '1.25', runKey: 'private-word', result: 'private-file', runState: 'done' }),
    node('box_mix', 'level', { peak: '-6', runNote: 'private-error' })
  ] });
  const b = new CanvasGraph();
  sync(a, b);
  expect(new TextDecoder().decode(Y.encodeStateAsUpdate(a.doc))).not.toContain('private-');
  expect(b.copy().nodes.map(n => n.data)).toEqual([{ voice: 'af_bella', speed: '1.25' }, { peak: '-6' }]);
  expect(a.copy().nodes[0]?.data.runKey).toBe('private-word');
});

it('undoes local edits while keeping peer work and restoring private files only at the source', () => {
  const { source } = abc();
  const a = new CanvasGraph({ ...source, nodes: [node('box_upload', 'upload', { assetId: 'private-image' })] });
  const b = new CanvasGraph();
  sync(a, b);
  expect(b.history.canUndo()).toBe(false);
  a.change(f => ({ ...f, nodes: [] }));
  b.change(f => ({ ...f, name: 'Peer change' }));
  sync(a, b);
  a.history.undo();
  a.refresh();
  sync(a, b);
  expect(a.copy().name).toBe('Peer change');
  expect(a.copy().nodes[0]?.data.assetId).toBe('private-image');
  expect(b.copy().nodes[0]?.data.assetId).toBeUndefined();
  expect(new TextDecoder().decode(Y.encodeStateAsUpdate(a.doc))).not.toContain('private-');
  a.history.redo();
  a.refresh();
  expect(a.copy().nodes).toHaveLength(0);
});
