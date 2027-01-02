import { askForSetup } from '../../kit/studio.ts';
import type { Flow, FlowNode } from '@openhiggsfield/contracts';
import { asset, assetLink, BOXES, boxOf, canConnect, canvasFiles, connect, flows, keep, live, newId, releaseCanvasFiles, runFlow, sources, type BoxKind } from '@openhiggsfield/studio-core';
import { MOVES } from '@openhiggsfield/catalog';
import { Button, Dialog, Field, IconButton, MenuItem, Pop, Spinner, toast } from '@openhiggsfield/ui';
import { ArrowLeft, CircleCheck, ListTree, Maximize2, Minus, Play, Plus, Unplug, Trash2, TriangleAlert, Users } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useDocumentHistory } from '../../kit/use-document-history.ts';
import { DocumentButtons, RoomButtons } from './document-controls.tsx';
import { CanvasSurface, type Surface } from './flow-adapter.tsx';
import type { CanvasDocument, View } from './pack-canvas.ts';
import { fileName, save, picture, type Media } from '../../kit/media.ts';
import { to } from '../../kit/router.ts';
import type { CanvasGraph } from './graph.ts';
import { browserSpeech } from '@openhiggsfield/providers';
import { useAsset, useLive } from '../../kit/live.ts';
import { choiceKeys, modelKey, preferences, stepModels, work } from './steps.ts';
import { lastRun, Progress, type State } from './progress.tsx';
import { invalidateDependents, invalidateResults } from './results.ts';
import { MediaSlot } from '../../kit/media-pick.tsx';
import { settle } from '../../kit/draft.ts';
import { askForSource, canChat, describe, isOn, modelLists } from '../../kit/studio.ts';

function Shown({ id, kind }: { id: string | undefined; kind: string }) {
  const url = useAsset(id);
  if (!url) return null;
  if (kind === 'audio') return <>
    <audio src={url} controls preload="metadata" />
    <a className="btn btn-soft btn-small" download="voiceover.wav" href={url}>Download WAV</a>
  </>;
  const download = async () => {
    const output = await asset(id);
    if (!output) { toast('This file is missing. Run the step again.', { bad: true }); return; }
    save(output, fileName('canvas-' + kind, output.type));
  };
  return <>{kind === 'video' ? <video src={url} controls playsInline /> : <img src={url} alt="Result" />}
    <Button size="small" onClick={() => void download()}>Download {kind === 'video' ? 'clip' : 'picture'}</Button></>;
}
type Patch = (values: Record<string, string>) => void;

function PictureSlot({ id, set, loading }: { id?: string; set: Patch; loading: (value: boolean) => void }) {
  const [current, show] = useState<Media>();
  const [missing, report] = useState(false);
  useEffect(() => {
    let mounted = true;
    show(undefined);
    report(false);
    if (id) void asset(id).then(async blob => {
      const url = blob && await assetLink(id);
      if (!mounted) return;
      if (url && blob) show({ url, blob, assetId: id, name: 'Picture', kind: 'image' });
      else report(true);
    });
    return () => { mounted = false; };
  }, [id]);
  const change = async (media?: Media) => {
    if (!media) { set({ assetId: '' }); return; }
    loading(true);
    try {
      (await picture(media.blob)).close();
      set({ assetId: media.assetId ?? await keep(media.blob, media.name) });
    } catch {
      toast('Could not open the photo. Check its format and available space.', { bad: true });
    } finally {
      loading(false);
      URL.revokeObjectURL(media.url);
    }
  };
  return <>
    {missing && <small className="bad-text">This picture is missing. Add it again.</small>}
    <MediaSlot accept="image" label="Add a picture" value={current?.assetId === id ? current : undefined}
      onChange={media => void change(media)} />
  </>;
}

const labels = { aspect: 'Shape', duration: 'Length', resolution: 'Quality' };
function ModelControls({ node, hasPicture, set }: { node: FlowNode; hasPicture: boolean; set: Patch }) {
  useLive(modelLists);
  useLive(sources);
  const { models, chosen } = stepModels(node, hasPicture);
  const connected = chosen && isOn(chosen.provider);
  useEffect(() => {
    if (connected && chosen?.partial) void describe(chosen).catch(e => toast((e as Error).message, { bad: true }));
  }, [chosen, connected]);
  return <>
    <select className="input" aria-label="Model" value={node.data.model ?? ''} onChange={e => set({ model: e.target.value })}>
      <option value="">{chosen && !node.data.model ? 'Local · ' + chosen.name : 'Use a connected local model'}</option>
      {node.data.model && !chosen && <option disabled value={node.data.model}>Saved model unavailable for these inputs</option>}
      {models.map(m => <option key={modelKey(m)} value={modelKey(m)}>{m.name}{isOn(m.provider) ? '' : ' (not connected)'}</option>)}
    </select>
    {!connected && <Button size="small" onClick={() => askForSource('Connect a model that supports these inputs.', chosen?.provider)}>Set up a model</Button>}
    {chosen && choiceKeys.map(key => {
      const field = chosen[key];
      if (!field?.values.length) return null;
      return <select key={key} className="input" aria-label={labels[key]} value={settle(node.data[key] ?? preferences[key], field)}
        onChange={e => set({ [key]: e.target.value })}>
        {field.values.map(value => <option key={value} value={value}>{labels[key]} · {field.labels?.[value] ?? value}</option>)}
      </select>;
    })}
  </>;
}

function Box({ node, kind, state, onChange: set, onRemove, onRun, busy, loading, hasPicture }: {
  node: FlowNode; kind: BoxKind; state?: State; onChange: Patch; onRemove: () => void; onRun: () => void;
  busy: boolean; loading: (value: boolean) => void; hasPicture: boolean;
}) {
  useLive(sources);
  return <article className={`box box-${state?.state ?? 'idle'}`} inert={busy} data-box={node.id}>
    <header>
      <strong>{kind.name}</strong>
      {state?.state === 'running' ? <Spinner size={14} /> : state?.state === 'done' ? <CircleCheck size={14} color="var(--good)" /> :
        state?.state === 'failed' ? <TriangleAlert size={14} color="var(--bad)" /> : null}
      <span className="grow" />
      {kind.output && node.type !== 'prompt' && node.type !== 'upload' &&
        <IconButton className="nodrag" label="Run up to here" onClick={onRun}><Play size={13} /></IconButton>}
      <IconButton className="nodrag" label={`Delete ${kind.name}`} onClick={onRemove}><Trash2 size={13} /></IconButton>
    </header>
    <div className="box-body nodrag nopan">
      {node.type === 'write' && !canChat() && <Button size="small" onClick={() => askForSetup('text')}>Set up a model</Button>}
      {node.type === 'speech' && <>
        <select className="input" aria-label="Voice" value={node.data.voice ?? 'af_heart'} onChange={e => set({ voice: e.target.value })}>
          {browserSpeech.voice!.values.map(id => <option key={id} value={id}>{browserSpeech.voice!.labels?.[id]}</option>)}
        </select>
        <select className="input" aria-label="Speed" value={node.data.speed ?? '1'} onChange={e => set({ speed: e.target.value })}>
          {browserSpeech.extras[0]!.values.map(value => <option key={value} value={value}>{value}× speed</option>)}
        </select>
        <small className="dim">Kokoro · English · Up to 124 MB on first use</small>
      </>}
      {node.type === 'level' && <>
        <select className="input" aria-label="Target peak" value={node.data.peak ?? '-3'} onChange={e => set({ peak: e.target.value })}>
          {['-1', '-3', '-6', '-9', '-12'].map(value => <option key={value} value={value}>{value} dB peak</option>)}
        </select>
        <small className="dim">10 ms fade at each edge</small>
      </>}
      {(node.type === 'prompt' || node.type === 'note') &&
        <textarea className="input" rows={node.type === 'note' ? 3 : 5} aria-label={kind.name}
          value={node.data.text ?? ''} placeholder={node.type === 'note' ? 'Remember to…' : 'Describe it'}
          onChange={e => set({ text: e.target.value })} />}
      {node.type === 'cutout' && <select className="input" aria-label="What is in the picture?"
        value={node.data.what ?? 'any'} onChange={e => set({ what: e.target.value })}>
        <option value="quick">Quick subject · U²-NetP (5 MB)</option>
        <option value="any">Anything (100–192 MB, once)</option>
        <option value="person">One person (7 MB, once)</option>
      </select>}
      {node.type === 'upload' && <PictureSlot id={node.data.assetId} set={set} loading={loading} />}
      {(node.type === 'image' || node.type === 'video') && <ModelControls node={node} hasPicture={hasPicture} set={set}/>}
      {(node.type === 'image' || node.type === 'video' || node.type === 'write') &&
        <input className="input" aria-label="Extra words" value={node.data.text ?? ''}
          placeholder={node.type === 'write' ? 'How? Shorter, darker…' : 'Extra words (optional)'} onChange={e => set({ text: e.target.value })} />}
      {node.type === 'enlarge' && <small className="dim">Uses Real-ESRGAN. Downloads the model and browser tools on first use.</small>}
      {node.type === 'camera' && <>
        <select className="input" aria-label="Photo depth" value={node.data.depth ?? 'measure'} onChange={e => set({ depth: e.target.value })}>
          <option value="quick">Quick estimate · offline</option>
          <option value="measure">Try depth model · 27–50 MB</option>
        </select>
        <select className="input" aria-label="Camera move" value={node.data.move ?? 'dolly-in'} onChange={(e) => set({ move: e.target.value })}>{MOVES.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select></>}
      {(node.data.result || node.data.answer) && node.data.runState !== 'done' && <small className="dim">Previous result</small>}
      {node.data.result && kind.output && kind.output !== 'text' && node.type !== 'upload' && <Shown id={node.data.result} kind={kind.output} />}{node.type === 'write' && node.data.answer && <p className="small dim">{node.data.answer}</p>}{state?.note && state.state !== 'done' && <p className={`small ${state.state === 'failed' ? 'bad-text' : 'faint'}`}>{state.note}</p>}</div>
  </article>;
}
function Connections({ flow, edit, busy }: { flow: Flow; busy: boolean; edit: (change: (f: Flow) => Flow) => void }) {
  const [open, toggle] = useState(false);
  const inputs = flow.nodes.flatMap((node, index) => boxOf(node.type)!.inputs.map(input => ({ node, index, input })));
  return <>
    <IconButton label="Edit connections" disabled={busy || !inputs.length} onClick={() => toggle(true)}><Unplug size={16} /></IconButton>
    <Dialog title="Edit connections" open={open} onClose={() => toggle(false)}>
      <div className="stack">
        <p className="dim">Pick a source for each input. Only compatible boxes appear in the list.</p>
        {open && inputs.map(({ node, input, index }) => {
          const wire = flow.edges.find(e => e.to === node.id && e.input === input.id);
          const label = (index + 1) + '. ' + boxOf(node.type)!.name + ' · ' + input.name;
          return <Field label={label} key={node.id + input.id}>
            <select className="input" aria-label={label} value={wire?.from ?? ''} onChange={e => {
              const from = e.target.value;
              edit(f => from ? connect(f, { id: newId('line'), from, to: node.id, input: input.id }) :
                { ...f, edges: f.edges.filter(edge => edge.id !== wire?.id) });
            }}>
              <option value="">Disconnected</option>
              {flow.nodes.map((other, i) => !canConnect(flow, other.id, node.id, input.id) &&
                <option key={other.id} value={other.id}>{i + 1}. {boxOf(other.type)?.name}</option>)}
            </select>
          </Field>;
        })}
        <Button tone="white" onClick={() => toggle(false)}>Done</Button>
      </div>
    </Dialog>
  </>;
}
export type Point = { x: number; y: number };
export type Collaborator = { id: number; name: string; color: string; point?: Point };
type Sharing = { graph: CanvasGraph; peers: Collaborator[]; point: (p: Point | null) => void; leave: () => void };
export function Desk({ first, sharing }: { first: CanvasDocument; sharing?: Sharing }) {
  const [mine] = useState(() => live<Flow>(first));
  const graph = sharing?.graph;
  const flow = useLive(graph?.current ?? mine);
  const desk = useRef<Surface>(null);
  const initial = useRef(first.view ?? graph?.view);
  const [view] = useState(() => live<View>(initial.current ?? { x: 60, y: 40, k: 1 }));
  const [zoom, setZoom] = useState(view.get().k);
  const remember = (value: View) => {
    view.set(value);
    if (graph) graph.view = value;
    setZoom(value.k);
  };
  const [progress, setStates] = useState<Record<string, State>>({});
  const [running, setBusy] = useState(false);
  const [uploading, loading] = useState(false);
  const busy = running || uploading;
  const states = running ? progress : lastRun(flow);
  const history = useDocumentHistory<Flow>(first, next => {
    mine.set({ ...next, updatedAt: Date.now() });
  }, !graph && !busy);
  // Undo can bring back a replaced picture, so its file stays until this canvas is closed.
  useEffect(() => {
    if (graph) return;
    const seen = new Set(canvasFiles(mine.get()));
    const unsubscribe = mine.subscribe(() => canvasFiles(mine.get()).forEach(id => seen.add(id)));
    return () => {
      unsubscribe();
      canvasFiles(mine.get()).forEach(id => seen.delete(id));
      // The last edit is saved first, while the page closes.
      queueMicrotask(() => void releaseCanvasFiles(seen).catch(() => toast('Files this canvas no longer uses could not be removed, so they still take up space.', { bad: true })));
    };
  }, [graph, mine]);
  const update = (f: (x: Flow) => Flow, record: boolean, group?: unknown) => {
    if (graph) {
      if (group === undefined) graph.history.stopCapturing();
      graph.change(f);
    } else {
      const next = { ...f(mine.get()), updatedAt: Date.now() };
      if (record) history.record(next, group);
      mine.set(next);
    }
  };
  const edit = (f: (x: Flow) => Flow, group?: unknown) => {
    if (controller.current) { toast('Stop the run before changing the canvas.'); return; }
    const active = document.activeElement;
    update(previous => invalidateResults(previous, f(previous)), true, group ?? (active instanceof HTMLTextAreaElement || active instanceof HTMLInputElement ? active : undefined));
  };
  const focusBox = (node: FlowNode) => desk.current?.focus(node);
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => {
    controller.current?.abort();
    controller.current = null;
  }, []);
  const start = async (only?: string, retry?: string) => {
    if (!flow.nodes.length || busy || controller.current) return;
    if (sharing && !confirm('Run this shared graph on your device? Check the boxes and connections first. Model calls may send your files to a connected provider and incur charges.')) return;
    const current = new AbortController();
    controller.current = current;
    setBusy(true);
    setStates(retry || only ? lastRun(flow) : {});
    try {
      await runFlow(flow, (node, inputs) => work(node, inputs, note => {
        if (!current.signal.aborted) setStates(s => ({ ...s, [node.id]: { state: 'running', note } }));
      }, current.signal), (id, state, detail, runKey) => {
        if (controller.current !== current) return;
        const note = typeof detail === 'string' ? detail : '';
        setStates(s => ({ ...s, [id]: { state, note } }));
        const patch: Record<string, string> = { runState: state, runNote: note, runKey: runKey ?? '' };
        if (state === 'done' && detail && typeof detail !== 'string') {
          if (detail.port === 'text') patch.answer = detail.text;
          else { patch.result = detail.assetId; void assetLink(detail.assetId); }
        }
        update(f => {
          const node = f.nodes.find(n => n.id === id);
          if (!node) return f;
          if (node.type === 'prompt') delete patch.answer;
          if (node.type === 'upload') delete patch.result;
          // A partial rerun can replace an input to a previously completed branch.
          const changed = (patch.result !== undefined && node.data.result !== patch.result) ||
            (patch.answer !== undefined && node.data.answer !== patch.answer);
          const next = changed ? invalidateDependents(f, id) : f;
          return { ...next, nodes: next.nodes.map(n => n.id === id ? { ...n, data: { ...n.data, ...patch } } : n) };
        }, false);
      }, only, { signal: current.signal, retry, hasFile: async id => !!await asset(id) });
      if (graph && controller.current === current) graph.recordResults(flow);
      if (!graph && controller.current === current) {
        history.record(mine.get());
        const snapshot: CanvasDocument = { ...mine.get(), view: view.get() };
        await flows.save(snapshot);
      }
    } catch (error) {
      toast((error as Error).message, { bad: true });
    } finally {
      controller.current = null;
      setBusy(false);
    }
  };
  return <div className="desk-page"><header className="desk-top">{sharing ? <IconButton label="Leave room" onClick={sharing.leave}><ArrowLeft size={17} /></IconButton> : <a className="icon-btn" href="#/canvas" aria-label="All canvases"><ArrowLeft size={17} /></a>}<input className="desk-name" aria-label="Name" value={flow.name} readOnly={busy} onChange={(e) => edit((f) => ({ ...f, name: e.target.value }))} /><span className="grow" />
    {graph ? <RoomButtons graph={graph} busy={busy} flow={flow} view={view}/> :
      <DocumentButtons history={history} busy={busy} flow={flow} view={view}/>}
    {!sharing && <a className="icon-btn" href={to('canvas/room', { source: flow.id })} aria-label="Work together" title="Work together"><Users size={17} /></a>}<Pop label="Add a box" disabled={busy} className="btn btn-soft" width={280} face={<><Plus size={15} />Add</>}>{(close) => BOXES.map((b) => <MenuItem key={b.type} end={b.about} onClick={() => { desk.current?.add(b.type); close(); }}>{b.name}</MenuItem>)}</Pop>{uploading ? <span role="status" className="btn btn-soft">Opening…</span> : running ? <Button tone="white" onClick={() => controller.current?.abort()}>Stop</Button> :
      <Button tone="lime" disabled={!flow.nodes.some(node => node.type !== 'note')} onClick={() => void start()}><Play size={14} />Run all</Button>}</header>
    <div className="desk">
      <CanvasSurface ref={desk} flow={flow} initial={initial.current} onView={remember} edit={edit} busy={busy}
        pointer={sharing?.point} render={n => {
          const kind = boxOf(n.type);
          return kind && <Box node={n} kind={kind} state={states[n.id]} busy={busy} loading={loading}
            hasPicture={flow.edges.some(e => e.to === n.id && e.input === 'image')} onRun={() => void start(n.id)}
            onChange={data => edit(f => ({ ...f, nodes: f.nodes.map(x => x.id === n.id ? { ...x, data: { ...x.data, ...data } } : x) }))}
            onRemove={() => edit(f => ({
              ...f, nodes: f.nodes.filter(x => x.id !== n.id), edges: f.edges.filter(x => x.from !== n.id && x.to !== n.id),
            }))}/>;
        }}>
        {sharing?.peers.map(({ id, point, color, name }) => point && <div key={id} className="desk-peer" style={{ left: point.x, top: point.y, color }}><svg viewBox="0 0 20 22" width="18" height="20" aria-hidden><path d="M1 1 L2 19 L8 14 L18 14 Z" fill="currentColor" stroke="white" /></svg><span style={{ backgroundColor: color }}>{name}</span></div>)}
      </CanvasSurface>
      <Progress flow={flow} states={states} busy={busy} retry={id => void start(undefined, id)} focus={focusBox} />
      {!flow.nodes.length && <div className="desk-empty"><h2>Add your first box</h2><p className="dim">Start with a prompt or a picture. Drag from the dot on its right side to join it to the next box.</p></div>}<div className="desk-zoom"><IconButton label="Smaller" onClick={() => desk.current?.zoomOut()} disabled={zoom <= Math.min(0.1, initial.current?.k ?? 1)}><Minus size={15} /></IconButton><span className="small">{Math.round(zoom * 100)}%</span><IconButton label="Bigger" onClick={() => desk.current?.zoomIn()} disabled={zoom >= 2}><Plus size={15} /></IconButton><IconButton label="Show everything" onClick={() => desk.current?.fit()} disabled={!flow.nodes.length}><Maximize2 size={14} /></IconButton>
        <Pop label="Go to a box" className="icon-btn" width={240} disabled={!flow.nodes.length} face={<ListTree size={16} />}>
          {close => flow.nodes.map((node, i) => <MenuItem key={node.id} onClick={() => { focusBox(node); close(); }}>
            {i + 1}. {boxOf(node.type)?.name}
          </MenuItem>)}
        </Pop><Connections flow={flow} edit={edit} busy={busy} /></div></div></div>;
}
