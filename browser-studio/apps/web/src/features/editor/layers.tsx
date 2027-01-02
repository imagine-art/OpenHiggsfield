import { addLayer, changeLayer, keep, layerBox, layerRows, lengthOf, MAX_LAYERS, MIN, raiseLayer, soundFades, type Edit, type Layer, type LayerShape } from '@openhiggsfield/studio-core';
import { Button, Range, Segments, toast } from '@openhiggsfield/ui';
import { ArrowDown, ArrowUp, FileVideo, ImagePlus } from 'lucide-react';
import { useRef, type KeyboardEvent, type PointerEvent as Press } from 'react';
import { lengthOfMedia } from '../../kit/duration.ts';
import { mediaShape } from '../../kit/media-shape.ts';
import { MediaButton } from '../../kit/media-pick.tsx';
import type { Media } from '../../kit/media.ts';
import { Seconds } from './controls.tsx';
import { fadeStyle } from './sound-shape.tsx';

type Put = (f: (e: Edit) => Edit, group?: boolean) => void;
interface Props { edit: Edit; put: Put; chosen: string | undefined; select: (id: string) => void }

/** Follows one pointer until it is released. */
function follow(move: (e: PointerEvent) => void) {
  const stop = () => {
    window.removeEventListener('pointermove', move);
    for (const end of ['pointerup', 'pointercancel']) window.removeEventListener(end, stop);
  };
  window.addEventListener('pointermove', move);
  for (const end of ['pointerup', 'pointercancel']) window.addEventListener(end, stop);
}

/** The panel: add a layer, then set how the chosen one looks and plays. */
export function LayerTools({ edit, put, chosen, select, time }: Props & { time: number }) {
  const layers = edit.layers ?? [];
  const layer = layers.find(l => l.id === chosen);
  const now = useRef(edit); now.current = edit;
  async function add(file: Media) {
    const id = edit.id;
    try {
      const kind = file.kind === 'video' ? 'video' as const : 'image' as const;
      const { width, height } = await mediaShape(file);
      const full = kind === 'image' ? 60 : await lengthOfMedia(file.blob, kind);
      const assetId = file.assetId ?? await keep(file.blob, file.name);
      if (now.current.id !== id) return;
      if ((now.current.layers?.length ?? 0) >= MAX_LAYERS) throw Error(`An edit can hold ${MAX_LAYERS} layers. Remove one first.`);
      const next = addLayer(now.current, { assetId, name: file.name, full, kind, ratio: width / height }, time);
      put(() => next);
      select(next.layers!.at(-1)!.id);
    } catch (error) { toast((error as Error).message, { bad: true }); }
    finally { URL.revokeObjectURL(file.url); }
  }
  return <section className="stack layer-tools" aria-label="Layers">
    <div className="row between"><span className="label">Layers</span>{layers.length > 0 && <small className="dim">{layers.length}</small>}</div>
    {!layer && <p className="small dim">Put a logo, a picture or a second video on top of the film.</p>}
    <div className="tool-grid">
      <MediaButton accept="image" label="Add a picture layer" className="tool" onPick={([m]) => void add(m!)}><ImagePlus size={18}/>Picture on top</MediaButton>
      <MediaButton accept="video" label="Add a video layer" className="tool" onPick={([m]) => void add(m!)}><FileVideo size={18}/>Video on top</MediaButton>
    </div>
    {layer && <LayerProps key={layer.id} layer={layer} edit={edit} put={put}/>}
  </section>;
}

function LayerProps({ layer, edit, put }: { layer: Layer; edit: Edit; put: Put }) {
  const { place } = layer;
  const set = (patch: Partial<Layer>, group = true) => put(e => changeLayer(e, layer.id, patch), group);
  const move = (patch: Partial<Layer['place']>, group = true) => put(e => changeLayer(e, layer.id, {}, patch), group);
  // A circle is narrower than a wide picture. Keep the height, so that it does not grow out of the frame.
  const reshape = (shape: LayerShape) => {
    const ratio = (s: LayerShape) => s === 'circle' ? 1 : place.ratio;
    move({ shape, width: place.width * ratio(shape) / ratio(place.shape) }, false);
  };
  const at = edit.layers!.indexOf(layer);
  const still = layer.kind === 'image';
  const fade = soundFades(layer).enter;
  const longest = Math.max(.1, Math.floor(Math.min(3, layer.length / 2) * 10) / 10);
  return <div className="stack edit-props">
    <strong className="cut">{layer.name}</strong>
    <p className="small dim">Drag it on the preview, or select it there and use the arrow keys.</p>
    <Segments<LayerShape> label="Shape" value={place.shape} options={[['plain', 'Original'], ['round', 'Rounded'], ['circle', 'Circle']]} onChange={reshape}/>
    <Range label="Size" value={place.width} min={5} max={100} step={1} show={`${Math.round(place.width)}%`} onChange={width => move({ width })}/>
    <Range label="Left to right" value={place.x} min={0} max={100} step={1} show={`${Math.round(place.x)}%`} onChange={x => move({ x })}/>
    <Range label="Top to bottom" value={place.y} min={0} max={100} step={1} show={`${Math.round(place.y)}%`} onChange={y => move({ y })}/>
    <Range label="Opacity" value={place.opacity} min={10} max={100} step={5} show={`${place.opacity}%`} onChange={opacity => move({ opacity })}/>
    <Range label="Fade in and out" value={fade} min={0} max={longest} step={.1} show={fade ? fade.toFixed(1) + ' s' : 'Off'} onChange={v => set({ fadeIn: v || undefined, fadeOut: v || undefined })}/>
    <Seconds label="Start (s)" value={layer.start} onChange={start => set({ start }, false)}/>
    <Range label="Length" value={layer.length} min={MIN} max={still ? Math.max(20, layer.length, lengthOf(edit)) : Math.max(.3, layer.full - layer.from)} step={.1} show={`${layer.length.toFixed(1)} s`} onChange={length => set({ length })}/>
    {!still && <>
      <Range label="Starts inside the file at" value={layer.from} min={0} max={Math.max(.1, layer.full - MIN)} step={.1} show={`${layer.from.toFixed(1)} s`} onChange={from => set({ from })}/>
      <Range label="Volume" value={layer.volume} min={0} max={1} step={.05} show={`${Math.round(layer.volume * 100)}%`} onChange={volume => set({ volume })}/>
    </>}
    {edit.layers!.length > 1 && <div className="row">
      <Button size="small" disabled={at === edit.layers!.length - 1} onClick={() => put(e => raiseLayer(e, layer.id, 1))}><ArrowUp size={13}/>Forward</Button>
      <Button size="small" disabled={!at} onClick={() => put(e => raiseLayer(e, layer.id, -1))}><ArrowDown size={13}/>Backward</Button>
    </div>}
  </div>;
}

/** Rows on the timeline. They only take room once there is a layer. */
export function LayerTrack({ edit, put, chosen, select, zoom }: Props & { zoom: number }) {
  if (!edit.layers?.length) return null;
  function drag(e: Press, layer: Layer, edge?: 'left' | 'right') {
    e.stopPropagation();
    select(layer.id);
    const x = e.clientX;
    follow(m => {
      const by = (m.clientX - x) / zoom;
      // The left edge stops at the start of the film and, in a video, at the start of its file.
      const cut = Math.max(-layer.start, layer.kind === 'image' ? -Infinity : -layer.from, Math.min(layer.length - MIN, by));
      put(n => changeLayer(n, layer.id, edge === 'right' ? { length: layer.length + by } : edge ? { start: layer.start + cut, from: layer.from + cut, length: layer.length - cut } : { start: layer.start + by }), true);
    });
  }
  return <div role="group" aria-label="Layer tracks">{layerRows(edit.layers).map((row, i) => <div className="track track-layer" key={i}>
    {row.map(l => <button type="button" key={l.id} className="clip clip-layer" data-on={chosen === l.id || undefined} onClick={() => select(l.id)}
      style={{ left: l.start * zoom, width: Math.max(8, l.length * zoom - 2), ...fadeStyle(l, zoom) }} onPointerDown={e => drag(e, l)}>
      <span>{l.name}</span><i className="edge" onPointerDown={e => drag(e, l, 'left')}/><i className="edge edge-r" onPointerDown={e => drag(e, l, 'right')}/>
    </button>)}
  </div>)}</div>;
}

/** Outlines over the preview for the layers on screen. The canvas below draws the layers themselves. */
export function LayerStage({ edit, put, chosen, select, time, width, height }: Props & { time: number; width: number; height: number }) {
  const stage = useRef<SVGSVGElement>(null);
  const shown = (edit.layers ?? []).filter(l => time >= l.start && time < l.start + l.length);
  if (!shown.length) return null;
  function press(e: Press, layer: Layer, resize = false) {
    if (e.button) return;
    e.stopPropagation();
    select(layer.id);
    const scale = stage.current!.getScreenCTM()!; const frame = { width: width * scale.a, height: height * scale.d }; const { clientX: x, clientY: y } = e; const { place } = layer;
    follow(m => {
      const dx = (m.clientX - x) / frame.width * 100, dy = (m.clientY - y) / frame.height * 100;
      // The opposite corner stays where it is while the size changes.
      const size = Math.min(100, Math.max(5, place.width + dx)); const by = (size - place.width) / 2;
      const tall = frame.width / frame.height / (place.shape === 'circle' ? 1 : place.ratio);
      put(n => changeLayer(n, layer.id, {}, resize ? { width: size, x: place.x + by, y: place.y + by * tall } : { x: place.x + dx, y: place.y + dy }), true);
    });
  }
  function key(e: KeyboardEvent, layer: Layer) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const step = e.shiftKey ? 5 : 1; const { x, y, width: size } = layer.place;
    const patch = { ArrowLeft: { x: x - step }, ArrowRight: { x: x + step }, ArrowUp: { y: y - step }, ArrowDown: { y: y + step },
      '+': { width: size + step }, '=': { width: size + step }, '-': { width: size - step } }[e.key];
    if (!patch) return;
    e.preventDefault(); // Otherwise the arrow keys also move the playhead.
    select(layer.id);
    put(n => changeLayer(n, layer.id, {}, patch), true);
  }
  return <svg ref={stage} className="layer-stage" viewBox={`0 0 ${width} ${height}`} style={{ maxWidth: width, maxHeight: height }} role="group" aria-label="Layers on screen">
    {shown.map(l => {
      const b = layerBox(l, width, height); const on = l.id === chosen; const grip = Math.max(width, height) / 90;
      return <g key={l.id} data-on={on || undefined}>
        <rect x={b.left} y={b.top} width={b.width} height={b.height} rx={l.place.shape === 'plain' ? 0 : Math.min(b.width, b.height) * (l.place.shape === 'circle' ? .5 : .08)}
          tabIndex={0} role="button" aria-pressed={on} aria-label={`Move ${l.name}`} onPointerDown={e => press(e, l)} onFocus={() => { if (!on) select(l.id); }} onKeyDown={e => key(e, l)}/>
        {on && <><circle className="layer-grip" cx={b.left + b.width} cy={b.top + b.height} r={grip}/>
          <circle className="layer-reach" cx={b.left + b.width} cy={b.top + b.height} r={grip * 2.6} onPointerDown={e => press(e, l, true)}/></>}
      </g>;
    })}
  </svg>;
}
