import type { Level } from '@openhiggsfield/on-device';
import { lengthOf, type Edit } from '@openhiggsfield/studio-core';
import { Button } from '@openhiggsfield/ui';
import { Volume2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { mixSound } from '../../kit/edit-renderer/film.ts';
import { LoudnessPick } from '../../kit/loudness.tsx';

const signed = (value: number) => (value < 0 ? '−' : value > 0 ? '+' : '') + Math.abs(value).toFixed(1);
const words = ({ lufs, peak }: Level) => `${lufs === null ? 'too short or quiet to rate' : signed(lufs) + ' LUFS'}, peak ${signed(peak)} dB`;

/** Reads the same mix the export writes. Nothing leaves this computer. */
export function LoudnessTools({ edit, put }: { edit: Edit; put: (change: (edit: Edit) => Edit) => void }) {
  const [report, setReport] = useState<{ before: Level; after?: Level }>();
  const [message, tell] = useState('');
  const [busy, setBusy] = useState(false);
  const job = useRef<AbortController | undefined>(undefined);
  const heard = JSON.stringify([edit.clips, edit.sounds, edit.loudness, edit.layers]);
  // A result describes one mix. Any change to the sound makes it out of date.
  useEffect(() => { setReport(undefined); tell(''); return () => job.current?.abort(); }, [heard]);

  async function check() {
    const control = job.current = new AbortController();
    const { signal } = control;
    setBusy(true); setReport(undefined); tell('Listening to the mix…');
    try {
      if (typeof OfflineAudioContext === 'undefined') throw Error('This browser cannot mix sound.');
      const sound = await mixSound(edit, lengthOf(edit), false, signal);
      signal.throwIfAborted();
      const { channelsOf, matchLoudness, measureLoudness } = await import('@openhiggsfield/on-device');
      const result = !sound ? undefined : edit.loudness === undefined
        ? { before: await measureLoudness(channelsOf(sound), sound.sampleRate, signal) }
        : await matchLoudness(channelsOf(sound), sound.sampleRate, edit.loudness, signal);
      signal.throwIfAborted();
      if (!result || result.before.peak === -Infinity) tell('There is no sound to measure.');
      else { setReport(result); tell(''); }
    } catch (error) {
      if (!signal.aborted) tell((error as Error).message);
    } finally { if (job.current === control) { job.current = undefined; setBusy(false); } }
  }

  const { before, after } = report ?? {};
  const goal = edit.loudness;
  const short = typeof goal === 'number' && after?.lufs != null && goal - after.lufs > .5;
  return <section className="edit-props stack caption-tools" aria-label="Loudness">
    <div className="row"><Volume2 size={17} /><strong className="grow">Loudness</strong></div>
    <LoudnessPick value={goal} off="Keep the timeline levels" onChange={loudness => put(e => ({ ...e, loudness }))} />
    <Button size="small" busy={busy} disabled={!lengthOf(edit)} onClick={() => void check()}>Check loudness</Button>
    <div className="small" role="status">
      {message || (before ? <>
        <p>{after ? 'Timeline: ' : ''}{words(before)}</p>
        {after && <p>Export: {words(after)}</p>}
        {!after && before.peak > 0 && <p>Peaks above 0 dB will distort. Choose a loudness or lower a volume.</p>}
        {short && <p>{after.peak < -1.5 ? 'This is as far as a very quiet mix is raised. Use a louder recording to get closer.'
          : 'The peaks leave no room to go louder. Lower the loudest sounds to get closer.'}</p>}
      </> : <p className="dim">Applies to the export. The preview keeps the timeline levels.</p>)}
    </div>
  </section>;
}
