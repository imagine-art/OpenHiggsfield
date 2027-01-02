import { sampleClip } from '../../kit/reel.ts';
import { momentKinds, newMoment, trimMoment, type Edit, type Moment, type MomentKind } from '@openhiggsfield/studio-core';
import { Button, IconButton, Range, toast } from '@openhiggsfield/ui';
import { Aperture, Camera, ChevronDown, ChevronUp, Film, Palette, ScanLine, Sun, Trash2 } from 'lucide-react';
import { useState, type PointerEvent } from 'react';
import { Seconds } from './controls.tsx';
import { SectionEditor } from './section.tsx';

type Put = (f: (e: Edit) => Edit, group?: boolean) => void;
type Panel = { edit: Edit; put: Put; selected?: string; select: (m: Moment | undefined) => void };
const tools = {
  render: { name: 'Rendered section', icon: Film, control: 'Opacity', about: 'Trim this saved layer or blend it with the picture below.' },
  light: { name: 'Relight', icon: Sun, control: 'Exposure', about: 'Lift the light or darken this section.' },
  colour: { name: 'Colour', icon: Palette, control: 'Saturation', about: 'Choose −100 for black and white.' },
  focus: { name: 'Selective focus', icon: Aperture, control: 'Blur', about: 'Keep a horizontal band in focus.' },
  camera: { name: 'Move camera', icon: Camera, control: 'Zoom motion', about: 'Push in with positive values, pull back with negative values.' },
  angle: { name: 'Change angle', icon: ScanLine, control: 'Perspective', about: 'Skew the scene toward the left or right.' }
};
const seconds = (e: Edit) => {
  const last = e.clips.at(-1);
  return last ? last.start + last.length : 0;
};
const update = (put: Put, effect: Moment, group = false) =>
  put(e => ({ ...e, moments: e.moments?.map(m => m.id === effect.id ? effect : m) }), group);

export function MomentTools({ edit, time, put, selected, select }: Panel & { time: number }) {
  const list = edit.moments ?? [];
  const duration = seconds(edit);
  const index = list.findIndex(m => m.id === selected);
  const current = list[index];
  function add(kind: MomentKind) {
    if (!duration) { toast('Add a clip or picture first.'); return; }
    if (list.length >= 64) { toast('This edit has 64 effects. Remove one before adding another.'); return; }
    const m = newMoment(kind, time, duration);
    if (current) { m.start = current.start; m.length = current.length; }
    put(e => ({ ...e, moments: [...list, m] }));
    select(m);
  }
  const reorder = (by: number) => {
    const next = [...list];
    next.splice(index + by, 0, next.splice(index, 1)[0]!);
    put(e => ({ ...e, moments: next }));
  };
  const change = (patch: Partial<Moment>) => current && update(put, { ...current, ...patch }, true);
  const trim = (side: 'start' | 'end', at: number) => {
    if (!current) return;
    const m = trimMoment(current, side, at, duration);
    update(put, m);
    select(m);
  };
  return <div className="moment-panel">
    <p className="small dim">Change one part of a clip and keep the rest of your film and sound intact.</p>
    {duration > 0 && <SectionEditor key={edit.id} edit={edit} time={time} duration={duration} selected={current} select={select} put={put} />}
    <div className="row between"><strong>{current ? 'Stack another effect' : 'Edit a moment'}</strong>
      {current && <Button size="small" onClick={() => select(undefined)}>New range</Button>}</div>
    <div className="moment-grid">{momentKinds.map(kind => {
      const Icon = tools[kind].icon;
      return <button key={kind} type="button" onClick={() => add(kind)} disabled={!duration}><Icon size={17} />{tools[kind].name}</button>;
    })}</div>
    {current && duration > 0 ? <div className="moment-fields" key={current.id}>
      <div className="row"><strong className="grow">{current.render?.label ?? tools[current.kind].name}</strong>
        <IconButton label="Apply earlier" disabled={index === 0} onClick={() => reorder(-1)}><ChevronUp size={15} /></IconButton>
        <IconButton label="Apply later" disabled={index === list.length - 1} onClick={() => reorder(1)}><ChevronDown size={15} /></IconButton>
        <IconButton label="Remove effect" onClick={() => {
          put(e => ({ ...e, moments: list.filter(m => m.id !== current.id) }));
          select(undefined);
        }}><Trash2 size={15} /></IconButton>
      </div>
      <div className="moment-times">
        <Seconds label="In (s)" value={current.start} onChange={value => trim('start', value)} />
        <Seconds label="Out (s)" value={current.start + current.length} onChange={value => trim('end', value)} />
      </div>
      <Range label={tools[current.kind].control} min={current.kind === 'focus' || current.kind === 'render' ? 0 : -100} max={100} value={current.strength} onChange={strength => change({ strength })} />
      <small>{tools[current.kind].about}</small>
      {current.kind === 'camera' && <Range label="Center X" min={0} max={100} value={current.x} onChange={x => change({ x })} />}
      {(current.kind === 'camera' || current.kind === 'focus') && <Range label="Center Y" min={0} max={100} value={current.y} onChange={y => change({ y })} />}
      <Range label="Fade edges" min={0} max={50} value={current.fade} show={current.fade + '%'} onChange={fade => change({ fade })} />
    </div> : <p className="small dim">Set the playhead, choose a tool and drag the range edges. Each effect stays at its timeline position across cuts.</p>}
    {list.length > 0 && <div className="moment-list">{list.map((m, i) =>
      <button key={m.id} type="button" aria-pressed={m.id === selected} onClick={() => select(m)}>
        <span>{i + 1}. {m.render?.label ?? tools[m.kind].name}</span><small>{m.start.toFixed(2)}–{(m.start + m.length).toFixed(2)} s</small>
      </button>)}</div>}
  </div>;
}

export function MomentTrack({ edit, put, selected, select, zoom }: Panel & { zoom: number }) {
  function drag(e: PointerEvent, m: Moment, side: 'start' | 'end' | 'move') {
    e.stopPropagation();
    const x = e.clientX, from = side === 'end' ? m.start + m.length : m.start;
    const duration = seconds(edit);
    if (!duration) return;
    const move = (event: globalThis.PointerEvent) => {
      const next = trimMoment(m, side, from + (event.clientX - x) / zoom, duration);
      update(put, next, true);
      select(next);
    };
    const end = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
  }
  return <div role="group" aria-label="Effect track">
    {edit.moments?.map(m => <div key={m.id} className="track moment-track">
      <button className="clip clip-moment" type="button" data-on={selected === m.id || undefined}
        style={{ left: m.start * zoom, width: Math.max(16, m.length * zoom) }}
        onPointerDown={e => drag(e, m, 'move')} onClick={() => select(m)}>
        <span>{m.render?.label ?? tools[m.kind].name}</span>
        <i className="edge" onPointerDown={e => drag(e, m, 'start')} />
        <i className="edge edge-r" onPointerDown={e => drag(e, m, 'end')} />
      </button>
    </div>)}
  </div>;
}

export function Sample({ add }: { add: (source: { blob: Blob; name: string; kind: 'video' }) => Promise<void> }) {
  const [loading, wait] = useState(false);
  async function open() {
    wait(true);
    try {
      const res = await fetch(sampleClip('after-hours'));
      if (!res.ok) throw new Error('Sample unavailable. Choose your own video.');
      await add({ blob: await res.blob(), name: 'Action run', kind: 'video' });
    } catch (e) { toast((e as Error).message, { bad: true }); }
    finally { wait(false); }
  }
  return <div className="moment-demo">
    <img src="./reel/after-hours.avif" alt="Camera drifting around a car" />
    <div><span>Demo · 2 edits</span><Button tone="lime" busy={loading} onClick={() => void open()}><Film size={14} />Use sample</Button></div>
  </div>;
}
