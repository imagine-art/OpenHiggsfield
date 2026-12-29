import { z } from "zod";
import { SHORTS } from "@/lib/catalog/shorts";
import { AD_RATIOS, type AdRatio } from "@/lib/catalog/marketing";
import { sizeFor, themeFrom, type AdLayout } from "./layout";
import type { RenderInput } from "./render";

/** Allow one card to clear the Shorts minimum, or a pair to fill the ten-second segment. */
export const CAMPAIGN_CARD_SECONDS = Math.max(SHORTS.minSeconds, 5);

/** Keep only files already in this installation. No URL imports or draft-embedded data. */
const PHOTO = /^\/api\/files\/(?:uploads|outputs)\/(?:[a-z0-9_-]+\/)*[a-z0-9_-]+(?:\.[a-z0-9_-]+)*\.(?:png|jpe?g|webp|avif|gif)$/i;
export const campaignPhoto = (url: string) => url.length <= 600 && PHOTO.test(url);
const HOOKS = ["A", "B"] as const;
type Hook = (typeof HOOKS)[number];
const versionKey = z.string().regex(/^[AB]-(?:1:1|4:5|9:16)$/);
const campaign = z.object({
  photo: z.string().refine((s) => !s || campaignPhoto(s)),
  product: z.string().max(48),
  accent: z.string().regex(/^#[0-9a-f]{6}$/i),
  body: z.string().max(110),
  cta: z.string().max(24),
  A: z.string().max(64),
  B: z.string().max(64),
  notes: z.string().max(480),
  checked: z.boolean(),
  layouts: z.record(versionKey, z.enum(["frame", "overlay", "panel", "band"])),
  approved: z.array(versionKey).max(6),
}).strict();

export type Campaign = z.infer<typeof campaign>;
export type CampaignWords = Partial<Omit<Campaign, "checked" | "approved" | "layouts">>;
export const blankCampaign = (): Campaign => ({
  product: "", photo: "", accent: "#2c6664", body: "", cta: "", A: "", B: "", notes: "", checked: false, layouts: {}, approved: [],
});

export function campaignClaims(c: Campaign): string[] {
  const words = [c.product, c.body, c.cta, c.A, c.B].join(" ");
  return [...new Set(words.match(/\d[\d,.]*(?:\s?%|x)?|\b(?:best|first|only|guarantee[d]?|always|never|fastest|cheapest|lowest|free|proven|certified|unlimited)\b/gi) ?? [])];
}

/** Keyword cues only. The user must review every claim, including ones a matcher will miss. */
export function reviewBlocker(c: Campaign): string {
  if (!campaignPhoto(c.photo)) return "Choose a product photo from this studio.";
  if (!c.product.trim()) return "Name your product.";
  if (!c.A.trim()) return "Write the first hook.";
  if (c.B.trim() && c.A.trim().toLowerCase() === c.B.trim().toLowerCase()) return "Use a different second hook or leave it empty.";
  if (campaignClaims(c).length && !c.notes.trim()) return "Add a private note about what supports these claims, or change the wording.";
  return "";
}

export type Version = { id: string; hook: Hook; ratio: AdRatio; layout: AdLayout; input: RenderInput };

export function campaignVersions(c: Campaign): Version[] {
  return HOOKS.filter((hook) => hook === "A" || c.B.trim()).flatMap((hook) => AD_RATIOS.map((ratio) => {
    const id = hook + "-" + ratio;
    const layout = c.layouts[id] ?? (ratio === "1:1" ? "overlay" : "frame");
    return {
      id, hook, ratio, layout,
      input: {
        image: c.photo || undefined, theme: themeFrom({ colors: [c.accent] }), layout, ratio,
        content: { brand: c.product.trim(), headline: c[hook].trim(), body: c.body.trim(), cta: c.cta.trim() },
      },
    };
  }));
}

export function approvedVersions(c: Campaign): Version[] {
  return c.checked && !reviewBlocker(c) ? campaignVersions(c).filter(({ id }) => c.approved.includes(id)) : [];
}

export function restoreCampaign(raw: unknown): Campaign | null {
  const result = campaign.safeParse(raw);
  if (!result.success) return null;
  const c = result.data;
  return { ...c, checked: c.checked && !reviewBlocker(c), approved: approvedVersions(c).map((v) => v.id) };
}

export function editCampaign(c: Campaign, values: CampaignWords): Campaign {
  if (Object.entries(values).every(([key, value]) => c[key as keyof CampaignWords] === value)) return c;
  // The claim review covers both headlines. Changing a shared field or either hook needs a new review.
  const checked = c.checked && Object.keys(values).every((key) => key === "accent");
  return { ...c, ...values, checked, approved: [] };
}

export function setCampaignLayout(c: Campaign, id: string, layout: AdLayout): Campaign {
  if (!campaignVersions(c).some((v) => v.id === id && v.layout !== layout)) return c;
  return { ...c, layouts: { ...c.layouts, [id]: layout }, approved: c.approved.filter((key) => key !== id) };
}

export function toggleApproval(c: Campaign, id: string): Campaign {
  if (!c.checked || reviewBlocker(c) || !campaignVersions(c).some((v) => v.id === id)) return c;
  return { ...c, approved: c.approved.includes(id) ? c.approved.filter((key) => key !== id) : [...c.approved, id] };
}

/** Only the approved copy is portable. Omit rejected hooks, storage paths and private review notes. */
export function exportList(c: Campaign) {
  return approvedVersions(c).map(({ hook, ratio, layout, input }) => {
    const { w: width, h: height } = sizeFor(ratio);
    return { hook, ratio, width, height, layout, ...input.content, file: `hook-${hook}-${width}x${height}.png` };
  });
}
