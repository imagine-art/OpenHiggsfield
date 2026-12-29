import type { Flow } from '@openhiggsfield/contracts';
import { flows, type Live } from '@openhiggsfield/studio-core';
import { IconButton, toast } from '@openhiggsfield/ui';
import { Download, Redo2, Save, Undo2, Upload } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useHistoryButtons } from '../../kit/use-document-history.ts';
import { go } from '../../kit/router.ts';
import { save } from '../../kit/media.ts';
import type { CanvasDocument, View } from './pack-canvas.ts';
import type { CanvasGraph } from './graph.ts';

const saveError = () => toast('Could not save this canvas. Download a copy or free up browser storage and try again.', { bad: true });

export function OpenCanvas() {
  const file = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const open = async (source: File) => {
    setBusy(true);
    try {
      const { importCanvas } = await import('./pack-canvas.ts');
      const flow = await importCanvas(source);
      go('canvas/' + flow.id);
    } catch (e) { toast((e as Error).message, { bad: true }); }
    finally { setBusy(false); }
  };
  return <div className="canvas-import">
    <input ref={file} type="file" accept=".zip,application/zip" hidden aria-label="Canvas file" onChange={e => {
      const item = e.target.files?.[0];
      e.target.value = '';
      if (item) void open(item);
    }}/>
    <button className="chip" type="button" disabled={busy} onClick={() => file.current?.click()}><Upload size={14}/>{busy ? 'Opening…' : 'Open Canvas file'}</button>
  </div>;
}

type History = { undo: () => void; redo: () => void; canUndo: boolean; canRedo: boolean };
export function DocumentButtons({ history, busy, flow, view, shared = false }: {
  history: History; busy: boolean; flow: Flow; view: Live<View>; shared?: boolean;
}) {
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState(false);
  const [packing, setPacking] = useState(false);
  const latest = useRef<CanvasDocument>({ ...flow, view: view.get() });
  const saved = useRef<CanvasDocument | undefined>(undefined);
  const pending = useRef<CanvasDocument | undefined>(undefined);
  const sequence = useRef(0);
  const persist = async (manual = false) => {
    if (shared) return;
    const snapshot = latest.current;
    if (snapshot === pending.current || (!manual && snapshot === saved.current)) return;
    const revision = ++sequence.current;
    pending.current = snapshot;
    setSaving(true);
    try {
      await flows.save(snapshot);
      if (revision !== sequence.current) return;
      saved.current = snapshot;
      setProblem(false);
      if (manual) toast('Canvas saved on this device.');
    } catch {
      if (revision !== sequence.current) return;
      setProblem(true);
      saveError();
    } finally {
      if (revision === sequence.current) {
        pending.current = undefined;
        setSaving(false);
      }
    }
  };
  useLayoutEffect(() => {
    if (shared) return;
    let timer: ReturnType<typeof setTimeout>;
    const queue = () => {
      latest.current = { ...flow, view: view.get() };
      clearTimeout(timer);
      timer = setTimeout(() => void persist(), 180);
    };
    queue();
    const unsubscribe = view.subscribe(queue);
    return () => { unsubscribe(); clearTimeout(timer); };
  }, [shared, flow, view]);
  useEffect(() => {
    if (shared) return;
    // The gallery updates optimistically. Only a completed write confirms a safe copy.
    const flush = () => {
      if (latest.current !== saved.current && latest.current !== pending.current) void persist();
    };
    const hide = () => { if (document.visibilityState === 'hidden') flush(); };
    const key = (e: KeyboardEvent) => {
      if (e.defaultPrevented || !(e.metaKey || e.ctrlKey) || e.altKey || e.key.toLowerCase() !== 's' || document.querySelector('dialog[open]')) return;
      e.preventDefault();
      void persist(true);
    };
    window.addEventListener('keydown', key);
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', hide);
    return () => {
      window.removeEventListener('keydown', key);
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', hide);
      flush();
    };
  }, [shared]);
  const download = async () => {
    const viewport = view.get();
    setPacking(true);
    try {
      const { packCanvas } = await import('./pack-canvas.ts');
      const archive = await packCanvas(flow, viewport);
      save(archive, (flow.name.replace(/[^\p{L}\p{N}-]+/gu, '-').slice(0, 64) || 'Canvas') + '.canvas.zip');
    } catch (e) { toast((e as Error).message, { bad: true }); }
    finally { setPacking(false); }
  };
  return <div className="desk-history">
    <IconButton label="Undo canvas change" disabled={busy || !history.canUndo} onClick={history.undo}><Undo2 size={16}/></IconButton>
    <IconButton label="Redo canvas change" disabled={busy || !history.canRedo} onClick={history.redo}><Redo2 size={16}/></IconButton>
    {!shared && <IconButton label={saving ? 'Saving canvas' : problem ? 'Retry save' : 'Save canvas'} disabled={saving || busy} onClick={() => void persist(true)}>
      <Save size={16} color={problem ? 'var(--bad)' : undefined}/>
    </IconButton>}
    <IconButton label="Export canvas with files" disabled={packing || busy} onClick={() => void download()}><Download size={16}/></IconButton>
  </div>;
}

export function RoomButtons({ graph, busy, flow, view }: { graph: CanvasGraph; busy: boolean; flow: Flow; view: Live<View> }) {
  const history = useHistoryButtons(graph.actions, () => graph.refresh(), !busy);
  return <DocumentButtons history={history} busy={busy} flow={flow} view={view} shared/>;
}
