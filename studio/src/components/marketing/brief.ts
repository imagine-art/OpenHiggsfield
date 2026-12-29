import { FORMATS, isCodeTemplate, TEMPLATE_INDEX, visibleTemplate, type MarketingTemplate } from "@/lib/catalog/marketing";
import { campaignPhoto } from "@/components/ads/campaign";

export const BRIEF_KEY = "fuobe:kept:marketing-brief";
export const BRIEF_LENGTH = 500;
export type MarketingBrief = { created: number; template: string; prompt: string; photo: string };

export function acceptsBrief(t: MarketingTemplate, photo: string, prompt: string) {
  return (!isCodeTemplate(t) || (!photo && !prompt.trim())) && (!photo || FORMATS[t.format].product !== "none");
}

/** Only pass the public template name and a marker in the address. Keep media and copy scoped to the current viewer's tab. */
export function briefPath(brief: MarketingBrief) {
  const q = new URLSearchParams({ template: brief.template });
  if (brief.photo || brief.prompt.trim()) q.set("brief", String(brief.created));
  return "/marketing?" + q.toString();
}

export function readBrief(raw: unknown, template: string, marker: string, owner: boolean, now: number): MarketingBrief | null {
  if (!owner || !raw || typeof raw !== "object") return null;
  const { created, photo, prompt, template: id } = raw as Partial<MarketingBrief>;
  if (typeof created !== "number" || !Number.isSafeInteger(created) || marker !== String(created) || now < created || now - created > 30 * 60_000) return null;
  if (typeof photo !== "string" || (photo && !campaignPhoto(photo))) return null;
  if (typeof prompt !== "string" || prompt.length > BRIEF_LENGTH) return null;
  const t = TEMPLATE_INDEX.get(template);
  if (id !== template || !t || !visibleTemplate(t, owner) || !acceptsBrief(t, photo, prompt)) return null;
  return { created, template, prompt, photo };
}
