import { IconButton, Segments, toast } from '@openhiggsfield/ui';
import { ArrowLeftRight } from 'lucide-react';
import { AddReferences, ReferenceStrip } from '../../kit/composer.tsx';
import type { Draft } from '../../kit/draft.ts';
import { DrawMedia, usePreview } from '../../kit/draw.tsx';
import { MediaButton, MediaSlot } from '../../kit/media-pick.tsx';

export function Frames({ draft, changeMode }: { draft: Draft; changeMode: (value: 'frames' | 'references') => void }) {
  const { slots, model, references, setReferences, setSlot } = draft;
  const start = usePreview(slots.start);
  const end = usePreview(slots.end);
  const canEnd = model?.slots.end;
  const capacity = model?.slots.references?.max ?? (model?.slots.start ? 1 : 0);
  const textOnly = (model?.provider === 'device' || model?.provider === 'imagineart') && capacity === 0;
  const both = (slots.start || slots.end) && references.length > 0;
  const mode = draft.frames ? 'frames' : 'references';
  const switchMode = (next: typeof mode) => {
    if (next === mode) return;
    if (both) { changeMode(next); return; }
    if (next === 'references') {
      if (slots.end && !slots.start) { toast('Choose a start frame first to keep the final frame in its place.'); return; }
      if (slots.end && capacity < 2) { toast('Choose a model that accepts two references, or remove the end frame.'); return; }
      setReferences([...(slots.start ? [slots.start] : []), ...(slots.end ? [slots.end] : [])]);
      setSlot('start', undefined);
      setSlot('end', undefined);
    } else {
      if (references.length > (canEnd ? 2 : 1)) { toast('Remove extra references before switching to frames.'); return; }
      setSlot('start', references[0]);
      setSlot('end', references[1]);
      setReferences([]);
    }
    changeMode(next);
  };
  return <>
    {(both || ((model?.slots.references || references.length > 0) && (model?.slots.start || model?.slots.end || start || end))) &&
      <Segments label="Pictures as" value={mode} options={[['frames', 'Frames'], ['references', 'References']]} onChange={switchMode} />}
    {both && <p className="small dim">{mode === 'frames' ? 'Other references are kept. Only the frames will be sent.' : 'Your frames are kept. Only the references will be sent.'}</p>}
    {draft.frames ? (!textOnly || start || end) && <>
      <div className={canEnd || end ? 'slots-2' : 'slots-one'}>
        {(['start', 'end'] as const).map((key) => {
          const media = slots[key];
          if (textOnly && !media) return null;
          if (key === 'end' && !canEnd && !media) return null;
          const label = key === 'start' ? 'Start frame' : 'End frame';
          return <div key={key} className="stack">
            <MediaSlot accept="image" label={label} hint={model?.slots[key]?.required ? 'Needed' : 'Optional'} value={key === 'start' ? start : end} onChange={(x) => setSlot(key, x)} />
            {media && <div className="row between wrap"><small className="dim">{label}</small>
              <DrawMedia key={media.url} media={media} change={(x) => setSlot(key, x)} /></div>}
          </div>;
        })}
        {start && end && <IconButton className="swap-frames" label="Swap frames" onClick={() => {
          setSlot('start', slots.end); setSlot('end', slots.start);
        }}><ArrowLeftRight size={16} /></IconButton>}
      </div>
      {!model?.slots.start && !draft.conflict && <small className="dim">{model?.slots.references ? 'The start frame becomes a reference with this model.' : 'To use a frame, choose an image-to-video model.'}</small>}
    </> : <div className="ref-box">
      <ReferenceStrip draft={draft} />
      {!textOnly && <div className="row wrap"><AddReferences draft={draft} />
        <span className="dim small">{references.length} / {capacity} reference pictures{model?.slots.references?.required ? ' · At least one needed' : ''}</span>
      </div>}
    </div>}
    {mode === 'frames' && (slots.start || slots.end) && model?.slots.references && !references.length &&
      <MediaButton label="Keep frames and add a separate reference" accept="image" onPick={files => {
        setReferences(files); changeMode('references');
      }}>Keep frames and add a reference</MediaButton>}
    {(model?.slots.video || slots.video) && <MediaSlot accept="video" label="Reference clip" hint={model?.slots.video?.required ? 'Needed' : 'Optional'} value={slots.video} onChange={(x) => setSlot('video', x)} />}
    {(model?.slots.audio || slots.audio) && <MediaSlot accept="audio" label={model?.id === 'wan-vace' ? 'Soundtrack' : 'Sound to follow'} hint={model?.slots.audio?.required ? 'Needed' : 'Optional'} value={slots.audio} onChange={(x) => setSlot('audio', x)} />}
    {slots.audio && <audio src={slots.audio.url} controls preload="metadata" />}
    {slots.audio && model?.id === 'wan-vace' && <small className="dim">The recording starts with the shot. Extra sound at the end is trimmed.</small>}
  </>;
}
