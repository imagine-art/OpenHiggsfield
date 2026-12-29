import type { Flow, FlowEdge, FlowNode } from '@openhiggsfield/contracts';
import { boxOf, canConnect, live, newId } from '@openhiggsfield/studio-core';
import * as Y from 'yjs';
import type { CanvasDocument, View } from './pack-canvas.ts';
import { invalidateResults } from './results.ts';
import { editText } from '../../kit/live-text.ts';

const settings = ['depth', 'model', 'move', 'aspect', 'duration', 'resolution', 'what', 'voice', 'speed', 'peak'];
const personal = (node: FlowNode) => Object.fromEntries(Object.entries(node.data)
  .filter(([k]) => ['assetId', 'result', 'answer', 'runKey', 'runState', 'runNote'].includes(k)));
const filesOf = (flow: Flow) => new Map(flow.nodes.map(n => [n.id, personal(n)]));
const idOK = (s: unknown): s is string => typeof s === 'string' && /^(box|line)_[a-z0-9-]{1,64}$/i.test(s);
const coord = (v: unknown) => typeof v === 'number' && Number.isFinite(v) ? Math.max(-100000, Math.min(v, 100000)) : 0;
const socket = (edge: FlowEdge) => edge.to + '/' + edge.input;
const byKey = ([a]: [string, unknown], [b]: [string, unknown]) => a < b ? -1 : a > b ? 1 : 0;

/** The shared document contains only graph instructions. Keep files and model replies on this device. */
export class CanvasGraph {
  readonly doc = new Y.Doc();
  private readonly title = this.doc.getText('name');
  private readonly boxes = this.doc.getMap<Y.Map<unknown>>('boxes');
  private readonly wires = this.doc.getMap<FlowEdge>('wires');
  private readonly local = new Map<string, Record<string, string>>();
  private readonly id = newId('flow');
  readonly current = live<Flow>({ id: this.id, name: '', nodes: [], edges: [], updatedAt: 0 });

  readonly history: Y.UndoManager;
  // An entirely separate, unsynced undo timeline interleaves shared edits with
  // file replacements and local runs. Only the shared manager edits the room.
  private readonly timeline = new Y.Doc().getMap<{ shared: boolean; files: ReturnType<typeof filesOf> }>();
  readonly actions = new Y.UndoManager(this.timeline, { captureTimeout: 0 });
  refresh() { this.read(); }

  // Keep each editor’s viewport local, even in a shared room.
  view?: View;
  constructor(source?: CanvasDocument) {
    this.view = source?.view;
    if (source) this.change(() => source);
    this.history = new Y.UndoManager([this.title, this.boxes, this.wires], {
      captureTransaction: transaction => transaction.local,
    });
    // Undo metadata never enters the shared document. A restored box gets
    // its own local media without overwriting another editor's changes.
    this.history.on('stack-item-added', ({ stackItem }) => {
      const files = filesOf(this.current.get());
      stackItem.meta.set('files', files);
      if (!this.history.undoing && !this.history.redoing) this.timeline.set('edit', { shared: true, files });
    });
    this.actions.on('stack-item-added', ({ stackItem }) => {
      const inverse = this.actions.currStackItem;
      const action = this.timeline.get('edit');
      stackItem.meta.set('shared', inverse ? inverse.meta.get('shared') : action?.shared);
      stackItem.meta.set('files', inverse ? filesOf(this.current.get()) : action?.files);
    });
    this.actions.on('stack-item-popped', ({ stackItem, type }) => {
      if (stackItem.meta.get('shared')) {
        if (type === 'undo') this.history.undo();
        else this.history.redo();
      }
      for (const [id, fields] of stackItem.meta.get('files') as ReturnType<typeof filesOf>) {
        if (this.boxes.has(id)) this.local.set(id, fields);
      }
    });
    this.history.on('stack-item-popped', ({ stackItem }) => {
      const files = stackItem.meta.get('files') as Map<string, Record<string, string>>;
      for (const [id, data] of files) {
        if (this.boxes.has(id) && !this.local.has(id)) this.local.set(id, data);
      }
    });
    this.doc.on('afterTransaction', transaction => {
      if (!transaction.local) this.read(true);
    });
  }

  copy() {
    return structuredClone({ ...this.current.get(), ...(this.view && { view: this.view }), id: newId('flow'), updatedAt: Date.now() });
  }

  recordResults(previous: Flow) {
    this.history.stopCapturing();
    this.timeline.set('edit', { shared: false, files: filesOf(previous) });
  }

  change(edit: (flow: Flow) => Flow) {
    const prev = this.current.get();
    const next = edit(prev);
    const last = this.history?.undoStack.at(-1);
    this.doc.transact(() => {
      if (prev.name !== next.name) editText(this.title, next.name);
      for (const n of prev.nodes) {
        if (next.nodes.some(other => other.id === n.id)) continue;
        this.boxes.delete(n.id);
        this.local.delete(n.id);
        for (const [key, edge] of this.wires) if (edge?.from === n.id || edge?.to === n.id) this.wires.delete(key);
      }
      for (const [index, n] of next.nodes.entries()) {
        if (prev.nodes.includes(n)) continue;
        let box = this.boxes.get(n.id);
        if (!box) {
          box = new Y.Map();
          this.boxes.set(n.id, box);
          box.set('type', n.type);
          box.set('index', index);
          box.set('text', new Y.Text());
        }
        if (box.get('x') !== n.x) box.set('x', n.x);
        if (box.get('y') !== n.y) box.set('y', n.y);
        const text = box.get('text');
        if (text instanceof Y.Text && text.toString() !== (n.data.text ?? '')) editText(text, n.data.text ?? '');
        for (const key of settings) {
          if (n.data[key] !== box.get(key)) {
            if (n.data[key] === undefined) box.delete(key);
            else box.set(key, n.data[key]);
          }
        }
        this.local.set(n.id, personal(n));
      }
      for (const edge of prev.edges) if (!next.edges.some(e => e.id === edge.id)) this.wires.delete(socket(edge));
      for (const edge of next.edges) if (!prev.edges.includes(edge)) {
        const { id, from, to, input } = edge;
        this.wires.set(socket(edge), { id, from, to, input });
      }
    });
    // Replacing a file alone never creates a transaction on the shared document.
    if (this.history && this.history.undoStack.at(-1) === last && next.nodes.some(n =>
      n.type === 'upload' && n.data.assetId !== prev.nodes.find(old => old.id === n.id)?.data.assetId)) {
      this.recordResults(prev);
    }
    this.read();
  }

  private read(remote = false) {
    const nodes: FlowNode[] = [];
    const entries = [...this.boxes].filter(([, b]) => b instanceof Y.Map);
    entries.sort((a, b) => coord(a[1].get('index')) - coord(b[1].get('index')) || byKey(a, b));
    for (const [id, box] of entries) {
      const type = box.get('type');
      if (!idOK(id) || typeof type !== 'string' || !boxOf(type)) continue;
      const data = { ...this.local.get(id) };
      const text = box.get('text');
      if (text instanceof Y.Text && text.length) data.text = text.toString();
      for (const key of settings) {
        const value = box.get(key);
        if (typeof value === 'string') data[key] = value;
      }
      nodes.push({ id, type, x: coord(box.get('x')), y: coord(box.get('y')), data });
    }
    for (const id of this.local.keys()) if (!this.boxes.has(id)) this.local.delete(id);
    const flow: Flow = { id: this.id, name: this.title.toString(), nodes, edges: [], updatedAt: Date.now() };
    // Concurrent rewiring can close a loop. Every participant evaluates the same port order.
    for (const [key, edge] of [...this.wires].sort(byKey)) {
      if (!edge || !idOK(edge.id) || !idOK(edge.from) || !idOK(edge.to) || typeof edge.input !== 'string') continue;
      const { id, from, to, input } = edge;
      if (key === socket(edge) && !flow.edges.some(e => e.id === id) && !canConnect(flow, from, to, input)) {
        flow.edges.push({ id, from, to, input });
      }
    }
    const next = remote ? invalidateResults(this.current.get(), flow) : flow;
    if (next !== flow) for (const node of next.nodes) this.local.set(node.id, personal(node));
    this.current.set(next);
  }
}
