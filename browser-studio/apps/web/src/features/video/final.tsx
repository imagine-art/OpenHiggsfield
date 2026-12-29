import type { Creation, GenerateRequest, ModelSpec } from '@openhiggsfield/contracts';
import { Field } from '@openhiggsfield/ui';
import { useTransition } from 'react';
import { GenerateButton } from '../../kit/composer.tsx';
import type { Draft } from '../../kit/draft.ts';
import { useImagineQuote } from '../../kit/imagine-quote.ts';
import { useAsset } from '../../kit/live.ts';
import { run } from '../../kit/studio.ts';
import type { DraftSource } from './draft.tsx';

// The final pass accepts a 480p Kling generation, never a re-uploaded clip.
const eligibleModel = (id: string) => id === 'kling-4.5' || id === 'kling-4.5-frames';
const validDuration = (value?: string) => Number.isInteger(Number(value)) && Number(value) >= 3 && Number(value) <= 45;

export function FinalButton({ draft, model, source }: { draft: Draft; model: ModelSpec; source?: DraftSource }) {
  const [pending, submit] = useTransition();
  const id = source?.id.trim() ?? '';
  // Duration is for the quote and library. This model has no API duration field.
  const request: GenerateRequest = { model, prompt: '', extras: { draft_id: id },
    ...(source && validDuration(source.duration) ? { duration: source.duration } : {}) };
  const quote = useImagineQuote(request, 1);
  const blocked = pending ? 'Rendering your draft…' : !id ? 'Choose a draft or paste its generation ID.' :
    !request.duration ? 'Enter the length of the draft in whole seconds, from 3 to 45.' : !quote ? 'Check the price before rendering.' : '';
  return <>
    {blocked && <small role="status">{blocked}</small>}
    {quote && <small>{quote} · <a href="#/rates">Compare rates</a></small>}
    <GenerateButton draft={draft} blocked={blocked} onClick={() => {
      if (!blocked) submit(async () => { await run(request, draft.from); });
    }}>Render at 1080p</GenerateButton>
  </>;
}

export function DraftInput({ draft, made, source, change }: {
  draft: Draft; made: Creation[]; source?: DraftSource; change: (value: DraftSource | undefined) => void;
}) {
  const options = made.filter(c => c.status === 'done' && c.provider === 'imagineart' &&
    eligibleModel(c.model) && c.resolution === '480p' && c.generationId);
  const selected = options.find(c => c.generationId === source?.id.trim());
  const preview = useAsset(selected?.assetId);
  const starter = draft.models.find(m => m.provider === 'imagineart' && eligibleModel(m.id)
    && Boolean(m.slots.start) === Boolean(draft.slots.start || draft.references.length)
    && m.resolution?.values.includes('480p'));
  function choose(id: string) {
    const saved = options.find(c => c.generationId === id.trim());
    change(id ? { id, duration: saved?.duration ?? '' } : undefined);
  }
  return <div className="stack video-final">
    <p className="small">Render a 480p Kling 4.5 draft at 1080p. Select a finished draft from the same ImagineArt account.</p>
    {options.length > 0 && <Field label="Draft from Library">
      <select className="input" value={selected?.generationId ?? ''} onChange={e => choose(e.target.value)}>
        <option value="">Choose a draft or paste its ID below</option>
        {options.map(c => <option key={c.id} value={c.generationId}>
          {new Date(c.createdAt).toLocaleString()} · {(c.title || c.prompt || c.modelName).slice(0, 70)}
        </option>)}
      </select>
    </Field>}
    {preview && <video controls playsInline src={preview} aria-label="Selected draft" />}
    <Field label="Draft generation ID">
      <input className="input" spellCheck={false} autoComplete="off" value={source?.id ?? ''}
        onChange={e => choose(e.target.value)} placeholder="Paste the ID from ImagineArt" />
    </Field>
    {source?.id.trim() && (validDuration(selected?.duration)
      ? <small>{selected?.duration} seconds · 1080p</small>
      : <Field label="Draft length in seconds for the estimate">
        <input className="input" type="number" min={3} max={45} step={1} placeholder="3 to 45" value={source.duration}
          onChange={e => change({ ...source, duration: e.target.value })} />
      </Field>)}
    {starter && <button type="button" className="chip" onClick={() => {
      draft.choose(starter);
      draft.set({ resolution: '480p' });
    }}>Make a new 480p draft</button>}
  </div>;
}
