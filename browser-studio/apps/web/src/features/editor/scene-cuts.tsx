import { asset, speedOf, splitAt, type Clip, type Edit } from '@openhiggsfield/studio-core';
import { Button, Range } from '@openhiggsfield/ui';
import { useEffect, useRef, useState } from 'react';

// Split from right to left so every boundary still belongs to the original clip ID.
// The timeline's own splitAt preserves offsets, attached audio and transitions.
export function splitScenes(edit: Edit, clip: Clip, offsets: number[]) {
  return offsets.toSorted((a, b) => b - a).reduce(
    (timeline, offset) => splitAt(timeline, clip.id, clip.start + offset), edit);
}

export function SceneCuts({ edit, clip, apply, jump }: {
  edit: Edit; clip: Clip; apply: (edit: Edit) => void; jump: (time: number) => void;
}) {
  const job = useRef<AbortController | undefined>(undefined);
  const [progress, report] = useState<number>();
  const [error, warn] = useState('');
  const [threshold, setThreshold] = useState(27);
  const [result, review] = useState<{ find: (threshold: number) => number[] }>();
  useEffect(() => () => job.current?.abort(), []);
  async function scan() {
    if (job.current) return;
    const controller = job.current = new AbortController();
    report(0);
    warn('');
    try {
      const [{scanCuts, selectCuts}, file] = await Promise.all([import('@openhiggsfield/on-device'), asset(clip.assetId)]);
      if (!file) throw Error('This clip is missing. Add the video again to find cuts.');
      const {frames} = await scanCuts(file, controller.signal, report);
      controller.signal.throwIfAborted();
      const trimmed = frames.map(({time, score}) => ({time: (time - clip.from) / speedOf(clip), score}));
      review({find: sensitivity => selectCuts(trimmed, clip.length, sensitivity)});
    } catch (e) {
      if (!controller.signal.aborted) warn((e as Error).message || 'The clip could not be read. Try an MP4.');
    } finally {
      job.current = undefined;
      report(undefined);
    }
  }
  if (progress !== undefined) return <div className="stack" role="status">
    <progress aria-label="Finding cuts" max={1} value={progress} />
    <Button size="small" onClick={() => job.current?.abort()}>Stop finding cuts</Button>
  </div>;
  if (!result) return <>
    <Button size="small" disabled={clip.length < .5} onClick={() => void scan()}>Find cuts</Button>
    {error && <p role="alert">{error}</p>}
  </>;
  const index = edit.clips.indexOf(clip);
  const incoming = edit.clips[index - 1]?.transition?.length ?? 0;
  const outgoing = clip.transition?.length ?? 0;
  const cuts = result.find(threshold).filter(at => at >= incoming && clip.length - at >= outgoing);
  return <div className="stack">
    <Range label="Cut threshold" min={5} max={80} value={threshold} onChange={setThreshold} />
    <small className="dim">{cuts.length ? 'Review up to 11 cuts before splitting. Transitions stay intact.' :
      'No cuts found. Lower the threshold or cut by hand.'}</small>
    <div className="row wrap">{cuts.map(offset =>
      <Button key={offset} size="small" onClick={() => jump(clip.start + offset)}>{(clip.start + offset).toFixed(3)} s</Button>)}</div>
    <Button size="small" disabled={!cuts.length} onClick={() => {
      apply(splitScenes(edit, clip, cuts));
      review(undefined);
    }}>Split at {cuts.length} {cuts.length === 1 ? 'cut' : 'cuts'}</Button>
    <Button size="small" tone="plain" onClick={() => review(undefined)}>Dismiss cuts</Button>
  </div>;
}
