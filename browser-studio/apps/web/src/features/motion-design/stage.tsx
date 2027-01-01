import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { layerAt, layerBox, nudge, placed, resized, snap, turned, type Measure } from './arrange.ts';
import type { Layer, Pose } from './paint.ts';
import type { Scene } from './project.ts';

interface Drag { id: string; kind: 'move' | 'size' | 'turn'; x: number; y: number; at: Pose; box: ReturnType<typeof placed>; started: boolean }

/** Handles over the paused preview. Every visible layer is a button, so the
 * browser finds the layer under a turned outline and Tab reaches each one. */
export function Stage({ scene, frame, count, time, values, width, height, logo, selection, pick, change }: {
  scene: Scene; frame: number; count: number; time: number; values?: Record<string, number>[];
  width: number; height: number; logo?: ImageBitmap; selection?: string;
  pick: (id: string, pressed: boolean) => void;
  /** `first` starts a new undo step. */
  change: (layers: Layer[], first: boolean) => void;
}) {
  const stage = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag>(undefined);
  const typed = useRef<{ id: string; time: number; layers?: Layer[] }>({ id: '', time: 0 });
  const [guides, guide] = useState<{ x?: number; y?: number }>({});
  const [said, say] = useState('');
  const measure = useMemo<Measure>(() => {
    const g = document.createElement('canvas').getContext('2d');
    return (text, size, weight) => {
      if (!g) return text.length * size * .55;
      g.font = weight + ' ' + size + 'px "Inter Variable", sans-serif';
      return g.measureText(text).width;
    };
  }, []);
  useEffect(() => { drag.current = undefined; guide({}); }, [scene.id, frame]);

  const shown = scene.layers!.flatMap((layer, i) => {
    if (layer.hidden || (layer.kind === 'graphic' && scene.mode === 'type') || time * 100 < layer.start || time * 100 > layer.end) return [];
    const state = layerAt(layer, frame, count, values?.[i]);
    return state.waiting ? [] : [{ layer, state, box: placed(layerBox(scene, layer, width, height, measure, logo), state.current, width, height) }];
  });
  type Item = (typeof shown)[number];
  const apply = ({ layer, state }: Item, patch: Partial<Pose>, first: boolean) => {
    const layers = scene.layers!.map(l => l === layer ? { ...l, ...state.move(patch) } : l);
    change(layers, first);
    return layers;
  };

  function press(e: PointerEvent<HTMLElement>, item: Item, kind: Drag['kind']) {
    if (e.button || !e.isPrimary) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    typed.current.id = '';
    say('');
    drag.current = { id: item.layer.id, kind, x: e.clientX, y: e.clientY, at: item.state.current, box: item.box, started: false };
    pick(item.layer.id, true);
  }
  function move(e: PointerEvent<HTMLElement>, item: Item) {
    const from = drag.current, area = stage.current?.getBoundingClientRect();
    if (!from || from.id !== item.layer.id || !area?.width) return;
    e.stopPropagation();
    const dx = e.clientX - from.x, dy = e.clientY - from.y;
    // A click that slips a little should only select.
    if (!from.started && Math.hypot(dx, dy) < 3) return;
    let patch: Partial<Pose>;
    if (from.kind === 'move') {
      const straight = from.at.rotation % 180 === 0, free = e.altKey ? 0 : undefined;
      const x = snap('x', from.at.x + 100 * dx / area.width, from.at.x, from.box.x, from.box.w, straight, free);
      const y = snap('y', from.at.y + 100 * dy / area.height, from.at.y, from.box.y, from.box.h, straight, free);
      guide({ x: x.guide, y: y.guide });
      patch = { x: x.value, y: y.value };
    } else {
      // Layers grow and turn around the frame's centre, moved with the layer.
      const cx = area.left + area.width * (.5 + from.at.x / 100), cy = area.top + area.height * (.5 + from.at.y / 100);
      const a = [from.x - cx, from.y - cy] as const, b = [e.clientX - cx, e.clientY - cy] as const;
      patch = from.kind === 'size' ? { size: resized(from.at.size, Math.hypot(...a), Math.hypot(...b)) } :
        { rotation: turned(from.at.rotation, (Math.atan2(b[1], b[0]) - Math.atan2(a[1], a[0])) * 180 / Math.PI, e.altKey) };
    }
    apply(item, patch, !from.started);
    from.started = true;
  }
  const drop = () => { drag.current = undefined; guide({}); };
  function key(e: KeyboardEvent, item: Item) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const patch = nudge(item.state.current, e.key, e.shiftKey);
    if (!patch) return;
    e.preventDefault();
    // A key that changes nothing must not add an undo step or a keyframe, or drop what can be redone.
    if ((Object.keys(patch) as (keyof Pose)[]).every(field => item.state.current[field] === patch[field])) return;
    const now = Date.now(), last = typed.current;
    // Join the last key press only while its result still stands. After Undo this starts a new step.
    const layers = apply(item, patch, last.id !== item.layer.id || last.layers !== scene.layers || now - last.time > 700);
    typed.current = { id: item.layer.id, time: now, layers };
    const at = { ...item.state.current, ...patch };
    say(`X ${at.x} · Y ${at.y} · ${Math.round(at.size)}% · ${Math.round(at.rotation)}°`);
  }

  return <div ref={stage} className="md-stage" role="group" aria-label="Layers on the preview" style={{ aspectRatio: width + ' / ' + height }}>
    {shown.map(item => {
      const { layer, box, state } = item, chosen = layer.id === selection;
      const on = (kind: Drag['kind']) => ({
        onPointerDown: (e: PointerEvent<HTMLElement>) => press(e, item, kind), onPointerMove: (e: PointerEvent<HTMLElement>) => move(e, item),
        onPointerUp: drop, onPointerCancel: drop,
      });
      return <button key={layer.id} type="button" className="md-box" data-layer={layer.kind} aria-label={layer.name} aria-pressed={chosen} aria-describedby="md-stage-help"
        style={{ left: box.x + '%', top: box.y + '%', width: box.w + '%', height: box.h + '%', rotate: state.current.rotation + 'deg' }}
        onFocus={() => { if (!chosen && !drag.current) pick(layer.id, false); }} onKeyDown={e => key(e, item)} {...on('move')}>
        {chosen && <><i className="md-turn" {...on('turn')}/><i className="md-size" {...on('size')}/></>}
      </button>;
    })}
    {guides.x !== undefined && <i className="md-guide" style={{ left: guides.x + '%', width: 1, insetBlock: 0 }}/>}
    {guides.y !== undefined && <i className="md-guide" style={{ top: guides.y + '%', height: 1, left: 0, right: 0 }}/>}
    <span role="status">{said}</span>
  </div>;
}
