import {
  asset, clipAt, edits, keep, renderedMoment, sources,
  type Edit, type Moment, type MomentBox,
} from '@openhiggsfield/studio-core';
import { Button, Field, Range, toast } from '@openhiggsfield/ui';
import { useEffect, useRef, useState } from 'react';
import { lengthOfMedia } from '../../kit/duration.ts';
import { drawFrame, Pictures } from '../../kit/edit-renderer/film.ts';
import { useAsset, useKept, useLive } from '../../kit/live.ts';
import { ratioOf } from '../../kit/local.ts';
import { MediaButton } from '../../kit/media-pick.tsx';
import { askForSource } from '../../kit/studio.ts';
import { Seconds } from './controls.tsx';
import { detectSplits, durationOf, isModelEdit, lengthLimit, makeMoment, names, picturesOnly, rangeIssue, type RangeDraft } from './render-moment.ts';

type Props = {
  edit: Edit; selected?: Moment; time: number; duration: number;
  put: (change: (e: Edit) => Edit) => void;
  select: (m?: Moment) => void;
};
const round = (n: number) => Math.round(n * 1000) / 1000;
const defaultBox: MomentBox = { left: .25, top: .25, width: .5, height: .5 };

function Area({ edit, at, box, change }: { edit: Edit; at: number; box: MomentBox; change: (box: MomentBox) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [problem, setProblem] = useState('');
  useEffect(() => {
    const film = new Pictures();
    film.exporting = true;
    let active = true;
    setProblem('');
    void drawFrame(canvas.current!, picturesOnly(edit), at, film, true).catch(() => {
      if (active) setProblem('Could not show the selected frame. Check the source.');
    });
    return () => { active = false; film.dispose(); };
  }, [edit, at]);
  const place = (x: number, y: number) => change({
    ...box,
    left: Math.min(1 - box.width, Math.max(0, x - box.width / 2)),
    top: Math.min(1 - box.height, Math.max(0, y - box.height / 2)),
  });
  return <>
    <small>Tap the middle frame to mark a fixed area. Everything outside the box stays unchanged.</small>
    <div className="section-mask" onPointerDown={e => {
      const rect = e.currentTarget.getBoundingClientRect();
      place((e.clientX - rect.left) / rect.width, (e.clientY - rect.top) / rect.height);
    }} tabIndex={0} aria-label="Move replacement area with arrows" onKeyDown={e => {
      if (!e.key.startsWith('Arrow')) return;
      e.stopPropagation(); e.preventDefault();
      place(box.left + box.width / 2 + (e.key === 'ArrowLeft' ? -.02 : e.key === 'ArrowRight' ? .02 : 0),
        box.top + box.height / 2 + (e.key === 'ArrowUp' ? -.02 : e.key === 'ArrowDown' ? .02 : 0));
    }}>
      <canvas ref={canvas} width={320} height={Math.round(320 / ratioOf(edit.aspect))} />
      <i style={{ left: box.left * 100 + '%', top: box.top * 100 + '%', width: box.width * 100 + '%', height: box.height * 100 + '%' }} />
    </div>
    {problem && <small role="alert">{problem}</small>}
    <Range label="Area width" min={5} max={100} value={Math.round(box.width * 100)} onChange={n => change({ ...box, width: n / 100, left: Math.min(box.left, 1 - n / 100) })} />
    <Range label="Area height" min={5} max={100} value={Math.round(box.height * 100)} onChange={n => change({ ...box, height: n / 100, top: Math.min(box.top, 1 - n / 100) })} />
  </>;
}

export function SectionEditor({ edit, selected, duration, time, put, select }: Props) {
  const [d, save] = useKept<RangeDraft>('moment.draft.' + edit.id, {
    mode: 'edit', start: 0, end: Math.min(3, duration), provider: 'comfyui', prompt: '', move: 'arc-left', strength: 75,
  });
  const [open, toggle] = useKept('moment.open.' + edit.id, false);
  const patch = (fields: Partial<RangeDraft>) => save(prev => ({ ...prev, ...fields }));
  const [permission, agree] = useState(false);
  const [note, status] = useState('');
  const [problem, fail] = useState('');
  const [modelInfo, info] = useState('');
  const controller = useRef<AbortController | undefined>(undefined);
  const reference = useAsset(d.reference);
  const connected = useLive(sources)[d.provider]?.on;
  const current = clipAt(edit, Math.min(duration - .001, time));
  const wan = d.provider === 'comfyui';
  const useModel = isModelEdit(d);
  const error = rangeIssue(d, duration);
  useEffect(() => () => controller.current?.abort(), []);
  useEffect(() => {
    let live = true;
    info('');
    if (open && !useModel) void import('@openhiggsfield/on-device')
      .then(kit => kit.firstUse(d.mode === 'upscale' ? 'esrgan' : 'depth'))
      .then(result => { if (live) info(result.text); })
      .catch(() => { if (live) info('This tool needs a model download. Check your connection before rendering.'); });
    return () => { live = false; };
  }, [open, useModel, d.mode]);

  const here = () => {
    const start = round(Math.max(0, Math.min(time, duration - .25)));
    patch({ start, end: round(Math.min(start + 3, duration)) });
  };
  const apply = (m: Moment) => {
    if (edits.find(edit.id) !== edit) throw new Error('The timeline changed. Add the saved result from Library to the new selection.');
    if ((edit.moments?.length ?? 0) >= 64) throw new Error('Remove an effect to make room for this section.');
    put(e => ({ ...e, moments: [...(e.moments ?? []), m] }));
    select(m);
  };
  async function work(label: string, action: (signal: AbortSignal) => Promise<void>) {
    if (controller.current) return;
    fail(''); status(label);
    const control = controller.current = new AbortController();
    try { await action(control.signal); }
    catch (e) { if (!control.signal.aborted) fail((e as Error).message || 'That did not work. Try a shorter section.'); }
    finally { controller.current = undefined; status(''); }
  }
  const detect = () => work('Looking for cuts', async signal => {
    if (current?.kind !== 'video') throw new Error('Move the playhead over a video first.');
    const file = await asset(current.assetId);
    if (!file) throw new Error('The clip is missing. Add it again.');
    const { scanCuts, selectCuts } = await import('@openhiggsfield/on-device');
    const scan = await scanCuts(file, signal, p => status('Looking for cuts · ' + Math.round(100 * p) + '%'), current);
    const cuts = selectCuts(scan.frames, current.length, 27, .25, 128);
    const next = detectSplits(edit, current, cuts);
    signal.throwIfAborted();
    if (edits.find(edit.id) !== edit) throw new Error('The clip changed. Look for cuts again.');
    const n = next.clips.length - edit.clips.length;
    if (n) put(() => next);
    toast(n ? 'Added ' + n + (n > 1 ? ' cuts.' : ' cut.') + ' Undo restores the clip.' : 'No clear cuts found in this clip.');
  });

  return <section className="section-work">
    <div className="row wrap">
      <Button size="small" disabled={!!note || current?.kind !== 'video'} onClick={() => void detect()}>Find cuts</Button>
      <Button size="small" tone={open ? 'soft' : 'lime'} aria-expanded={open} disabled={!!note} onClick={() => {
        if (!open && selected) patch({ start: selected.start, end: round(selected.start + selected.length) });
        toggle(!open);
      }}>{open ? 'Hide tools' : 'Edit a section'}</Button>
    </div>
    {note && <div role="status" className="stack">
      <span>{note}</span>
      <Button size="small" onClick={() => controller.current?.abort()}>Stop</Button>
    </div>}
    {problem && <small role="alert">{problem}</small>}
    {open && <fieldset disabled={!!note} className="moment-fields">
      <Field label="Change this section">
        <select className="input" value={d.mode} onChange={e => patch({ mode: e.target.value as RangeDraft['mode'] })}>
          {Object.entries(names).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select>
      </Field>
      <div className="moment-times">
        <Seconds label="Section start (s)" value={d.start} onChange={start => patch({ start })} />
        <Seconds label="Section end (s)" value={d.end} onChange={end => patch({ end })} />
      </div>
      <div className="row wrap">
        <Button size="small" onClick={here}>From playhead</Button>
        {selected && <Button size="small" onClick={() => patch({ start: selected.start, end: round(selected.start + selected.length) })}>Use effect range</Button>}
        {current && <Button size="small" onClick={() => patch({ start: current.start, end: round(current.start + current.length) })}>Use shot</Button>}
      </div>
      <small>Up to {lengthLimit(d)} seconds. A new layer includes the effects below it. Sound and text stay on their tracks.</small>
      {useModel ? <>
        <Field label="Where to render"><select className="input" value={d.provider} onChange={e => { agree(false); patch({ provider: e.target.value as RangeDraft['provider'] }); }}>
          <option value="comfyui">This computer · Wan</option><option value="fal">Your fal key · Kling O1</option>
        </select></Field>
        {d.mode === 'replace' && <>
          <MediaButton accept="image" label="Replacement picture" onPick={items => {
            const m = items[0]!;
            URL.revokeObjectURL(m.url); agree(false);
            void work('Saving picture', async signal => {
              const id = m.assetId ?? await keep(m.blob, m.name);
              signal.throwIfAborted();
              patch({ reference: id });
            });
          }}>{reference && <img src={reference} width={32} height={32} alt="" />}{reference ? 'Change picture' : 'Add replacement picture'}</MediaButton>
          <label><input type="checkbox" checked={permission} onChange={e => agree(e.target.checked)} /> I have permission to use these subjects.</label>
          <label><input type="checkbox" checked={!!d.box} onChange={e => patch({ box: e.target.checked ? defaultBox : undefined })} /> Limit the change to a box</label>
          {d.box && <Area edit={edit} at={Math.max(0, Math.min(duration - .001, (d.start + d.end) / 2))} box={d.box} change={box => patch({ box })} />}
        </>}
        <Field label={d.mode === 'replace' ? 'What should be replaced?' : 'Describe the change'}>
          <textarea className="input" value={d.prompt} placeholder={d.mode === 'replace' ? 'The car near the curb' : 'Make the street look wet after a storm.'}
            onChange={e => patch({ prompt: e.target.value })} />
        </Field>
        <Button size="small" onClick={() => patch({ prompt: d.mode === 'replace' ? 'the car on the road' : 'Turn the road into wet cobblestones reflecting amber light.' })}>Use example</Button>
        {wan ? <>
          <Range label="Follow the original" min={25} max={100} step={25} value={d.strength} onChange={strength => patch({ strength })} />
          <small>Requires the Wan video editor on your computer. <a href="#/gpu">Check model files</a></small>
        </> : <small>fal receives this section and any replacement picture. Your account may be charged even if you stop waiting.</small>}
      </> : <>
        {d.mode === 'camera' ? <>
          <Field label="Camera path"><select className="input" value={d.move} onChange={e => patch({ move: e.target.value as RangeDraft['move'] })}>
            <option value="arc-left">Arc left</option><option value="arc-right">Arc right</option>
            <option value="dolly-in">Move forward</option><option value="dolly-out">Move back</option>
          </select></Field>
          <Range label="Travel" min={25} max={100} step={25} value={d.strength} onChange={strength => patch({ strength })} />
          <small>Depth Anything measures each frame to move through the scene.</small>
        </> : <small>Real-ESRGAN enlarges each 960 px frame to 1920 px on its long side.</small>}
        <small>{modelInfo || 'Checking the local model…'}</small>
      </>}
      {error && <small>{error}</small>}
      {useModel && !connected
        ? <Button tone="lime" onClick={() => askForSource(wan ? 'Connect ComfyUI with the Wan video editor.' : 'Add your fal key for paid video edits.')}>{wan ? 'Connect this computer' : 'Connect fal'}</Button>
        : <Button tone="lime" disabled={!!error || (!useModel && !modelInfo) || (d.mode === 'replace' && (!reference || !permission)) || (edit.moments?.length ?? 0) >= 64}
          onClick={() => void work('Preparing frames', async signal => {
            const m = await makeMoment(edit, d, signal, status);
            apply(m); toggle(false);
          })}>{useModel && !wan ? 'Review paid edit' : 'Render section'}</Button>}
      <MediaButton accept="video" label="Apply a saved section" onPick={files => {
        const m = files[0]!;
        URL.revokeObjectURL(m.url);
        void work('Opening saved section', async signal => {
          if (d.start < 0 || d.end > duration + .001 || durationOf(d) < .05) throw Error('Choose a range inside the picture track.');
          const full = await lengthOfMedia(m.blob, 'video');
          const assetId = m.assetId ?? await keep(m.blob, m.name);
          signal.throwIfAborted();
          apply(renderedMoment(d.start, durationOf(d), { label: 'Saved section', assetId, full, from: 0, box: d.mode === 'replace' ? d.box : undefined }));
        });
      }}>Use a saved result</MediaButton>
    </fieldset>}
  </section>;
}
