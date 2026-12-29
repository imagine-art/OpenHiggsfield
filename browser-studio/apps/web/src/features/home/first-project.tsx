import { Button, Dialog, Field } from '@openhiggsfield/ui';
import { ArrowRight } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { MediaButton } from '../../kit/media-pick.tsx';
import { picture, type Media } from '../../kit/media.ts';
import { go } from '../../kit/router.ts';
import { usePictureHistory } from '../../kit/picture-history.ts';
import { firstEdit, type Still } from './first-edit.ts';

const examples = [
  { url: './reel/after-hours.jpg', name: 'Example · After hours' },
  { url: './reel/amber-dunes.jpg', name: 'Example · Morning dunes' },
];

async function readStill(index: number, photo: Media | undefined, signal: AbortSignal): Promise<Still> {
  const sample = examples[index]!;
  let blob = photo?.blob;
  if (!blob) {
    const response = await fetch(sample.url, { signal });
    if (!response.ok) throw Error('The example could not load. Pick a picture from your device instead.');
    blob = await response.blob();
  }
  const decoded = await picture(blob).catch(() => {
    throw Error('Picture ' + (index + 1) + ' could not open. Try a JPEG or PNG file.');
  });
  decoded.close();
  return { blob, name: photo?.name ?? sample.name };
}

type Plan = { title: string; photos: [Media | undefined, Media | undefined] };
export function FirstProject({ close }: { close: () => void }) {
  const [{present: plan}, history] = usePictureHistory<Plan>({title:'Before sunrise', photos:[undefined,undefined]});
  const [saving, busy] = useState(false);
  const [problem, warn] = useState('');
  const urls = useRef(new Set<string>());
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => {
    controller.current?.abort();
    for (const url of urls.current) URL.revokeObjectURL(url);
    urls.current.clear();
  }, []);
  const change = (next: Plan) => { history.set(next); warn(''); };
  function replace(index: number, photo?: Media) {
    if (photo) urls.current.add(photo.url);
    const photos: Plan['photos'] = [...plan.photos];
    photos[index] = photo;
    change({ ...plan, photos });
  }
  async function start() {
    if (controller.current || !plan.title.trim()) return;
    const request = new AbortController();
    controller.current = request;
    busy(true);
    warn('');
    try {
      const photos = await Promise.all([
        readStill(0, plan.photos[0], request.signal),
        readStill(1, plan.photos[1], request.signal),
      ] as const);
      request.signal.throwIfAborted();
      const edit = await firstEdit(plan.title, photos);
      if (!request.signal.aborted) go('editor/' + edit.id);
    } catch (error) {
      if (!request.signal.aborted) {
        warn(error instanceof Error && !(error instanceof TypeError) ? error.message :
          'Your film could not be saved. Check browser storage and try again.');
      }
    } finally {
      request.abort();
      controller.current = null;
      busy(false);
    }
  }
  return <Dialog open title="Make a four-second film" onClose={close}>
    <form className="stack first-project" onSubmit={event => {event.preventDefault(); void start();}}>
      <p>Turn two pictures into a short film with a title and a fade. Everything stays in this browser.</p>
      <fieldset className="stack" disabled={saving}>
        <legend className="label">1 · Start with our examples or pick your own pictures</legend>
        <div className="first-photos">{examples.map((sample, index) => {
          const photo = plan.photos[index];
          return <div key={sample.url}>
            <img src={photo?.url ?? sample.url} alt={photo?.name ?? sample.name}/>
            <MediaButton accept="image" label={'Choose picture ' + (index+1)} onPick={([file])=>replace(index,file)}>
              Choose picture {index+1}
            </MediaButton>
            {photo && <Button size="small" tone="plain" onClick={()=>replace(index)}>Use example</Button>}
          </div>;
        })}</div>
        <Field label="2 · Name your film"><input className="input" aria-label="Film title" required maxLength={48}
          value={plan.title} onChange={e => change({...plan,title:e.target.value})}/></Field>
        <div className="row">
          <Button size="small" disabled={!history.canUndo} onClick={history.undo}>Undo</Button>
          <Button size="small" disabled={!history.canRedo} onClick={history.redo}>Redo</Button>
        </div>
      </fieldset>
      <p>3 · In the Editing Room, press <strong>Play</strong> to watch your film. Choose <strong>Export</strong> to download it and keep a copy in Library.</p>
      {problem && <p role="alert">{problem}</p>}
      <Button type="submit" tone="lime" busy={saving} disabled={!plan.title.trim()}>
        {saving ? 'Saving your edit…' : 'Save and open Editing Room'} <ArrowRight size={15}/>
      </Button>
    </form>
  </Dialog>;
}
