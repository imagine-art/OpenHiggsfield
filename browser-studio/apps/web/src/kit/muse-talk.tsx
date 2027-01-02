import { addCreation, sourceIds } from '@openhiggsfield/studio-core';
import { Range } from '@openhiggsfield/ui';
import { useState } from 'react';
import type { Media } from './media.ts';
import { ModuleRun } from './modules/index.tsx';

interface Props {
  picture?: Media;
  audio?: Media;
  allowed: boolean;
  disabled: boolean;
  onBusy: (busy: boolean) => void;
  from: 'audio/lip-sync' | 'video/lip-sync';
  selection?: { start: number; duration: number };
}

/** Both lip-sync screens use the same local job. The portrait tool passes its trim range. */
export function MuseTalk({ picture, audio, allowed, disabled, from, selection, onBusy }: Props) {
  const [rights, confirm] = useState(false);
  const [margin, setMargin] = useState(10);
  const [batch, setBatch] = useState(1);
  const [busy, wait] = useState(false);
  const video = picture?.kind === 'video';
  const files: Record<string, Blob> = {};
  if (picture) files[video ? 'clip.mp4' : 'face.png'] = picture.blob;
  if (audio) files['track.wav'] = audio.blob;
  return <div className="stack">
    <p className="small dim">Match one clear face to a recording between 0.25 and 30 seconds. The result keeps the picture’s shape, up to 1280 pixels on the long side.
      {video && ' A short clip repeats forward and backward to match the recording.'}</p>
    <fieldset className="stack" disabled={busy}>
      <label className="small"><input type="checkbox" checked={rights} onChange={e => confirm(e.target.checked)}/> I have reviewed the{' '}
        <a href="https://github.com/TMElyralab/MuseTalk/tree/69963839c0cdb66f63a6530c98a329dc3015138b#commercial-use-faq" target="_blank" rel="noreferrer"><u>MuseTalk terms</u></a>.
        If I use the model commercially, I have confirmed permission with the{' '}
        <a href="https://github.com/MRzzm/HDTF" target="_blank" rel="noreferrer"><u>HDTF dataset owners</u></a>.</label>
      <details><summary>Advanced</summary>
        <Range label="Extra space below the mouth (pixels)" min={0} max={30} value={margin} onChange={setMargin}/>
        <Range label="Frames processed together" min={1} max={8} value={batch} onChange={setBatch}/>
        <p className="small dim">Use one frame at a time on smaller graphics cards. Output is 25 frames per second.</p>
      </details>
    </fieldset>
    <ModuleRun id="musetalk" title="MuseTalk 1.5" label="Match lips locally"
      requirements="Linux on an Intel or AMD computer, an NVIDIA graphics card (4 GB or more) with a CUDA 12.4 compatible driver, FFmpeg and FFprobe. Allow 16 GB of memory and 20 GB of disk space, including about 4 GB of models."
      files={files} options={{ video, allowed, rights, margin, batch, selection }}
      setupDisabled={!rights} disabled={disabled || !rights || !picture || !audio || !allowed}
      onBusy={value => { wait(value); onBusy(value); }}
      onResult={async file => {
        await addCreation(file, { kind: 'video', from, ai: 'edited', modelName: 'MuseTalk 1.5',
          prompt: picture!.name + ' · ' + audio!.name, sourceIds: sourceIds(picture?.assetId, audio?.assetId) });
      }}/>
  </div>;
}
