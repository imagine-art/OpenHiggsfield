import type { Blocking, Project, Shot, StageCamera, StageItem, Stance } from '@openhiggsfield/contracts';
import { movieSize, writeMovie } from '@openhiggsfield/on-device';
import { drawPlan, openStage, stagePicture } from '@openhiggsfield/scenes';
import { CAMERA_LIMITS, cameraCone, forget, keep, moveOnFloor, newBlocking, planHit, stageCamera, stageItem, stagePlan, stagePreset, stageView, STAGE_KINDS, STAGE_MOVES, STANCES } from '@openhiggsfield/studio-core';
import { Button, Dialog, Field, IconButton, Segments, Switch, toast } from '@openhiggsfield/ui';
import { Box, BrickWall, Camera, Car, Copy, Download, ImagePlus, Pause, Play, Table, Trash2, TreePine, Redo2, Undo2, UserRound, Armchair } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { fileName, save } from '../../kit/media.ts';
import './previz.css';

const icons = { person: UserRound, box: Box, wall: BrickWall, tree: TreePine, car: Car, table: Table, chair: Armchair };
const cameraFields: Record<keyof StageCamera, string> = { x: 'Camera X (m)', z: 'Camera Z (m)', height: 'Height (m)', yaw: 'Pan (°)', pitch: 'Tilt (°)', roll: 'Roll (°)', lens: 'Lens (mm)' };
const name = (s: string) => s[0]!.toUpperCase() + s.slice(1);
type End = 'start' | 'end';
interface Edit { scene: Blocking; selected: number; end: End }
interface Props { project: Project; shot: Shot; close: () => void; patch: (fields: Partial<Shot>) => void }

/** Keep partial numbers like "-" while typing. A drag or a run of keystrokes is one undo. */
function NumberField({ label, value, limits: [min, max], step = 0.05, change }: { label: string; value: number; limits: readonly [number, number]; step?: number; change: (value: number, group: boolean) => void }) {
  const [text, set] = useState<string>(); const edited = useRef(false);
  return <Field label={label}><input className="input" type="number" min={min} max={max} step={step} value={text ?? Number(value.toFixed(2))} onBlur={() => { set(undefined); edited.current = false; }} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} onChange={(e) => {
    const n = e.target.valueAsNumber; set(e.target.value);
    if (Number.isFinite(n)) { change(Math.min(max, Math.max(min, n)), edited.current); edited.current = true; }
  }} /></Field>;
}

export function Previz({ project, shot, close, patch }: Props) {
  const [scene, setScene] = useState(() => shot.blocking ?? newBlocking(shot.move, shot.speed, Number(project.setup.focal) || 35));
  const [selected, select] = useState(0); const item = scene.items[selected]; const [end, setEnd] = useState<End>('start');
  const [time, setTime] = useState(0); const [playing, play] = useState(false); const [lines, setLines] = useState(true);
  const history = useRef<Edit[]>([]); const future = useRef<Edit[]>([]); const drag = useRef<{ id: number; index: number; x: number; z: number; radius: number; moved: boolean } | null>(null);
  const canvas = useRef<HTMLCanvasElement>(null); const plot = useRef<HTMLCanvasElement>(null); const renderer = useRef<ReturnType<typeof openStage>>(null);
  const [error, setError] = useState(''); const [busy, setBusy] = useState(''); const job = useRef<AbortController | null>(null);
  const [warning, setWarning] = useState('');
  const [w, h] = project.aspect.split(':').map(Number); const aspect = w && h && w / h >= 0.25 && w / h <= 4 ? w / h : 16 / 9;
  const size = movieSize(aspect, 1280); const plan = useMemo(() => stagePlan(scene), [scene]);
  const camera = stageCamera(scene, time); const seconds = shot.durationSec;
  const seek = (t: number) => { play(false); setTime(t); if (t === 0 || t === 1) setEnd(t ? 'end' : 'start'); };
  const go = (at: End) => seek(at === 'start' ? 0 : 1);
  function edit(next: Blocking, index = selected, group = false) {
    future.current = [];
    if (!group) { history.current.push({ scene, selected, end }); if (history.current.length > 80) history.current.shift(); }
    play(false); select(index); setScene(next); patch({ blocking: next });
  }
  function step(back: boolean) {
    const last = (back ? history : future).current.pop();
    if (!last) return;
    (back ? future : history).current.push({ scene, selected, end });
    go(last.end);
    select(last.selected);
    setScene(last.scene);
    patch({ blocking: last.scene });
  }
  const undo = () => step(true);
  const redo = () => step(false);
  const add = (object: StageItem) => edit({ ...scene, items: [...scene.items, object] }, scene.items.length);
  const update = (part: Partial<StageItem>, group = false) => edit({ ...scene, items: scene.items.map((o, i) => i === selected ? { ...o, ...part } : o) }, selected, group);
  const changeCamera = (camera: StageCamera, group: boolean) => { go(end); edit({ ...scene, [end]: camera }, selected, group); };
  const remove = () => edit({ ...scene, items: scene.items.filter((_, i) => i !== selected) }, Math.max(0, selected - 1));

  useEffect(() => {
    const el = canvas.current!; const lost = () => setError('3D stopped. Reopen the stage.');
    renderer.current = openStage(el); if (!renderer.current) setError('This browser cannot draw the camera view.');
    el.addEventListener('webglcontextlost', lost);
    return () => { job.current?.abort(); el.removeEventListener('webglcontextlost', lost); renderer.current?.close(); renderer.current = null; };
  }, []);
  useEffect(() => {
    if (job.current) return;
    const view = stageCamera(scene, time);
    if (!error) try { renderer.current?.draw(scene.items, stageView(view, aspect)); } catch { setError('3D stopped. Reopen the stage.'); }
    const g = plot.current?.getContext('2d');
    if (g) drawPlan(g, plan, cameraCone(view, aspect), view, selected);
  }, [scene, time, aspect, plan, selected, error]);
  useEffect(() => {
    if (!playing) return;
    let frame = 0; const start = performance.now() - (time === 1 ? 0 : time * seconds * 1000);
    const tick = (now: number) => { const t = Math.max(0, (now - start) / (seconds * 1000)); if (t >= 1) seek(1); else { setTime(t); frame = requestAnimationFrame(tick); } };
    frame = requestAnimationFrame(tick); return () => cancelAnimationFrame(frame);
  }, [playing, seconds]);

  function pointer(e: PointerEvent<HTMLCanvasElement>) {
    const bounds = e.currentTarget.getBoundingClientRect(); const active = drag.current; const radius = active?.radius ?? plan.radius;
    const x = ((e.clientX - bounds.left) * 2 / bounds.width - 1) * radius; const z = ((e.clientY - bounds.top) * 2 / bounds.height - 1) * radius;
    if (e.type === 'pointerdown') {
      if (active || e.button !== 0) return;
      const halo = 24 * radius / bounds.width;
      const onCamera = Math.hypot(x - camera.x, z - camera.z) <= halo;
      const index = onCamera ? -1 : planHit(plan.objects, x, z, halo);
      const hit = onCamera ? camera : scene.items[index]; if (!hit) return;
      if (index >= 0) select(index);
      else if (time !== 0 && time !== 1) { toast('Choose Start or End to move the camera.'); return; }
      play(false); e.currentTarget.setPointerCapture(e.pointerId);
      drag.current = { id: e.pointerId, index, x: x - hit.x, z: z - hit.z, radius, moved: false };
    } else if (active?.id === e.pointerId) {
      const hit = active.index < 0 ? scene[end] : scene.items[active.index]; if (!hit) return;
      const next = moveOnFloor(hit, x - active.x, z - active.z);
      if (next.x === hit.x && next.z === hit.z) return;
      if ('lens' in next) changeCamera(next, active.moved); else update(next, active.moved);
      active.moved = true;
    }
  }

  async function output(kind: 'movie' | 'still' | 'guide' | 'take') {
    const target = canvas.current; const stage = renderer.current; if (!target || !stage || job.current) return;
    const movie = kind === 'movie' || kind === 'take';
    setWarning('');
    play(false); const controller = new AbortController(); job.current = controller; const signal = controller.signal;
    const draw = (t: number) => stage.draw(scene.items, stageView(stageCamera(scene, t), aspect));
    setBusy(movie ? 'Saving movie…' : 'Saving picture…');
    try {
      if (movie) {
        const blob = await writeMovie({ canvas: target, seconds, draw, signal, onProgress: (f) => setBusy(`Saving movie · ${Math.round(100 * f)}%`) });
        if (!blob.size || !blob.type.startsWith('video/mp4')) throw new Error('This browser cannot save MP4. Try Chrome or Safari.');
        if (signal.aborted) return;
        if (kind === 'movie') save(blob, fileName(shot.title + ' blocking', blob.type));
        else {
          const videoId = await keep(blob, shot.title + ' motion');
          if (signal.aborted) await forget(videoId);
          else { patch({ blocking: scene, videoId }); close(); }
        }
      } else {
        draw(time);
        const image = await stagePicture(target);
        if (signal.aborted) return;
        if (kind === 'still') { save(image, fileName(shot.title + ' frame', image.type)); return; }
        const guideId = await keep(image, shot.title + ' guide');
        if (signal.aborted) await forget(guideId);
        else { patch({ blocking: scene, guideId }); close(); }
      }
    } catch (e) { if (!signal.aborted) setWarning((e as Error).message + ' Your earlier takes are still available.'); }
    finally { job.current = null; setBusy(''); if (renderer.current && !error) { try { draw(time); } catch { setError('3D stopped. Reopen the stage.'); } } }
  }

  return <Dialog open plain title="Block in 3D" onClose={close}>
    <div className="previz" onKeyDown={(e) => {
      if (busy || e.target instanceof HTMLInputElement) return;
      if ((e.ctrlKey || e.metaKey) && ['z','y'].includes(e.key.toLowerCase())) {
        e.preventDefault();
        if (e.shiftKey || e.key.toLowerCase() === 'y') redo(); else undo();
      }
      if (e.key === 'Delete' && item && !(e.target instanceof HTMLSelectElement)) { e.preventDefault(); remove(); }
    }}>
      <div className="pv-toolbar row wrap">
        <strong className="grow cut">{shot.title}</strong>
        <Button size="small" disabled={!history.current.length || !!busy} onClick={undo}><Undo2 size={14} />Undo</Button>
        <Button size="small" disabled={!future.current.length || !!busy} onClick={redo}><Redo2 size={14} />Redo</Button>
        {busy ? <><span role="status" className="small">{busy}</span><Button onClick={() => job.current?.abort()}>Cancel</Button></> : <>
          <Button size="small" disabled={!!error} onClick={() => void output('still')}><Download size={15} />Save PNG</Button>
          <Button size="small" disabled={!!error} onClick={() => void output('movie')}><Download size={15} />Save the move</Button>
          <Button size="small" disabled={!!error} onClick={() => void output('guide')}><ImagePlus size={15} />Use as shot picture</Button>
          <Button size="small" tone="lime" disabled={!!error} onClick={() => void output('take')}>Use motion take</Button>
        </>}
      </div>
      {warning && <p className="pv-toolbar small" role="alert">{warning}</p>}
      <div className="pv-body" inert={!!busy}>
        <div className="pv-monitor stack">
          <div className="row small dim"><Camera size={15} /><strong>Camera view</strong><span className="grow">{project.aspect} · {Math.round(camera.lens)} mm</span>Thirds<Switch label="Rule of thirds" on={lines} onChange={setLines} /></div>
          <div className="pv-screen">
            <div className="pv-frame" style={{ width: `min(100%, ${aspect * 100}cqh)`, aspectRatio: aspect }}>
              <canvas ref={canvas} {...size} aria-label="View through camera" />
              {lines && !error && <div className="pv-thirds" />}
            </div>
            {error && <p role="alert">{error}</p>}
          </div>
          <div className="row pv-transport"><IconButton label={playing ? 'Pause move' : 'Play move'} onClick={() => play(!playing)}>{playing ? <Pause size={17} /> : <Play size={17} />}</IconButton>
            <input aria-label="Camera position in time" type="range" min={0} max={1} step={0.001} value={time} onChange={(e) => seek(Number(e.target.value))} />
            <span className="small">{(time * seconds).toFixed(2)} / {seconds} s</span>
          </div>
        </div>
        <div className="pv-camera stack">
          <div className="row wrap">
            <Segments label="Edit camera" value={end} options={[['start', 'Start'], ['end', 'End']]} onChange={go} />
            <select className="input grow" aria-label="Move preset" value={scene.preset?.move ?? ''} onChange={(e) => {
              const id = e.target.value;
              edit(id ? stagePreset(scene, id, shot.speed) : { items: scene.items, start: scene.start, end: scene.end }); go('start');
            }}><option value="">Custom move</option>{STAGE_MOVES.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select>
            <Button size="small" onClick={() => { edit({ items: scene.items, start: scene.start, end: scene.start }); go('end'); }}>Copy start to end</Button>
          </div>
          <div className="pv-fields" key={end}>{(Object.keys(cameraFields) as (keyof StageCamera)[]).map((k) =>
            <NumberField key={k} label={cameraFields[k]} value={scene[end][k]} limits={CAMERA_LIMITS[k]} step={['x', 'z', 'height'].includes(k) ? 0.05 : 1} change={(v, group) => changeCamera({ ...scene[end], [k]: v }, group)} />)}</div>
        </div>
        <div className="pv-floor stack">
          <div className="row between"><strong>From above</strong><span className="dim small">Drag to move · 1 m grid</span></div>
          <canvas ref={plot} width={720} height={720} aria-label="Floor plan and camera cone" onPointerDown={pointer} onPointerMove={pointer} onLostPointerCapture={() => { drag.current = null; }} />
          <div className="pv-add"><span className="label">Add</span>{STAGE_KINDS.map((kind) => {
            const Icon = icons[kind]; return <Button key={kind} aria-label={'Add ' + kind} onClick={() => add(stageItem(kind, scene.items.length))}><Icon size={16} />{name(kind)}</Button>;
          })}</div>
          {item && <>
            <div className="row">
              <select aria-label="Selected object" className="input grow" value={selected} onChange={(e) => select(Number(e.target.value))}>{scene.items.map((o, i) => <option key={i} value={i}>{i + 1} · {name(o.kind)}</option>)}</select>
              {item.kind === 'person' && <select aria-label="Pose" className="input grow" value={item.pose} onChange={(e) => update({ pose: e.target.value as Stance })}>{STANCES.map((s) => <option key={s} value={s}>{name(s)}</option>)}</select>}
              <IconButton label="Copy object" onClick={() => add(moveOnFloor(item, item.x + (item.x > 29 ? -1 : 1), item.z))}><Copy size={16} /></IconButton>
              <IconButton label="Delete object" onClick={remove}><Trash2 size={16} /></IconButton>
            </div>
            <div className="pv-fields" key={selected}>
              <NumberField label="X (m)" value={item.x} limits={[-30, 30]} change={(x, group) => update({ x }, group)} />
              <NumberField label="Z (m)" value={item.z} limits={[-30, 30]} change={(z, group) => update({ z }, group)} />
              <NumberField label="Turn (°)" value={item.turn} limits={[-180, 180]} step={5} change={(turn, group) => update({ turn }, group)} />
              <NumberField label="Scale" value={item.scale} limits={[0.1, 5]} change={(scale, group) => update({ scale }, group)} />
            </div>
          </>}
        </div>
      </div>
    </div>
  </Dialog>;
}
