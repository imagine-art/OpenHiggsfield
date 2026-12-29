import { Button, Field, IconButton, Range, Segments, Spinner, toast } from '@openhiggsfield/ui';
import { ArrowDown, ArrowUp, Copy, Maximize, Minus, Pause, Play, Plus, Scan, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { inspect, type Input } from './mesh.ts';
import { cameraPath, prepareActor, type Actor, type Layout, type Pose, type Tool } from './shot.ts';
import type { Model, View } from './project.ts';

export type SceneEditor = ReturnType<typeof import('./scene-adapter.ts').openEditor>;

interface Props {
  model: Model;
  layout: Layout;
  view: View;
  size: number;
  editor: RefObject<SceneEditor | undefined>;
  clock: RefObject<number | undefined>;
  update(change: Partial<View>): void;
  edit(change: Partial<Model>, group?: string): void;
}

function selected({ layout, view }: Props) {
  return layout.actors.find(item => item.id === view.selected) ?? layout.actors[0]!;
}

function transform({ edit, layout }: Props, actor: Actor, group?: string) {
  edit({ scene: { ...layout, actors: layout.actors.map(item => item.id === actor.id ? actor : item) } }, group);
}

export function SceneStage(props: Props & { input: Input }) {
  const { input, model, editor, clock, view, layout, update } = props;
  const canvas = useRef<HTMLCanvasElement>(null);
  const live = useRef(props);
  live.current = props;
  const [controller, setController] = useState<SceneEditor>();
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  const [mark, setMark] = useState(view.sceneTime ?? 0);
  const path = useMemo(() => cameraPath(layout, model.seconds), [layout, model.seconds]);
  const motion = layout.keys.length > 1 || model.motion !== 'still';
  const playing = motion && !!view.scenePlaying;
  const pause = () => update({ scenePlaying: false, sceneTime: clock.current });

  useEffect(() => {
    let active = true;
    void import('./scene-adapter.ts').then(({ openEditor }) => {
      if (!active) return;
      editor.current = openEditor(canvas.current!, {
        select: selected => live.current.update({ selected }),
        transform: actor => transform(live.current, actor),
        interrupted: () => live.current.update({ scenePlaying: false, sceneTime: clock.current }),
        pose: camera => {
          const { edit, layout, update } = live.current;
          edit({ scene: { ...layout, camera } });
          update({ scenePlaying: false, sceneTime: undefined });
        },
      });
      setController(editor.current);
    }).catch(() => {
      if (active) setError('The scene could not open. Enable hardware acceleration and reload 3D Studio.');
    });
    return () => {
      active = false;
      editor.current?.close();
      editor.current = undefined;
    };
  }, [editor, clock]);

  // A move or a camera edit never reloads the artwork. File replacements change the input or actor ID.
  const contents = layout.actors.map(actor => actor.id).join('/');
  useEffect(() => {
    if (!controller) return;
    let active = true;
    setReady(false);
    setError('');
    void controller.load(model, input, layout).then(() => {
      if (active) setReady(true);
    }).catch(() => {
      if (active) setError('Could not display an object. Undo the last edit or remove it and try a smaller GLB.');
    });
    return () => { active = false; };
  }, [controller, contents, input, model.motion, model.bones, model.degrees, model.tint,
    model.shine, model.width, model.height, model.depth, model.neck]);

  useEffect(() => {
    if (ready) controller?.sync(layout, view);
  }, [controller, layout, view.selected, view.snap, view.tool, ready]);

  useEffect(() => {
    clock.current = view.sceneTime;
    setMark(view.sceneTime ?? 0);
  }, [view.sceneTime, clock]);

  useEffect(() => {
    if (!controller || !ready) return;
    const draw = () => {
      const time = clock.current;
      controller.show(time === undefined ? layout.camera : path.at(time), (time ?? 0) / model.seconds, playing);
    };
    draw();
    if (!playing) return;
    let frame = 0, previous = performance.now(), reported = previous;
    const tick = (now: number) => {
      clock.current = Math.min(model.seconds, (clock.current ?? 0) + (now - previous) / 1000);
      previous = now;
      draw();
      if (now - reported > 60 || clock.current === model.seconds) {
        reported = now;
        setMark(clock.current);
      }
      if (clock.current === model.seconds) live.current.update({ sceneTime: clock.current, scenePlaying: false });
      else frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [controller, ready, clock, playing, view.sceneTime, layout, path, model.seconds]);

  return <>
    <div className="mesh-stage mesh-scene">
      <canvas ref={canvas} aria-label="Scene workspace" tabIndex={0} />
      {error ? <p className="mesh-view-error" role="alert">{error}</p> :
        !ready ? <div className="mesh-view-error"><Spinner /> Opening scene</div> :
          !playing && <>
            <div className="mesh-hud"><strong>{selected(props).name}</strong><small>{layout.actors.length} {layout.actors.length === 1 ? 'object' : 'objects'}</small></div>
            <small className="mesh-hint">Drag to orbit · Shift-drag to pan · Scroll to zoom</small>
          </>}
    </div>
    <div className="mesh-controls">
      <IconButton disabled={!ready} label="Fit scene" onClick={() => controller?.focus(undefined, true)}><Maximize size={16} /></IconButton>
      <IconButton disabled={!ready} label="Fit selected object" onClick={() => controller?.focus()}><Scan size={16} /></IconButton>
      <IconButton disabled={!ready} label="Zoom out" onClick={() => controller?.focus(1.25)}><Minus size={16} /></IconButton>
      <IconButton disabled={!ready} label="Zoom in" onClick={() => controller?.focus(0.8)}><Plus size={16} /></IconButton>
      {motion && <div className="mesh-play">
        <IconButton disabled={!ready} label={playing ? 'Pause scene' : 'Play scene'} onClick={() => {
          if (playing) pause();
          else update({ scenePlaying: true, sceneTime: mark >= model.seconds ? 0 : mark });
        }}>{playing ? <Pause size={16} /> : <Play size={16} />}</IconButton>
        <input aria-label="Scene position" type="range" disabled={!ready} min={0} max={model.seconds} step={0.01} value={mark}
          onChange={event => update({ scenePlaying: false, sceneTime: Number(event.target.value) })} />
        <span>{mark.toFixed(1)} / {model.seconds.toFixed(1)} s</span>
      </div>}
    </div>
  </>;
}

const coordinates = { translate: 'position', rotate: 'rotation', scale: 'scale' } as const;
const axes = ['X', 'Y', 'Z'];
function Coordinates({ actor, tool, change }: {
  actor: Actor; tool: Exclude<Tool, 'camera'>; change: (actor: Actor) => void;
}) {
  const property = coordinates[tool];
  const values = actor[property];
  return <div className="mesh-axis">
    {axes.map((axis, index) => {
      const value = Number(values[index]!.toFixed(4));
      return <label key={property + axis + value}>{axis}
        <input className="input" aria-label={axis + ' ' + property} type="number" defaultValue={value} step={tool === 'rotate' ? 5 : 0.1}
          onKeyDown={e => {
            if (e.key === 'Enter') e.currentTarget.blur();
            if (e.key === 'Escape') { e.currentTarget.value = String(value); e.currentTarget.blur(); }
          }}
          onBlur={e => {
            const next = e.currentTarget.valueAsNumber;
            if (!Number.isFinite(next) || Math.abs(next) > 100000 || (tool === 'scale' && Math.abs(next) < 0.0001)) {
              e.currentTarget.value = String(value);
              toast('Enter a smaller number. Size must be different from zero.', { bad: true });
            } else if (next !== value) change({ ...actor, [property]: values.with(index, next) });
          }} />
      </label>;
    })}
  </div>;
}

export function ScenePanel(props: Props & { busy: boolean }) {
  const { model, layout, view, editor, size, edit, update, busy } = props;
  const actor = selected(props);
  const { actors, keys } = layout;
  const tool = view.tool ?? 'translate';
  const file = useRef<HTMLInputElement>(null);
  const [adding, setAdding] = useState(false);
  const current = useRef<Props | undefined>(props);
  useEffect(() => {
    current.current = props;
    return () => { current.current = undefined; };
  }, [props]);
  const change = (item: Actor) => transform(props, item);

  function add(item: Actor) {
    edit({ scene: { ...layout, actors: [...actors, item] } });
    update({ selected: item.id, tool: 'translate', scenePlaying: false });
  }
  async function importObject(blob: File) {
    if (blob.size > 80_000_000) { toast('Choose a file smaller than 80 MB.', { bad: true }); return; }
    setAdding(true);
    const file = { blob, name: blob.name };
    try {
      const loaded = await prepareActor(model, {}, file);
      let scale: number;
      try { scale = size / inspect(loaded.root).size.length(); }
      finally { loaded.release(); }
      if (!current.current || current.current.model.source !== model.source) return;
      const latest = current.current.layout;
      const item = { id: crypto.randomUUID(), name: blob.name, file, rotation: [0, 0, 0],
        position: [size * 0.4, 0, 0], scale: [scale, scale, scale] };
      edit({ scene: { ...latest, actors: [...latest.actors, item] } });
      update({ selected: item.id, tool: 'translate', scenePlaying: false });
    } catch {
      toast('Choose a static GLB with the textures inside the file.', { bad: true });
    } finally { setAdding(false); }
  }

  const seek = (index: number, length = keys.length) => update({
    sceneTime: length ? model.seconds * index / Math.max(1, length - 1) : undefined, scenePlaying: false,
  });
  function setKeys(next: Pose[], index: number) {
    edit({ scene: { ...layout, keys: next, camera: next[index] ?? editor.current?.read() ?? layout.camera } });
    seek(index, next.length);
  }
  function capture(index = keys.length) {
    const pose = editor.current?.read();
    if (!pose) { toast('Wait for the scene to open and try again.', { bad: true }); return; }
    setKeys(index === keys.length ? [...keys, pose] : keys.with(index, pose), index);
  }
  function reorder(from: number, to: number) {
    const next = [...keys];
    next.splice(to, 0, ...next.splice(from, 1));
    setKeys(next, to);
  }
  return <fieldset className="stack mesh-fields" disabled={busy || adding}>
    <h2>Scene objects</h2>
    <p className="dim small">Place objects and plan a camera move. Finish and Animate update the studio object and its copies.</p>
    <div className="row between">
      <Button tone="line" onClick={() => file.current?.click()} busy={adding}><Plus size={14} />Add GLB</Button>
      <input ref={file} hidden type="file" accept=".glb,model/gltf-binary" aria-label="Add object to scene" onChange={event => {
        const blob = event.target.files?.[0];
        event.target.value = '';
        if (blob) void importObject(blob);
      }} />
      <Button size="small" onClick={() => add({ ...actor, id: crypto.randomUUID(), name: actor.name + ' copy',
        position: actor.position.with(0, actor.position[0]! + size * 0.4) })}><Copy size={14} />Duplicate</Button>
      <IconButton label="Remove object" disabled={actor.id === 'main'} onClick={() => {
        edit({ scene: { ...layout, actors: actors.filter(item => item !== actor) } });
        update({ selected: 'main' });
      }}><Trash2 size={15} /></IconButton>
    </div>
    <Field label="Selected object">
      <select className="input" value={actor.id} onChange={e => update({ selected: e.target.value })}>
        {actors.map((item, index) => <option key={item.id} value={item.id}>{index + 1}. {item.name}</option>)}
      </select>
    </Field>
    <Segments<Tool> label="Scene tool" value={tool} onChange={tool => update({ tool, scenePlaying: false })}
      options={[['translate', 'Move'], ['rotate', 'Turn'], ['scale', 'Size'], ['camera', 'Camera']]} />
    {tool === 'camera' ? <p className="dim small">Click the scene, then use the arrow keys to move and Q or E to go down or up. Right-drag to look around.</p> : <>
      <Coordinates actor={actor} tool={tool} change={change} />
      <div className="row between small">
        <label className="row"><input type="checkbox" checked={!!view.snap} onChange={e => update({ snap: e.target.checked })} />Snap to steps</label>
        <Button size="small" tone="plain" onClick={() => change({ ...actor, position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] })}>Reset transform</Button>
      </div>
    </>}
    <h2>Camera move</h2>
    <p className="dim small">Save a view, move the camera, then save another. The camera travels between views at equal intervals. Export scene includes the objects, lights and camera.</p>
    <Button tone="line" onClick={() => capture()}>Add camera view</Button>
    {keys.map((_, index) => <div className="mesh-key" key={index}>
      <Button size="small" onClick={() => seek(index)}>View {index + 1}</Button>
      <Button size="small" tone="plain" onClick={() => capture(index)}>Replace</Button>
      <IconButton label={'Move view ' + (index + 1) + ' earlier'} disabled={!index} onClick={() => reorder(index, index - 1)}><ArrowUp size={14} /></IconButton>
      <IconButton label={'Move view ' + (index + 1) + ' later'} disabled={index === keys.length - 1} onClick={() => reorder(index, index + 1)}><ArrowDown size={14} /></IconButton>
      <IconButton label={'Remove view ' + (index + 1)} onClick={() => setKeys(keys.filter((_, i) => i !== index), Math.max(0, index - 1))}><Trash2 size={14} /></IconButton>
    </div>)}
    {(keys.length > 1 || model.motion !== 'still') && <Range label="Shot length" min={1} max={15} step={0.5} value={model.seconds}
      show={model.seconds + ' s'} onChange={seconds => edit({ seconds }, 'scene-seconds')} />}
  </fieldset>;
}
