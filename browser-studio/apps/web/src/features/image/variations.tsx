import type { Creation } from '@openhiggsfield/contracts';
import { asset } from '@openhiggsfield/studio-core';
import { Dialog, toast } from '@openhiggsfield/ui';
import { ArrowDown, ArrowUp, Dices } from 'lucide-react';
import { useState } from 'react';
import type { Draft } from '../../kit/draft.ts';
import { useAsset } from '../../kit/live.ts';
import { checkMedia } from '../../kit/media.ts';

export function seedPlan(seed: string, count: number) {
  if (!/^\d{1,9}$/.test(seed) || !Number.isInteger(count) || count < 1 || count > 4) return [];
  return Array.from({ length: count }, (_, i) => Number(seed) + i);
}

export function nextSeed(seed: string, count: number) {
  const batch = seedPlan(seed, count);
  return batch.length ? String((batch[batch.length - 1]! + 1) % 1_000_000_000) : '';
}

export function reorder<T>(items: T[], from: number, to: number) {
  if (!Number.isInteger(from) || !Number.isInteger(to) || from < 0 || to < 0 || from >= items.length || to >= items.length) return items;
  const result = [...items];
  result.splice(to, 0, result.splice(from, 1)[0]!);
  return result;
}

function Previous({ item, draft, restore }: { item: Creation; draft: Draft; restore: () => void }) {
  const url = useAsset(item.assetId);
  const capacity = draft.model?.slots.references?.max ?? (draft.model?.slots.start ? 1 : 0);
  const attached = draft.references.some(m => m.assetId === item.assetId);
  const name = item.title || item.modelName;
  async function attach() {
    if (!url || !item.assetId) return;
    try {
      const blob = await asset(item.assetId);
      if (!blob || checkMedia(blob,name) !== 'image') throw Error('Choose an image still in your Library.');
      draft.setReferences(current => current.length >= capacity || current.some(m => m.assetId === item.assetId) ?
        current : [...current, { blob, url, assetId: item.assetId, name, kind:'image' }]);
    } catch (error) {
      toast((error as Error).message, { bad:true });
    }
  }
  return <div className="variation-choice">
    <button type="button" className="menu-item" onClick={restore}>
      {url && <img alt="" src={url}/>}
      <span className="cut">{item.prompt}</span>
    </button>
    {capacity > 0 && <button type="button" className="btn btn-soft btn-small"
      disabled={!url || attached || draft.references.length >= capacity} onClick={() => void attach()}>
      {attached ? 'Attached' : 'Add as reference'}
    </button>}
  </div>;
}

export function Variations({ draft, made, resetStyle }: { draft: Draft; made: Creation[]; resetStyle: () => void }) {
  const [open, toggle] = useState(false);
  const { model, settings, now, references, set } = draft;
  if (!model || model.provider === 'launcher-image') return null;
  const seeds = model.seed ? seedPlan(settings.seed, settings.count) : [];
  const recent = made.filter((c) => c.status === 'done' && c.assetId && c.provider === model.provider && c.model === model.id && c.prompt.trim()).slice(0, 8);
  return <>
    <button type="button" className="chip" onClick={() => toggle(true)}><Dices size={14}/>Variations</button>
    <Dialog title="Image variations" open={open} onClose={() => toggle(false)} width={520}>
      <div className="stack image-variations">
        <strong>{model.name}</strong>
        <p className="dim small">{[now.aspect, now.resolution, settings.count + (settings.count === 1 ? ' image' : ' images')].filter(Boolean).join(' · ')}</p>
        {model.seed ? <>
          <label className="field">First seed
            <input className="input" inputMode="numeric" placeholder="Random per image" value={settings.seed}
              onChange={(event) => set({ seed: event.target.value.replace(/\D/g, '').slice(0, 9) })} />
          </label>
          <div role="status" aria-label="Planned seeds" className="small">
            {seeds.length ? 'Seeds: ' + seeds.join(', ') : 'A random seed for each image.'}
          </div>
          <div className="row wrap">
            <button type="button" className="btn btn-soft btn-small" disabled={!seeds.length}
              onClick={() => set({ seed: nextSeed(settings.seed, settings.count) })}>Next batch</button>
            <button type="button" className="btn btn-soft btn-small" onClick={() => set({ seed: '' })}>Random seeds</button>
          </div>
        </> : <p className="dim small">This model chooses the seed. Change the wording or reference order for another version.</p>}
        {references.length > 0 && <section>
          <h3 className="label">Reference order</h3>
          <ol>{references.map((m, i) =>
            <li className="row" key={m.url}><span className="cut">{i + 1}. {m.name}</span>
              {([-1, 1] as const).map(by => <button type="button" key={by} className="icon-btn" disabled={!references[i + by]}
                aria-label={'Move reference ' + (i + 1) + (by < 0 ? ' up' : ' down')}
                onClick={() => draft.setReferences(reorder(references, i, i + by))}>
                {by < 0 ? <ArrowUp size={15}/> : <ArrowDown size={15}/>}</button>)}
            </li>)}</ol>
          {draft.conflict && <p className="note small">{draft.conflict}</p>}
        </section>}
        {recent.length > 0 && <section className="stack">
          <h3 className="label">Start from a previous result</h3>
          <p className="dim small">Replace your prompt, shape and size. This keeps the pictures you attached now. A saved seed advances by one.</p>
          {recent.map((c) => <Previous key={c.id} item={c} draft={draft} restore={() => {
            draft.setPrompt(c.prompt);
            resetStyle();
            set({ ...(c.aspect ? { aspect:c.aspect } : {}), ...(c.resolution ? { resolution:c.resolution } : {}),
              ...(model.seed ? { seed: c.seed === undefined ? '' : String((c.seed + 1) % 1_000_000_000) } : {}) });
            toggle(false);
          }}/>)}
        </section>}
        <button type="button" className="btn btn-lime" onClick={() => toggle(false)}>Return to prompt</button>
      </div>
    </Dialog>
  </>;
}
