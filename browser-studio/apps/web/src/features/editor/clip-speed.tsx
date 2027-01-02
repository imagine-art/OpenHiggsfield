import { speedOf, SPEEDS, type Clip } from '@openhiggsfield/studio-core';
import { Field } from '@openhiggsfield/ui';

const named = (speed: number) => speed === 1 ? 'Normal' : `${speed}× ${speed < 1 ? 'slow' : 'fast'}`;

/** Slow or fast motion. The clip keeps the same part of its file and changes its length. */
export function ClipSpeed({ clip, change }: { clip: Clip; change: (speed: number) => void }) {
  const speed = speedOf(clip);
  const choices = [...new Set<number>([...SPEEDS, speed])].sort((a, b) => a - b);
  return <>
    <Field label="Speed"><select className="input" value={speed} onChange={e => change(Number(e.target.value))}>
      {choices.map(value => <option key={value} value={value}>{named(value)}</option>)}
    </select></Field>
    <p className="small dim">Changes how long the clip plays. Its sound keeps the same pitch.</p>
  </>;
}
