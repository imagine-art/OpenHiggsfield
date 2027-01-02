import { providerRates, rateExample, videoRates, videoRateExample } from '@openhiggsfield/catalog';
import { PROVIDERS, providerById } from '@openhiggsfield/providers';
import { saveSource, sources } from '@openhiggsfield/studio-core';
import { Button, Field, toast } from '@openhiggsfield/ui';
import { ArrowRight, Check, ExternalLink } from 'lucide-react';
import { useState } from 'react';
import { useLive } from './live.ts';
import { SourceCard } from './source-card.tsx';
import { mediaProvider, modelLists, talkers, textProvider, type SetupKind } from './studio.ts';

const textServices = PROVIDERS.filter(p => p.chat);

export function TextSetup({ close, local = false }: { close?: () => void; local?: boolean }) {
  const active = useLive(textProvider);
  const [id, pick] = useState(local ? 'chat-server' : (active || talkers()[0]?.id || 'openrouter'));
  const provider = textServices.find(p => p.id === id) ?? textServices[0]!;
  const saved = useLive(sources)[provider.id];
  const models = useLive(modelLists)[provider.id]?.text;
  const [model, change] = useState<string>();
  const use = () => {
    if (saved?.on && model !== undefined) saveSource(provider.id, { ...saved, chat: model.trim() });
    textProvider.set(provider.id);
    toast('Text tools will use ' + provider.name + '.');
    close?.();
  };
  return <div className="api-setup stack">
    <p>Choose the language model for Agent, Improve prompt and Canvas writing steps and Playables.</p>
    <Field label="Text provider">
      <select className="input" value={provider.id} onChange={e => { pick(e.target.value); change(undefined); }}>
        {textServices.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
      </select>
    </Field>
    <SourceCard key={provider.id} provider={provider} start onDone={use} />
    {saved?.on && <>
      <Field label="Text model">
        <input className="input" value={model ?? saved.chat ?? ''} list="text-model-list" spellCheck={false}
          placeholder={provider.chatModel || models?.[0] || 'First available model'} onChange={e => change(e.target.value)} />
        <datalist id="text-model-list">{models?.map(m => <option key={m} value={m} />)}</datalist>
      </Field>
      <Button tone="lime" onClick={use}>Use {provider.name} for text</Button>
    </>}
  </div>;
}

export function ApiSetup({ kind, close, onUse, text, privateSetup }: {
  kind?: SetupKind; close?: () => void; onUse?: (id: string) => boolean; text: () => void; privateSetup: () => void;
}) {
  const all = useLive(sources);
  const preferred = useLive(mediaProvider);
  const [selected, select] = useState('');
  const [problem, warn] = useState('');
  const audio = kind === 'audio';
  const [showVideo, changeExample] = useState(false);
  const video = kind === 'video' || (!kind && showVideo);
  const rates = audio ? [] : video ? videoRates : providerRates;
  const extras = audio ? ['elevenlabs', 'fal', 'openrouter', 'replicate'] : video && providerById('openrouter')?.makes.includes('video') ? ['openrouter'] : [];
  function use(id: string) {
    const models = modelLists.get()[id]?.models ?? [];
    if ((kind && kind !== 'text' && !models.some(m => m.output === (kind === 'edit' ? 'image' : kind))) ||
        (onUse && !onUse(id))) {
      warn('Connected, but no model matches this draft. Choose another provider or check the inputs.');
      return;
    }
    mediaProvider.set(id);
    warn('');
    select('');
    toast(providerById(id)!.name + ' is ready across compatible tools.');
    close?.();
  }
  function row(id: string, rate?: typeof providerRates[number]) {
    const p = providerById(id)!;
    const connected = all[id]?.on;
    const expanded = selected === id;
    return <div key={id} className="api-option" data-best={rate === rates[0] && !!rate}>
      <button type="button" className="api-row" aria-expanded={expanded} onClick={() => { select(expanded ? '' : id); warn(''); }}>
        <span><strong>{p.name}</strong>{connected && <Check size={15} />}
          <small>{preferred === id && connected ? 'Default · ' : ''}{!p.inBrowser ? 'Local helper required' : p.makes.map(k => k === 'image' ? 'Images' : k).join(' · ')}</small>
        </span>
        {rate && <span className="api-price">{rate.price}
          {rate === rates[0] && rate.saving > 0 && <small>{rate.saving}% less than fal</small>}
        </span>}
        <ArrowRight size={16} />
      </button>
      {expanded && <div className="api-form stack">
        {connected && <Button tone="lime" onClick={() => use(id)}>Use {p.name}</Button>}
        <SourceCard provider={p} start onDone={() => use(id)} />
        {rate && <a className="small dim" href={rate.url} target="_blank" rel="noreferrer">Check {p.name} pricing <ExternalLink size={12} /></a>}
        {problem && <p role="alert">{problem}</p>}
      </div>}
    </div>;
  }
  return <div className="api-setup stack">
    <p>Connect once to use your key in every compatible tool.</p>
    {!kind && <div className="row" style={{ justifyContent: 'center' }}>
      <Button size="small" tone={video ? 'soft' : 'lime'} aria-pressed={!video} onClick={() => changeExample(false)}>Image</Button>
      <Button size="small" tone={video ? 'lime' : 'soft'} aria-pressed={video} onClick={() => changeExample(true)}>Video</Button>
    </div>}
    {!audio && <div className="api-caption">{video ? videoRateExample : rateExample}</div>}
    {rates.map(r => row(r.id, r))}
    {extras.map(id => row(id))}
    {!audio && <small>Prices vary by model and settings.{!video && ' OpenRouter bills by token.'}</small>}
    <div className="row wrap">
      {!audio && <a className="btn btn-plain" href="#/rates" onClick={close}>All model prices</a>}
      <Button tone="soft" onClick={text}>Text provider &amp; API key</Button>
      {!audio && <Button tone="plain" onClick={privateSetup}>Private launcher</Button>}
    </div>
  </div>;
}
