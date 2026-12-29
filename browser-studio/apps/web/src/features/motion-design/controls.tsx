import { Button, Field, Range } from '@openhiggsfield/ui';
import { curves, makeLayer, pose, type Curve, type Layer, type Pose } from './paint.ts';
import { frameKeys } from './project.ts';

export function Timing({ curve = curves.Quick!, change }: { curve?: Curve; change: (next: Curve) => void }) {
  const [x1,y1,x2,y2] = curve;
  return <div className="stack">
    <div className="row wrap">{Object.entries(curves).map(([key, value]) => <Button key={key} size="small"
      aria-pressed={value.every((v,i) => v === curve[i])} onClick={() => change(value)}>{key}</Button>)}</div>
    <svg className="md-curve" viewBox="-6 -6 112 112" role="img" aria-label="Entrance curve">
      <path d="M0 100L100 0" stroke="#666" strokeDasharray="2,2" />
      <path d={`M0 100 L${100*x1} ${100-100*y1} M100 0 L${100*x2} ${100-100*y2}`} stroke="#bbb" />
      <path d={`M0 100 C${100*x1} ${100-100*y1} ${100*x2} ${100-100*y2} 100 0`} strokeWidth="2" stroke="var(--lime)" fill="none" />
      <circle cx={100*x1} cy={100-100*y1} r="3" fill="white" /><circle cx={100*x2} cy={100-100*y2} r="3" fill="white" />
    </svg>
    <p className="small dim">Time runs from left to right. The curve shapes entrances and the motion between keyframes in this scene.</p>
    {['Start X','Start Y','End X','End Y'].map((name,i) =>
      <Range key={name} label={name} value={curve[i]!} min={0} max={1} step={.01} onChange={n => {
        const next: Curve = [...curve]; next[i] = n; change(next);
      }} />)}
  </div>;
}
export function Layers({ layers, chart, change, selection, pick, frame, count, jump, values }: {
  layers: Layer[]; chart: boolean; change: (next: Layer[]) => void;
  selection?: string; pick: (id: string) => void; frame:number; count:number; jump:(n:number)=>void;
  values?:Record<string,number>[];
}) {
  const visible = layers.filter(l => chart || l.kind !== 'graphic');
  const here = visible.find(l => l.id === selection) ?? visible.find(l => l.kind === 'title')!;
  const i = visible.indexOf(here);
  const edit = (patch: Partial<Layer>) => change(layers.map(l => l === here ? { ...l, ...patch } : l));
  const keys = frameKeys(here.keys ?? [], count);
  const time = frame / (count - 1);
  const frameOf = (t:number) => Math.round(t * (count - 1));
  const key = keys.find(k => frameOf(k.time) === frame);
  const current: Pose = key
    ? {x:key.x, y:key.y, size:key.size, opacity:key.opacity, rotation:key.rotation}
    : pose(here, values?.[layers.indexOf(here)]);
  const before = keys.findLast(k => frameOf(k.time) < frame);
  const after = keys.find(k => frameOf(k.time) > frame);
  const firstFrame = before ? frameOf(before.time) + 1 : 0;
  const lastFrame = after ? frameOf(after.time) - 1 : count - 1;
  function record(patch:Partial<Pose>, target = time) {
    const next = {...current, ...patch, time:target};
    edit({keys:[...keys.filter(k=>k !== key), next].sort((a,b)=>a.time-b.time)});
  }
  const move = (patch:Partial<Pose>) => keys.length ? record(patch) : edit(patch);
  const remove = () => edit(keys.length === 1 ? {...current, keys:undefined} : {keys:keys.filter(k=>k !== key)});
  const waiting = keys.length > 0 && !key && !values;
  const reorder = (by: number) => {
    const other = visible[i + by];
    change(layers.map(l => l === here ? other! : l === other ? here : l));
  };
  return <div className="stack">
    <div className="md-layers">{visible.toReversed().map(l =>
      <button type="button" key={l.id} aria-pressed={here === l} onClick={() => pick(l.id)}>
        {l.name}{l.hidden && ' · hidden'}</button>)}</div>
    <div className="row wrap">
      <Button size="small" disabled={i >= visible.length-1} onClick={() => reorder(1)}>Raise</Button>
      <Button size="small" disabled={!i} onClick={() => reorder(-1)}>Lower</Button>
      <Button size="small" onClick={() => edit({ hidden: !here.hidden })}>{here.hidden ? 'Show' : 'Hide'}</Button>
      <Button size="small" onClick={() => {
        const layer = { ...makeLayer('text', 'Text ' + (1+layers.filter(l=>l.kind === 'text').length)), text: 'New text', y: 28 };
        change([...layers,layer]); pick(layer.id);
      }}>Add text layer</Button>
    </div>
    {here.kind === 'text' && <><Field label="Layer text"><input className="input" value={here.text} maxLength={120} onChange={e => edit({ text: e.target.value })} /></Field>
      <Button size="small" onClick={() => change(layers.filter(l => l !== here))}>Remove text layer</Button></>}
    <div className="row wrap between">
      <strong>Frame {frame+1}</strong>
      <Button size="small" disabled={waiting} onClick={key ? remove : () => record({})}>
        {key ? 'Remove keyframe' : 'Add keyframe'}
      </Button>
    </div>
    {!!keys.length && <div className="row wrap md-keys" role="group" aria-label="Layer keyframes">
      {keys.map(k => <button type="button" key={k.time} aria-label={'Go to keyframe '+(frameOf(k.time)+1)} aria-pressed={key===k} onClick={()=>jump(frameOf(k.time))}>
        ◆ {frameOf(k.time)+1}
      </button>)}
    </div>}
    {key && firstFrame < lastFrame && <Range label="Keyframe position" value={frame+1} min={firstFrame+1} max={lastFrame+1}
      onChange={n => { record({},(n-1)/(count-1)); jump(n-1); }} />}
    <small className="dim">{keys.length
      ? 'Move the playhead, then adjust a slider to set a new keyframe. The curve controls motion between frames.'
      : 'Add a keyframe to start animating these settings.'}</small>
    <fieldset className="stack md-transform" disabled={waiting}>
      <Range label="Position X" value={Math.round(current.x)} min={-75} max={75} onChange={x => move({x})} />
      <Range label="Position Y" value={Math.round(current.y)} min={-75} max={75} onChange={y => move({y})} />
      <Range label="Size" value={Math.round(current.size)} min={10} max={200} show={Math.round(current.size)+'%'} onChange={size => move({ size })} />
      <Range label="Rotation" value={Math.round(current.rotation)} min={-360} max={360} show={Math.round(current.rotation)+'°'} onChange={rotation => move({ rotation })} />
      <Range label="Opacity" value={Math.round(current.opacity)} min={0} max={100} show={Math.round(current.opacity)+'%'} onChange={opacity => move({ opacity })} />
    </fieldset>
    <Range label="Layer start" value={here.start} min={0} max={here.end-1} show={here.start + '%'} onChange={start => edit({ start })} />
    <Range label="Layer end" value={here.end} min={here.start+1} max={100} show={here.end + '%'} onChange={end => edit({ end })} />
  </div>;
}
