"use client";

import { useSearchParams } from "next/navigation";
import { z } from "zod";
import { campaignPhoto } from "@/components/ads/campaign";
import { FORMATS, MAX_PROMPT, TEMPLATE_INDEX, isCodeTemplate, type FormatId } from "@/lib/catalog/marketing";
import { useKeptDraft } from "@/lib/kept-draft";
import type { Draft } from "./marketing-studio";

const id = z.string().regex(/^[a-zA-Z0-9_.-]{1,160}$/);
const image = z.string().max(600).refine(campaignPhoto);
const picture = z.object({ kind: z.literal("image"), ref: image }).transform(({ ref, kind }) => ({ kind, ref, preview: ref }));
const audio = z.string().max(600).regex(/^\/api\/files\/(?:uploads|outputs)\/(?:[a-z0-9_-]+\/)*[a-z0-9_-]+(?:\.[a-z0-9_-]+)*\.(?:wav|mp3|ogg|flac|m4a|webm)$/i);
const voice = z.object({ kind: z.literal("audio"), ref: audio }).transform(({ ref, kind }) => ({ kind, ref, preview: ref }));
const shape = z.object({
  format: z.string().refine((f) => Object.hasOwn(FORMATS, f)),
  templateId: id.nullable(),
  prompt: z.string().max(MAX_PROMPT),
  headline: z.string().max(140),
  cta: z.string().max(40),
  website: z.string().max(300),
  aspectRatio: z.string(),
  batch: z.number().int().positive(),
  duration: z.number().int().positive().optional(),
  drawnWords: z.boolean().optional(),
  hookId: id.nullable(),
  settingId: id.nullable(),
  product: z.object({ name: z.string().max(255).optional(), productId: id.optional(), images: z.array(image).max(40) }).nullable().catch(null),
  avatar: picture.nullable().catch(null),
  reference: picture.nullable().catch(null),
  voice: z.string().max(200).optional(),
  voiceSample: voice.nullable().catch(null),
});

/** Re-resolve the model on this installation. Never restore temporary or external previews. */
export function readMarketingDraft(raw: unknown): Draft | null {
  const parsed = shape.safeParse(raw);
  if (!parsed.success) return null;
  const d = parsed.data;
  const format = d.format as FormatId;
  const f = FORMATS[format];
  if (d.templateId) {
    const template = TEMPLATE_INDEX.get(d.templateId);
    if (!template || template.format !== format || isCodeTemplate(template)) return null;
  }
  if (!f.aspectRatios.includes(d.aspectRatio) || d.batch > f.batch) return null;
  if (f.durations ? !d.duration || d.duration < f.durations.min || d.duration > f.durations.max : d.duration !== undefined) return null;
  return { ...d, format };
}

type Props = { draft: Draft; restore: (value: Draft) => void };
function Memory({ draft, restore }: Props) {
  useKeptDraft("fuobe:draft:marketing", readMarketingDraft(draft), readMarketingDraft, (next) => {
    if (next) restore(next);
  }, (value) => value === null);
  return null;
}

export function MarketingMemory(props: Props) {
  const params = useSearchParams();
  // An explicit handoff has its own expiry and inputs. Do not mix it into the general draft.
  if (["brief", "template", "product"].some((key) => params.has(key))) return null;
  return <Memory {...props}/>;
}
