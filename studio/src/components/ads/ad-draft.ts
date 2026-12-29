import { z } from "zod";
import { MAX_ADS_PER_PRODUCT, MAX_PRODUCTS_PER_RUN, MULTIPLIER } from "@/lib/catalog/marketing";
import { campaignPhoto } from "./campaign";

const id = z.string().regex(/^[a-zA-Z0-9_-]{1,160}$/);
const batch = z.object({
  picks: z.array(id).max(MAX_PRODUCTS_PER_RUN),
  counts: z.record(id, z.number().int().min(1).max(MAX_ADS_PER_PRODUCT)),
  drawn: z.boolean(),
});

/** Resolve saved product keys against this brand again, including after a deletion. */
export function readBatch(value: unknown, products: { id: string }[]) {
  const parsed = batch.safeParse(value);
  if (!parsed.success) return null;
  const { picks, counts, drawn } = parsed.data;
  const allowed = new Set(products.map((p) => p.id));
  return {
    picks: [...new Set(picks)].filter((key) => allowed.has(key)),
    counts: Object.fromEntries(Object.entries(counts).filter(([key]) => allowed.has(key))),
    drawn,
  };
}

const video = z.string().max(600).regex(/^\/api\/files\/(?:uploads|outputs)\/(?:[a-z0-9_-]+\/)*[a-z0-9_-]+(?:\.[a-z0-9_-]+)*\.(?:mp4|mov|webm|m4v|mkv)$/i);
const text = z.string().max(MULTIPLIER.maxChars);
const cut = z.object({ start: z.number().nonnegative(), end: z.number().positive() })
  .refine((range) => range.end > range.start && range.end - range.start <= MULTIPLIER.maxSeconds + 0.05);
const edit = z.object({
  reference: video.nullable().catch(null),
  range: cut.nullable().catch(null),
  images: z.array(z.string().refine(campaignPhoto)).max(MULTIPLIER.maxImages).catch([]),
  prompt: text,
  hookOn: z.boolean(),
  hook: text,
  ctaOn: z.boolean(),
  cta: text,
  quality: z.enum(MULTIPLIER.qualities),
  versions: z.number().int().min(1).max(4),
});

/** Only saved local files can be loaded again. Duration is read from the clip when it reopens. */
export function readMultiplier(value: unknown) {
  const parsed = edit.safeParse(value);
  if (!parsed.success) return null;
  const data = parsed.data;
  return { ...data, range: data.reference ? data.range : null };
}
