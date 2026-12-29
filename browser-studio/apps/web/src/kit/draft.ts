import type { Creation, GenerateRequest, MediaKind, ModelSpec } from '@openhiggsfield/contracts';
import { elements, guidedPrompt } from '@openhiggsfield/studio-core';
import { useEffect, useMemo, useState } from 'react';
import { mediaConflict, pixelArt, browserSpeech, turbo, wan } from '@openhiggsfield/providers';
import { toast } from '@openhiggsfield/ui';
import { useKept, useLive } from './live.ts';
import { input, type Media } from './media.ts';
import { describeElements, elementPictures, mentioned } from './mentions.ts';
import { describe, isOn, modelLists, modelsOf, run, runBatch, suggestedModel } from './studio.ts';
import { sources } from '@openhiggsfield/studio-core';

type SlotName = 'start' | 'end' | 'video' | 'audio';
interface Settings { aspect: string; resolution: string; duration: string; voice: string; sound: boolean; seed: string; count: number; extras: Record<string, string> }
const FIRST: Settings = { aspect: '16:9', resolution: '', duration: '5', voice: '', sound: true, seed: '', count: 1, extras: {} };
/** The value the user wanted, or the closest thing this model offers. */
export const settle = (want: string, c: { values: string[]; initial?: string } | undefined) => { if (!c) return ''; if (c.values.includes(want)) return want; const n = Number(want); if (want && Number.isFinite(n) && c.values.every((v) => Number.isFinite(Number(v)))) return c.values.reduce((a, b) => (Math.abs(Number(b) - n) < Math.abs(Number(a) - n) ? b : a)); return c.initial ?? c.values[0] ?? ''; };

export interface DraftOptions { initial?: Partial<Settings>; mode?: 'frames' | 'references'; kind: MediaKind; /** Which page this is, for the library. */ from: string; prompt?: string; model?: string; filter?: (m: ModelSpec) => boolean }
/** Everything a form needs to make one kind of thing. */
export function useDraft({ initial, mode, kind, from, prompt: firstPrompt = '', model: firstModel, filter }: DraftOptions) {
  const lists = useLive(modelLists); const on = useLive(sources); const [prompt, setPrompt] = useState(firstPrompt); const [chosen, setChosen] = useKept(`model.${from.split('/')[0]}.${kind}`, ''); const [asked, setAsked] = useState(firstModel);
  const [saved, setSettings] = useKept<Settings>(`settings.${kind}`, FIRST);
  // Linked settings are a preview. They must never overwrite saved preferences on navigation.
  const [overrides, setOverrides] = useState(initial);
  const settings = { ...saved, ...overrides }; const [references, setReferences] = useState<Media[]>([]); const [slots, setSlots] = useState<Partial<Record<SlotName, Media>>>({}); const [sending, setSending] = useState(false);
  const models = useMemo(() => modelsOf(kind, lists).filter((m) => !filter || filter(m)), [kind, lists, on, filter]);
  const key = (m: ModelSpec) => `${m.provider}/${m.id}`; const model = models.find((m) => asked && (key(m) === asked || m.id === asked)) ?? models.find((m) => key(m) === chosen) ?? models[0];
  useEffect(() => { if (model?.partial) void describe(model).catch((e) => toast((e as Error).message, { bad: true })); }, [model]);
  const now = { aspect: settle(settings.aspect, model?.aspect), resolution: settle(settings.resolution, model?.resolution), duration: settle(settings.duration, model?.duration), voice: settle(settings.voice, model?.voice), extras: Object.fromEntries((model?.extras ?? []).map((e) => [e.key, settle(settings.extras?.[e.key] ?? '', e)])) };
  const people = useLive(elements.items);
  // When a model changes, keep the occupied fields visible and check their capacity.
  // When both sets exist, only the explicitly selected mode may send its files.
  const hasFrames = !!(slots.start || slots.end);
  const frames = mode && (hasFrames ? !references.length || mode === 'frames' :
    !references.length && (!model?.slots.references || (mode === 'frames' && !!(model.slots.start || model.slots.end))));
  const refs = frames ? [] : references;
  const start = frames === false ? undefined : slots.start;
  const end = frames === false ? undefined : slots.end;
  const attachments = { ...slots, start, end, references: refs };
  const conflict = model && mediaConflict(model, attachments);
  const alternative = conflict ? suggestedModel(models.filter((m) => !m.partial && !mediaConflict(m, attachments))) : undefined;
  // Automatic selection is opt-in and never chooses paid or manual models.
  const automatic = () => {
    const compatible = (m:ModelSpec) => !m.partial && isOn(m.provider) && !mediaConflict(m,attachments);
    return models.find(m=>m.provider==='device'&&(m.id===turbo||m.id===wan.id)&&compatible(m))
      ?? models.find(m=>(m.provider===pixelArt.provider||m.provider===browserSpeech.provider)&&compatible(m));
  };
  function request(text: string, more: Partial<GenerateRequest> = {}): GenerateRequest | undefined {
    if (!model) return undefined; const seed = settings.seed.trim() ? Number(settings.seed) : undefined;
    return { model, prompt: guidedPrompt(text, [start?.drawing, end?.drawing, ...refs.map((r) => r.drawing)]), ...(model.aspect ? { aspect: now.aspect } : {}), ...(model.resolution ? { resolution: now.resolution } : {}), ...(model.duration ? { duration: now.duration } : {}), ...(model.voice ? { voice: now.voice } : {}), ...(model.sound ? { sound: settings.sound } : {}), ...(model.seed && Number.isInteger(seed) ? { seed: seed! } : {}), extras: now.extras,
      ...(start ? { start: input(start)! } : {}), ...(end ? { end: input(end)! } : {}), ...(slots.video ? { video: input(slots.video)! } : {}), ...(slots.audio ? { audio: input(slots.audio)! } : {}), ...(refs.length ? { references: refs.map((r) => input(r)!) } : {}), ...more };
  }
  /** Sends the form as it is now. `text` replaces the prompt. */
  async function send(text = prompt, more: Partial<GenerateRequest> = {}, label = from): Promise<Creation[]> {
    if (sending) return []; if (conflict) { toast(conflict, { bad: true }); return []; } if (!model) { toast('No model fits this yet. Connect a source first.', { bad: true }); return []; } setSending(true);
    try {
      const used = mentioned(text, people); const room = Math.max(0, (model.slots.references?.max ?? (model.slots.start && !start && !more.start ? 1 : 0)) - (more.references?.length ?? refs.length)); const pictures = await elementPictures(used, room); const full = request(describeElements(text, used), more); if (!full) return [];
      if (pictures.length) full.references = [...(full.references ?? []), ...pictures];
      const count = model.provider === 'launcher-image' ? 1 : settings.count;
      const jobs = count === 1 ? [run(full,label)].filter((job):job is Promise<Creation> => !!job) : runBatch(full,label,count);
      setSending(false); return await Promise.all(jobs);
    } finally { setSending(false); }
  }
  return {
    kind, from, frames, prompt, setPrompt, models, model, conflict, alternative, automatic,
    unknownModel: asked && model && asked !== model.id && asked !== key(model) ? asked : undefined,
    choose: (m: ModelSpec) => { setAsked(undefined); setChosen(key(m)); }, now, settings, set: (patch: Partial<Settings>) => {
      setOverrides((current) => {
        const next = { ...current };
        for (const k of Object.keys(patch) as (keyof Settings)[]) delete next[k];
        return next;
      });
      setSettings((s) => ({ ...s, ...patch }));
    }, references, setReferences, slots, setSlot: (name: SlotName, media: Media | undefined) => setSlots((s) => { const next = { ...s }; if (media) next[name] = media; else delete next[name]; return next; }), sending, request, send,
  };
}
export type Draft = ReturnType<typeof useDraft>;
