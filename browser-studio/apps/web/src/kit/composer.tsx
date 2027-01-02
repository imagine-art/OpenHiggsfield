import { providerById, turbo, turboSize } from '@openhiggsfield/providers';
import { elements, sources } from '@openhiggsfield/studio-core';
import { Pick, Pop, toast } from '@openhiggsfield/ui';
import { AtSign, Clock, Dices, Minus, Plus, Proportions, SlidersHorizontal, Sparkles, Volume2, VolumeX, WandSparkles, X } from 'lucide-react';
import { useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode, useId } from 'react';
import { DrawMedia, usePreview } from './draw.tsx';
import type { Draft } from './draft.ts';
import { useLive } from './live.ts';
import { MediaButton } from './media-pick.tsx';
import { handle } from './mentions.ts';
import { ModelChip } from './model-pick.tsx';
import { askForSetup, askForSource, canChat, chat, isOn } from './studio.ts';

const NAMES: Record<string, string> = { adaptive: 'Auto', auto: 'Auto', landscape_16_9: '16:9', portrait_16_9: '9:16', landscape_4_3: '4:3', portrait_4_3: '3:4', square: '1:1', square_hd: '1:1 HD' };
/** The settings the chosen model has. A model without a setting shows no control for it. */
export function SettingChips({ draft, only }: { draft: Draft; only?: ('aspect' | 'resolution' | 'duration' | 'sound' | 'more')[] }) {
  const { model, now, settings, set } = draft; if (!model) return null; const show = (k: 'aspect' | 'resolution' | 'duration' | 'sound' | 'more') => !only || only.includes(k); const more = model.extras.length > 0 || model.seed;
  const sizes = model.provider === 'device' && model.id === turbo && model.resolution
    ? Object.fromEntries(model.resolution.values.map(value => {
      const {width,height}=turboSize(now.aspect,value);
      return [value, (model.resolution!.labels?.[value] ?? value) + ' · ' + width + '×' + height];
    })) : model.resolution?.labels;
  return <>
    {show('duration') && model.duration && <Pick label="Length" value={now.duration} values={model.duration.values} names={Object.fromEntries(model.duration.values.map((v) => [v, /^\d+$/.test(v) ? `${v} s` : v]))} onChange={(duration) => set({ duration })} icon={<Clock size={14} />} />}
    {show('aspect') && model.aspect && <Pick label="Shape" value={now.aspect} values={model.aspect.values} names={NAMES} onChange={(aspect) => set({ aspect })} icon={<Proportions size={14} />} />}
    {show('resolution') && model.resolution && <Pick label="Size" value={now.resolution} values={model.resolution.values} names={sizes} onChange={(resolution) => set({ resolution })} icon={<Sparkles size={14} />} />}
    {show('sound') && model.sound && <button type="button" className="chip" aria-pressed={settings.sound} onClick={() => set({ sound: !settings.sound })}>{settings.sound ? <Volume2 size={14} /> : <VolumeX size={14} />}{settings.sound ? 'Sound on' : 'Sound off'}</button>}
    {show('more') && more && <Pop label="More settings" width={280} face={<SlidersHorizontal size={14} />}>{() => <div className="stack" style={{ padding: 8 }}>{model.extras.map((e) => <div key={e.key} className="row between"><span className="label">{e.label}</span><Pick label={e.label} value={now.extras[e.key] ?? ''} values={e.values} {...(e.labels ? { names: e.labels } : {})} onChange={(v) => set({ extras: { ...settings.extras, [e.key]: v } })} /></div>)}{model.seed && <label className="field"><span>Seed: the same number gives a similar result</span><span className="row"><input className="input" inputMode="numeric" placeholder="Random" value={settings.seed} onChange={(e) => set({ seed: e.target.value.replace(/\D/g, '').slice(0, 9) })} /><button type="button" className="icon-btn" aria-label="Pick a number" onClick={() => set({ seed: String(Math.floor(Math.random() * 1e8)) })}><Dices size={16} /></button></span></label>}</div>}</Pop>}
  </>;
}
export function CountStepper({ draft, max = 4 }: { draft: Draft; max?: number }) { const n = draft.settings.count; return <div className="stepper" role="group" aria-label="How many"><button type="button" aria-label="Fewer" disabled={n <= 1} onClick={() => draft.set({ count: n - 1 })}><Minus size={13} /></button><span>{n}/{max}</span><button type="button" aria-label="More" disabled={n >= max} onClick={() => draft.set({ count: n + 1 })}><Plus size={13} /></button></div>; }

const REWRITE = 'You improve prompts for image and video models. Keep the idea, names and any @words exactly. Add concrete detail about subject, place, light, lens and motion where it helps. Answer with the new prompt only, at most 90 words, no quotes.';
/** A prompt box that grows, knows @elements and can ask a text model for better words. */
export function PromptBox({ draft, placeholder, rows = 2, onSend, className = '', improve = true }: { draft: Pick<Draft, 'prompt' | 'setPrompt'>; placeholder: string; rows?: number; onSend?: () => void; className?: string; improve?: boolean }) {
  const box = useRef<HTMLTextAreaElement>(null); const [busy, setBusy] = useState(false); const [find, setFind] = useState<string>(); const people = useLive(elements.items); const { prompt, setPrompt } = draft;
  useLayoutEffect(() => { const el = box.current; if (!el) return; el.style.height = 'auto'; el.style.height = `${Math.min(260, Math.max(rows * 20 + 4, el.scrollHeight))}px`; }, [prompt, rows]);
  useLive(sources);
  const connected = canChat();
  const near = find === undefined ? [] : people.filter((e) => handle(e.name).toLowerCase().includes(find.toLowerCase())).slice(0, 6);
  const [active, setActive] = useState(0); const list = useId(); const chosen = Math.min(active, near.length - 1);
  const typed = (text: string, at: number) => { setPrompt(text); setActive(0); setFind(/(?:^|\s)@([\p{L}\p{N}-]*)$/u.exec(text.slice(0, at))?.[1]); };
  const put = (name: string) => { const el = box.current; const at = el?.selectionStart ?? prompt.length; const start = prompt.slice(0, at).replace(/@[\p{L}\p{N}-]*$/u, ''); setPrompt(`${start}${start && !/\s$/.test(start) ? ' ' : ''}@${handle(name)} ${prompt.slice(at)}`); setFind(undefined); el?.focus(); };
  const key = (e: KeyboardEvent) => {
    // While an input method is composing, Enter and the arrows belong to it.
    if (e.nativeEvent.isComposing) return;
    if (near.length && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { e.preventDefault(); setActive((chosen + (e.key === 'ArrowDown' ? 1 : near.length - 1)) % near.length); return; }
    if (near.length && (e.key === 'Enter' || e.key === 'Tab') && !e.shiftKey) { e.preventDefault(); put(near[chosen]!.name); return; }
    if (e.key === 'Escape') setFind(undefined); if (e.key === 'Enter' && !e.shiftKey && onSend) { e.preventDefault(); onSend(); } };
  const better = async () => { if (!prompt.trim()) { toast('Write a few words first.'); return; } setBusy(true); try { const answer = await chat([{ role: 'system', content: REWRITE }, { role: 'user', content: prompt }]); if (answer.content.trim()) setPrompt(answer.content.trim()); else toast('The text model returned no words. Try a more specific prompt.', {bad:true}); } catch (e) { toast((e as Error).message, { bad: true }); } finally { setBusy(false); } };
  return <div className={`prompt ${className}`}>{near.length > 0 && <div className="mentions" role="listbox" aria-label="Elements" id={list}>{near.map((e, i) => <button key={e.id} id={`${list}-${i}`} type="button" role="option" aria-selected={i === chosen} className="menu-item" onMouseEnter={() => setActive(i)} onMouseDown={(ev) => { ev.preventDefault(); put(e.name); }}><AtSign size={13} />{e.name}<span className="end">{e.kind}</span></button>)}</div>}<textarea ref={box} rows={rows} aria-label="Prompt" aria-controls={near.length ? list : undefined} aria-activedescendant={near.length ? `${list}-${chosen}` : undefined} placeholder={placeholder} value={prompt} onChange={(e) => typed(e.target.value, e.target.selectionStart)} onKeyDown={key} onBlur={() => setTimeout(() => setFind(undefined), 120)} />{improve && <button type="button" className="icon-btn improve" title={connected ? 'Improve the prompt with your text model' : 'Connect a text model to improve a prompt'} aria-label={connected ? 'Improve the prompt' : 'Set up prompt improvement'} disabled={busy} onClick={() => connected ? void better() : askForSetup('text')}><WandSparkles size={15} className={busy ? 'spin' : ''} /></button>}</div>;
}
function Reference({ draft, i }: { draft: Draft; i: number }) {
  const r = draft.references[i]!; const preview = usePreview(r)!;
  return <div className="draw-pick"><span><img src={preview.url} alt={r.name} /><button type="button" aria-label={`Remove ${r.name}`} onClick={() => draft.setReferences(draft.references.filter((_, n) => n !== i))}><X size={11} /></button></span>
    <DrawMedia media={r} change={(m) => draft.setReferences(draft.references.map((a, n) => n === i ? m : a))} /></div>;
}
export function ReferenceStrip({ draft }: { draft: Draft }) {
  if (!draft.references.length) return null;
  return <div className="ref-strip">{draft.references.map((r, i) => <Reference key={r.url} draft={draft} i={i} />)}</div>;
}
export function AddReferences({ draft, label = 'Add reference pictures' }: { draft: Draft; label?: string }) { return <MediaButton accept="image" many label={label} className="chip" onPick={(m) => draft.setReferences([...draft.references, ...m])}><Plus size={15} /></MediaButton>; }
export function ElementButton({ draft }: { draft: Pick<Draft, 'prompt' | 'setPrompt'> }) { const people = useLive(elements.items); return <Pop label="Use an element" width={230} face={<AtSign size={15} />}>{(close) => <>{people.map((e) => <button key={e.id} type="button" className="menu-item" onClick={() => { draft.setPrompt(`${draft.prompt}${draft.prompt && !/\s$/.test(draft.prompt) ? ' ' : ''}@${handle(e.name)} `); close(); }}>{e.name}<span className="end">{e.kind}</span></button>)}{!people.length && <p className="dim small" style={{ padding: 10 }}>Elements are people, places and things that stay the same.</p>}<a className="menu-item" href="#/character" onClick={close}><Plus size={14} />New element</a></>}</Pop>; }
export function InputStatus({ draft }: { draft: Draft }) {
  const { conflict, alternative, unknownModel } = draft;
  useLive(sources);
  const provider = draft.model && providerById(draft.model.provider);
  const setup = provider && !isOn(provider.id);
  const hosted = draft.model?.provider === 'launcher-image';
  if (!conflict && !unknownModel && !hosted && !setup) return null;
  return <div className="input-status small" role="status">
    {setup && <button type="button" onClick={()=>askForSource('Connect '+provider.name+' to use '+draft.model!.name+'. Your draft will stay here.',provider.id)}>
      {provider.needs === 'key' ? 'Add your '+provider.name+' key · charges may apply' : 'Set up '+provider.name+' to generate'}
    </button>}
    {hosted && <span>One image from text. {draft.model?.maker} receives your prompt and may charge you. Review before sending.</span>}
    {unknownModel && <span>The requested model is unavailable. Review the selected model before generating.</span>}
    {conflict && <span>{conflict}</span>}
    {alternative && <button type="button" onClick={() => draft.choose(alternative)}>
      Switch to {alternative.name} · {providerById(alternative.provider)?.name}
    </button>}
  </div>;
}
export function GenerateButton({ draft, onClick, children = 'Generate', className = '', blocked }: { draft: Pick<Draft, 'sending'>; blocked?: string; onClick: () => void; children?: ReactNode; className?: string }) { return <button type="button" className={`generate ${className}`} disabled={draft.sending || Boolean(blocked)} title={blocked || undefined} onClick={onClick}><span>{children}</span></button>; }
/** The floating bar used by the image page and the studios. */
export function Dock({ draft, placeholder, onSend, before, extra, label }: { draft: Draft; placeholder: string; onSend: () => void; before?: ReactNode; extra?: ReactNode; label?: ReactNode }) {
  const hosted = draft.model?.provider === 'launcher-image';
  return <div className="dock"><div className="dock-main">{before}<InputStatus draft={draft} /><ReferenceStrip draft={draft} /><PromptBox draft={draft} placeholder={placeholder} improve={draft.model?.provider !== "browser-image"} onSend={onSend} /><div className="row wrap dock-chips">{!hosted && (draft.kind === 'image' || draft.model?.slots.references || draft.model?.slots.start) ? <AddReferences draft={draft} /> : null}<ElementButton draft={draft} /><ModelChip draft={draft} /><SettingChips draft={draft} />{!hosted && <CountStepper draft={draft} />}{extra}</div></div><GenerateButton draft={draft} onClick={onSend} blocked={draft.conflict}>{label ?? 'Generate'}</GenerateButton></div>;
}
