// @xyflow/react 12.12.1 and @xyflow/system 0.0.84, MIT (xyflow-LICENSE.txt).
// https://github.com/xyflow/xyflow/tree/1bc405cd113618c17fd181b931a9fe573bec9fee
import {
  Background, Handle, Panel, Position, ReactFlow, ViewportPortal, applyEdgeChanges, applyNodeChanges, getBezierPath, getNodesBounds,
  useNodesInitialized, useReactFlow,
  type Connection, type Edge, type Node, type NodeProps, type ReactFlowInstance, type Viewport,
} from '@xyflow/react';
import '@xyflow/react/dist/base.css';
import { useEffect, useImperativeHandle, useRef, useState, type ReactNode, type Ref } from 'react';
import type { Flow, FlowNode } from '@openhiggsfield/contracts';
import { boxOf, canConnect, connect, newId } from '@openhiggsfield/studio-core';
import { IconButton, toast } from '@openhiggsfield/ui';
import { Copy } from 'lucide-react';
import { duplicateBoxes } from './duplicate.ts';
import type { View } from './pack-canvas.ts';

type Point = { x: number; y: number };
type Step = Node<{ node: FlowNode; body: ReactNode }, 'step'>;
type Visual = Pick<Step, 'measured' | 'selected' | 'dragging'> & { position?: Point };
type Edit = (change: (current: Flow) => Flow) => void;
export type Surface = {
  add: (type: string) => void;
  focus: (node: FlowNode) => void;
  fit: () => void;
  zoomIn: () => void;
  zoomOut: () => void;
};

function StepCard({ data, isConnectable }: NodeProps<Step>) {
  const kind = boxOf(data.node.type);
  if (!kind) return null;
  return <>
    {data.body}
    {kind.inputs.map(({ id, name, port }, index) => <Handle key={id} id={id} type="target" position={Position.Left}
      className={'port port-' + port} style={{ top: 66 + index * 30 }} isConnectable={isConnectable}
      data-port={id} title={name} aria-label={kind.name + ', input ' + name}><span>{name}</span></Handle>)}
    {kind.output && <Handle type="source" position={Position.Right} isConnectable={isConnectable}
      className={'port port-' + kind.output} style={{ top: 66 }} aria-label={kind.name + ', output'}
      title="Drag to an input, or tap both dots"/>}
  </>;
}

const nodeTypes = { step: StepCard };
const framing = { padding: { x: '24px', top: '24px', bottom: '84px' }, maxZoom: 1.1 } as const;
const position = ({ x, y }: Point) => ({ x, y });
const viewOf = ({ x, y, zoom }: Viewport): View => ({ x, y, k: zoom });

// A newly added box has no bounds until React Flow has measured its controls.
function FocusAfterAdd({ id, done }: { id: string; done: () => void }) {
  const ready = useNodesInitialized();
  const { getNode, fitView } = useReactFlow<Step>();
  useEffect(() => {
    if (!ready || !getNode(id)?.measured?.width) return;
    void fitView({ ...framing, nodes: [{ id }] });
    done();
  }, [ready, id, getNode, fitView, done]);
  return null;
}

/** Controlled graph. Only project coordinates and validated links enter history, archives and rooms.
 * React Flow owns measurements, selection gestures, zoom and transient connections. */
export function CanvasSurface({ ref, flow, initial, onView, edit, busy, render, pointer, children }: {
  ref: Ref<Surface>; flow: Flow; initial?: View; onView: (view: View) => void; edit: Edit; busy: boolean;
  render: (node: FlowNode) => ReactNode; pointer?: (at: Point | null) => void; children?: ReactNode;
}) {
  const pane = useRef<HTMLDivElement>(null);
  const api = useRef<ReactFlowInstance<Step, Edge> | null>(null);
  const [pending, setPending] = useState<string>();
  const [visual, update] = useState<Map<string, Visual>>(() => new Map());
  const [selectedEdges, selectEdges] = useState<Set<string>>(() => new Set());
  const [firstFit] = useState(() => !initial && flow.nodes.length > 0 ? {
    ...framing, nodes: typeof window !== 'undefined' && window.innerWidth < 620 ? [{ id: flow.nodes[0]!.id }] : undefined,
  } : undefined);
  const focus = ({ id }: FlowNode) => { void api.current?.fitView({ ...framing, nodes: [{ id }] }); };
  useImperativeHandle(ref, () => ({
    focus,
    fit: () => { void api.current?.fitView(framing); },
    zoomIn: () => { void api.current?.zoomIn(); },
    zoomOut: () => { void api.current?.zoomOut(); },
    add(type: string) {
      if (!pane.current || !api.current) return;
      const rect = pane.current.getBoundingClientRect();
      const narrow = rect.width < 620;
      const shift = (flow.nodes.length % 6) * 26;
      const at = api.current.screenToFlowPosition({ x: rect.left + rect.width / 2, y: rect.top + 100 });
      const node = {
        id: newId('box'), type, data: {},
        x: narrow ? Math.max(-340, ...flow.nodes.map(n => n.x)) + 340 : Math.round(at.x - 130 + shift),
        y: narrow ? 80 : Math.round(at.y + shift),
      };
      edit(f => ({ ...f, nodes: [...f.nodes, node] }));
      if (narrow) setPending(node.id);
    },
  }));

  const nodes: Step[] = flow.nodes.map(node => ({
    id: node.id, type: 'step', position: position(node), data: { node, body: render(node) },
    ariaLabel: boxOf(node.type)?.name + ' box', dragHandle: '.box header', className: 'desk-step', ...visual.get(node.id),
  }));
  const selected = new Set(nodes.filter(node => node.selected).map(node => node.id));
  const duplicate = () => {
    edit(current => duplicateBoxes(current, selected));
    update(new Map());
    selectEdges(new Set());
    requestAnimationFrame(() => void api.current?.fitView(framing));
  };
  const byId = new Map(flow.nodes.map(node => [node.id, boxOf(node.type)]));
  const edges: Edge[] = flow.edges.map(({ id, from, to, input }) => ({
    id, source: from, target: to, targetHandle: input, interactionWidth: 20,
    className: 'wire wire-' + byId.get(from)?.output, selected: selectedEdges.has(id),
    ariaLabel: 'Disconnect ' + byId.get(from)?.name + ' from ' + byId.get(to)?.name,
  }));
  const join = ({ source, target, targetHandle }: Connection, previous?: Edge) => {
    const input = targetHandle ?? '';
    const next = previous ? { ...flow, edges: flow.edges.filter(e => e.id !== previous.id) } : flow;
    const why = canConnect(next, source, target, input);
    if (why) { toast(why, { bad: true }); return; }
    if (previous?.source === source && previous.target === target && previous.targetHandle === input) return;
    if (!previous && flow.edges.some(edge => edge.from === source && edge.to === target && edge.input === input)) return;
    edit(f => connect(previous ? { ...f, edges: f.edges.filter(e => e.id !== previous.id) } : f,
      { id: newId('line'), from: source, to: target, input }));
  };
  const remove = (boxes: Step[], wires: Edge[]) => {
    const deleted = new Set([...boxes, ...wires].map(item => item.id));
    edit(f => ({
      ...f, nodes: f.nodes.filter(n => !deleted.has(n.id)),
      edges: f.edges.filter(e => !deleted.has(e.id) && !deleted.has(e.from) && !deleted.has(e.to)),
    }));
  };
  return <ReactFlow<Step, Edge> ref={pane} className="desk-flow" aria-label="Canvas" colorMode="dark"
    nodes={nodes} edges={edges} nodeTypes={nodeTypes} proOptions={{ hideAttribution: true }}
    defaultViewport={initial ? { ...position(initial), zoom: initial.k } : { x: 60, y: 40, zoom: 1 }}
    minZoom={Math.min(0.1, initial?.k ?? 1)} maxZoom={2} panOnScroll zoomOnPinch zoomOnScroll={false}
    fitView={!!firstFit} fitViewOptions={firstFit}
    onInit={instance => {
      api.current = instance;
      pane.current?.querySelector('.react-flow__viewport')?.classList.add('desk-in');
      onView(viewOf(instance.getViewport()));
    }}
    // With panOnScroll React Flow delays onMoveEnd, even for the zoom buttons.
    // Record the transform before a quick Save, Export or navigation.
    onViewportChange={v => onView(viewOf(v))}
    onPointerMove={e => {
      if (pointer && api.current) pointer(api.current.screenToFlowPosition({ x: e.clientX, y: e.clientY }));
    }}
    onPointerLeave={() => pointer?.(null)}
    noWheelClassName="box-body"
    nodesDraggable={!busy} nodesConnectable={!busy} edgesReconnectable={!busy} elementsSelectable={!busy}
    nodesFocusable={!busy} edgesFocusable={!busy} deleteKeyCode={busy ? null : ['Backspace', 'Delete']}
    onConnect={edge => join(edge)} onReconnect={(edge, connection) => join(connection, edge)}
    onEdgeClick={busy ? undefined : (_, edge) => remove([], [edge])}
    onDelete={({ nodes, edges }) => remove(nodes, edges)}
    onBeforeDelete={async () => !busy && !document.querySelector('dialog[open], [aria-modal="true"]') &&
      !document.activeElement?.closest('input, textarea, select, [contenteditable="true"]')}
    onEdgesChange={changes => {
      const next = applyEdgeChanges(changes, edges);
      selectEdges(new Set(next.filter(edge => edge.selected).map(edge => edge.id)));
    }}
    onNodesChange={changes => {
      const next = applyNodeChanges(changes, nodes);
      // Retain the live drag positions locally. Commit all moved boxes together on release,
      // or immediately for a keyboard nudge. Pause during a drag without splitting history.
      update(new Map(next.map(({ id, selected, measured, dragging, position }) => [
        id, { selected, measured, dragging, ...(dragging && { position }) },
      ])));
      const moved = new Map<string, Point>();
      for (const { id, position: at, data, dragging } of next) {
        if (!dragging && (at.x !== data.node.x || at.y !== data.node.y)) moved.set(id, at);
      }
      if (moved.size) edit(f => ({ ...f, nodes: f.nodes.map(n => {
        const at = moved.get(n.id);
        return at ? { ...n, ...position(at) } : n;
      }) }));
    }}>
    <Background gap={24} size={1.25} color="#ffffff23"/>
    {selected.size > 0 && <Panel position="top-left">
      <IconButton label="Duplicate selected boxes" disabled={busy} onClick={duplicate}>
        <Copy size={16} />
      </IconButton>
    </Panel>}
    {pending && <FocusAfterAdd id={pending} done={() => setPending(undefined)} />}
    {children && <ViewportPortal>{children}</ViewportPortal>}
  </ReactFlow>;
}

/** Static template thumbnails reuse the same graph geometry without mounting a live editor per card. */
export function Sketch({ flow }: { flow: Pick<Flow, 'nodes' | 'edges'> }) {
  const nodes = flow.nodes.map(n => ({ id: n.id, position: position(n), data: n.data, width: 260, height: 180 }));
  const bounds = getNodesBounds(nodes);
  const byId = new Map(flow.nodes.map(n => [n.id, n]));
  return <svg className="sketch" viewBox={`${bounds.x - 40} ${bounds.y - 40} ${Math.max(600, bounds.width + 80)} ${Math.max(300, bounds.height + 80)}`} aria-hidden>
    {flow.edges.map(e => {
      const a = byId.get(e.from), b = byId.get(e.to);
      if (!a || !b) return null;
      const [d] = getBezierPath({ sourceX: a.x + 260, sourceY: a.y + 90, sourcePosition: Position.Right,
        targetX: b.x, targetY: b.y + 90, targetPosition: Position.Left });
      return <path key={e.id} d={d}/>;
    })}
    {flow.nodes.map(n => <g key={n.id}>
      <rect x={n.x} y={n.y} width="260" height="180" rx="22"/>
      <text x={n.x + 22} y={n.y + 46}>{boxOf(n.type)?.name}</text>
    </g>)}
  </svg>;
}
