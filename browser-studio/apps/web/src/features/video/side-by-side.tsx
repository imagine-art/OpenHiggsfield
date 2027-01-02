import type { GridEnd, GridLayout, GridSettings } from '@openhiggsfield/on-device';
import { addCreation, sourceIds } from '@openhiggsfield/studio-core';
import { Button, LinkButton, Segments, Switch, toast } from '@openhiggsfield/ui';
import { ArrowLeft, Download, Play, Plus, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { lengthOfMedia } from '../../kit/duration.ts';
import { fromCreation, save, type Media } from '../../kit/media.ts';
import { MediaButton } from '../../kit/media-pick.tsx';
import { to } from '../../kit/router.ts';
import './side-by-side.css';

const LAYOUTS: readonly (readonly [GridLayout, string])[] = [['row', 'Row'], ['column', 'Column'], ['grid', 'Grid']];
const ENDS: readonly (readonly [GridEnd, string])[] = [['hold', 'Hold its last frame'], ['repeat', 'Start again'], ['stop', 'End the video']];
interface Item { id: number; media: Media; name: string; from: number; full: number }
interface Made { url: string; blob: Blob; about: string; id?: string }
const plain = (name: string) => name.replace(/\.\w{2,4}$/, '');
type Kit = Pick<typeof import('@openhiggsfield/on-device'), 'planGrid' | 'drawGrid' | 'gridMoment' | 'gridSeconds'>;

/** Plays all clips together on one canvas, drawn by the same code as the export. */
function Preview({ items, settings }: { items: Item[]; settings: GridSettings }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const players = useRef(new Map<number, HTMLVideoElement>());
  const [kit, load] = useState<Kit>();
  const [failed, fail] = useState(false);
  const [stuck, hold] = useState(false);
  const [round, again] = useState(0);
  const now = useRef({ items, settings }); now.current = { items, settings };
  useEffect(() => { void import('@openhiggsfield/on-device').then(load, () => fail(true)); }, []);
  const stamp = JSON.stringify([items.map(i => [i.id, i.from, i.full]), settings.end, settings.sound]);
  useEffect(() => {
    if (!kit) return;
    const start = performance.now(); let frame = 0, active = true;
    // A newer start interrupts an older one, which is not a problem.
    const play = (v: HTMLVideoElement) => void v.play()?.catch(error => { if (active && error?.name !== 'AbortError') hold(true); });
    hold(false);
    for (const { id, from } of items) { const v = players.current.get(id); if (v) { v.currentTime = from; play(v); } }
    const step = () => {
      const { items, settings } = now.current, g = canvas.current?.getContext('2d');
      const videos = items.map(i => players.current.get(i.id)), first = videos[0];
      if (g && first?.videoWidth && items.every(i => i.full > i.from)) {
        const plan = kit.planGrid(items.length, settings.layout, first.videoWidth / first.videoHeight, 1280);
        if (g.canvas.width !== plan.width || g.canvas.height !== plan.height) Object.assign(g.canvas, { width: plan.width, height: plan.height });
        const lengths = items.map(i => i.full - i.from), at = (performance.now() - start) / 1000, over = at >= kit.gridSeconds(lengths, settings.end);
        videos.forEach((v, i) => {
          if (!v) return;
          const want = items[i]!.from + kit.gridMoment(at, lengths[i]!, settings.end);
          if (over) v.pause();
          else if (Math.abs(v.currentTime - want) > .25 && !v.seeking) { v.currentTime = Math.min(want, items[i]!.full - .01); if (v.paused && want < items[i]!.full - .05) play(v); }
        });
        kit.drawGrid(g, plan, items.map((i, n) => ({ picture: videos[n], name: i.name })), settings.fill);
      }
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => { active = false; cancelAnimationFrame(frame); };
  }, [kit, stamp, round]);
  return <>
    {failed ? <p role="alert">The preview could not be opened. Reload the page and try again.</p> : <canvas ref={canvas} role="img" aria-label={'Preview of ' + items.map(i => i.name || 'a clip').join(', ')}/>}
    {stuck && <p role="alert">A clip could not play in the preview. Press Play again.</p>}
    {items.map((i, n) => <video key={i.id} className="beside-source" src={i.media.url} muted={settings.sound !== n} playsInline preload="auto"
      ref={v => { if (v) players.current.set(i.id, v); else players.current.delete(i.id); }}/>)}
    <Button size="small" onClick={() => again(n => n + 1)}><Play size={14}/>Play again</Button>
  </>;
}

export function SideBySide({ query }: { query: URLSearchParams }) {
  const [items, set] = useState<Item[]>([]);
  const [layout, setLayout] = useState<GridLayout>('row');
  const [fill, setFill] = useState(false);
  const [end, setEnd] = useState<GridEnd>('hold');
  const [heard, hear] = useState<number>();
  const [made, show] = useState<Made>();
  const [busy, report] = useState<{ words: string; at: number }>();
  const [error, fail] = useState('');
  const task = useRef<AbortController | null>(null), count = useRef(0), list = useRef(items); list.current = items;
  const linked = query.get('use') ?? '', names = query.get('names') ?? '';
  useEffect(() => () => { task.current?.abort(); list.current.forEach(i => URL.revokeObjectURL(i.media.url)); }, []);
  useEffect(() => () => { if (made) URL.revokeObjectURL(made.url); }, [made]);

  const edit = (next: (list: Item[]) => Item[]) => { set(next); show(undefined); fail(''); };
  const choose = <T,>(f: (v: T) => void) => (v: T) => { f(v); show(undefined); fail(''); };
  async function add(media: Media[], called: string[] = [], alive = () => true) {
    for (const [n, m] of media.entries()) {
      if (list.current.length >= 4 || m.kind !== 'video') { URL.revokeObjectURL(m.url); continue; }
      try {
        const full = await lengthOfMedia(m.blob, 'video');
        if (!alive()) { URL.revokeObjectURL(m.url); continue; }
        const item = { id: ++count.current, media: m, name: called[n] || plain(m.name), from: 0, full };
        list.current = [...list.current, item];
        set(now => [...now, item].slice(0, 4)); show(undefined);
      } catch (e) { URL.revokeObjectURL(m.url); if (alive()) fail(m.name + ': ' + (e as Error).message); }
    }
  }
  useEffect(() => {
    if (!linked) return;
    let active = true;
    void (async () => {
      const found = await Promise.all(linked.split(',').slice(0, 4).map(id => fromCreation(id)));
      const clips = found.filter(f => f?.kind === 'video') as Media[];
      if (active && clips.length < found.length) fail('A clip is not in this browser’s Library. Add it from your files.');
      // Names only belong to the clips when all of them were found.
      await add(clips, clips.length === found.length ? names.split('|') : [], () => active);
    })().catch(() => { if (active) fail('Could not read your clips from Library. Check browser storage or add files.'); });
    return () => { active = false; };
  }, [linked, names]);

  const change = (id: number, patch: Partial<Item>) => edit(now => now.map(i => i.id === id ? { ...i, ...patch } : i));
  const sound = items.findIndex(i => i.id === heard);
  const settings: GridSettings = { layout, fill, end, ...(sound >= 0 && { sound }) };
  async function start() {
    if (items.length < 2 || task.current) return;
    const job = task.current = new AbortController();
    report({ words: 'Opening your clips…', at: 0 }); fail('');
    try {
      const { sideBySide } = await import('@openhiggsfield/on-device');
      const movie = await sideBySide(items.map(i => ({ blob: i.media.blob, name: i.name, from: i.from })), settings, job.signal,
        (at, words) => { if (!job.signal.aborted) report({ words, at }); });
      job.signal.throwIfAborted();
      let id: string | undefined;
      try {
        id = (await addCreation(movie.blob, { kind: 'video', from: 'video', modelName: 'Side by side', sourceIds: sourceIds(...items.map(i => i.media.assetId)),
          prompt: 'Side by side · ' + items.map(i => i.name).filter(Boolean).join(' · ') })).id;
      } catch { toast('Library storage is full or unavailable. Download your video now.', { bad: true }); }
      if (job.signal.aborted) return;
      show({ url: URL.createObjectURL(movie.blob), blob: movie.blob, id, about: `${movie.width} × ${movie.height} · ${movie.seconds.toFixed(1)} s` });
    } catch (e) {
      if (job.signal.aborted) toast('Stopped. Your clips are unchanged.');
      else fail((e as Error).message || 'Could not make this video. Try shorter MP4 clips.');
    } finally { task.current = null; report(undefined); }
  }

  return <div className="page page-narrow beside">
    <div className="page-head"><div>
      <h1 className="display page-title">Clips side by side</h1>
      <p>Compare two to four clips in one video, with a name on each. Nothing is uploaded.</p>
    </div></div>
    <div className="beside-view" inert={!!busy}>
      {made ? <video src={made.url} controls playsInline aria-label="Your video"/>
        : items.length > 1 ? <Preview items={items} settings={settings}/>
        : <p className="dim">{items.length ? 'Add one more clip to see them together.' : 'Add two or more clips to see them together.'}</p>}
    </div>
    {made && <p role="status"><strong>{made.about}</strong>{made.id && ' · Saved to Library'}</p>}
    <fieldset className="beside-clips" disabled={!!busy}>
      {items.map((item, n) => <div key={item.id} className="beside-clip" role="group" aria-label={'Clip ' + (n + 1)}>
        <b>{n + 1}</b>
        <label className="field"><span>Name on the picture</span><input className="input" maxLength={60} value={item.name} onChange={e => change(item.id, { name: e.target.value })}/></label>
        <label className="field"><span>Start at (s)</span><input className="input" type="number" min={0} max={Math.max(0, item.full - .1)} step={.1} value={item.from}
          onChange={e => change(item.id, { from: Math.max(0, Math.min(item.full - .1, Number(e.target.value) || 0)) })}/></label>
        <Button tone="plain" disabled={!n} aria-label={`Move clip ${n + 1} earlier`} onClick={() => edit(now => now.toSpliced(n - 1, 2, now[n]!, now[n - 1]!))}><ArrowLeft size={15}/></Button>
        <Button tone="plain" aria-label={`Remove clip ${n + 1}`} onClick={() => { URL.revokeObjectURL(item.media.url); edit(now => now.filter(i => i.id !== item.id)); }}><X size={15}/></Button>
      </div>)}
      {items.length < 4 && <MediaButton accept="video" many label="Add clips" className="btn btn-soft" onPick={m => { fail(''); void add(m); }}><Plus size={15}/>Add clips</MediaButton>}
    </fieldset>
    <fieldset className="beside-bar" disabled={!!busy || items.length < 2}>
      <div className="stack"><span className="label">Arrange</span><Segments label="Arrange" value={layout} options={LAYOUTS} onChange={choose(setLayout)}/></div>
      <label className="field"><span>When a clip ends first</span><select className="input" aria-label="When a clip ends first" value={end} onChange={e => choose(setEnd)(e.target.value as GridEnd)}>
        {ENDS.map(([id, words]) => <option key={id} value={id}>{words}</option>)}</select></label>
      <label className="field"><span>Sound</span><select className="input" aria-label="Sound" value={sound < 0 ? '' : String(heard)} onChange={e => choose(hear)(e.target.value ? Number(e.target.value) : undefined)}>
        <option value="">No sound</option>{items.map((i, n) => <option key={i.id} value={i.id}>{n + 1} · {i.name || 'Clip'}</option>)}</select></label>
      <div className="row beside-fill"><Switch label="Crop to fill" on={fill} onChange={choose(setFill)}/><span>Crop to fill</span></div>
      <div className="row wrap beside-go">{made ? <>
        {made.id && <LinkButton href={to('editor', { add: made.id })}>Open in Editing Room</LinkButton>}
        <Button tone="lime" onClick={() => save(made.blob, 'side-by-side.mp4')}><Download size={15}/>Download</Button>
      </> : <Button tone="lime" disabled={items.length < 2 || !!busy} onClick={() => void start()}>Make video</Button>}</div>
    </fieldset>
    {busy && <div className="beside-busy" role="status">
      <span>{busy.words}</span><progress aria-label="Progress" value={busy.at} max={1}/><Button onClick={() => task.current?.abort()}>Stop</Button>
    </div>}
    {error && <p role="alert">{error}</p>}
    <p className="small dim">Every clip gets the same space, shaped like the first one. The video can be up to 60 seconds long.</p>
  </div>;
}
