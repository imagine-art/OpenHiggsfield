import { FORMATS, isCodeTemplate, TEMPLATE_INDEX, templatesFor } from "@/lib/catalog/marketing";

export const approaches = [
  { id: "all", title: "All styles" },
  { id: "motion-hyper", title: "Product films" },
  { id: "motion-mixed", title: "Mixed media" },
  { id: "motion-2d", title: "Graphics" },
  { id: "motion-saas", title: "Typography" },
  { id: "ugc-talking", title: "Presenter" },
  { id: "tiktok", title: "Short form" },
] as const;
export type Approach = (typeof approaches)[number]["id"];

export function galleryItems(group: Approach, search: string, owner: boolean) {
  const query = search.trim().toLocaleLowerCase();
  const all = templatesFor("all", "video", owner);
  const ordered = group !== "all" ? all.filter(row => row.format === group) : all;
  return ordered.filter(row => !query || [row.name, FORMATS[row.format].name, isCodeTemplate(row) ? "Local motion" : "AI"]
    .join(" ").toLocaleLowerCase().includes(query));
}

export function campaignTemplate(id: string) {
  const item = TEMPLATE_INDEX.get(id);
  if (!item || item.ownerOnly) throw new Error("Choose one of the available layouts.");
  return item;
}
export function campaignHref(id: string) {
  return "/marketing?" + new URLSearchParams({ template: campaignTemplate(id).id });
}

export const stories = [
  { title: "The late delivery", template: "tt-unexpected-use", beats: ["A parcel arrives at midnight.", "The lights go out.", "The package lights up the room."] },
  { title: "Last one left", template: "mh-spotlight-spin", beats: ["Two hands reach for the last box.", "The shelf turns like a stage.", "A second box rolls into view."] },
  { title: "Found in the rain", template: "mh-liquid-wrap", beats: ["A silver case lies on wet pavement.", "Rain beads on the lid.", "The lid lifts to reveal the product."] },
  { title: "An unlikely test", template: "mh-drop-bounce", beats: ["A tower of boxes starts to sway.", "One tumbles through the air.", "The product lands upright on the counter."] },
] as const;

export const posters = ["ad-hero-headline", "ps-sunlit-plinth", "ad-before-after", "mh-ingredient-rain", "mh-suspended-spray"];
export const reels = ["mh-orbit-hero", "m2-prism-stage", "mm-scrapbook-flip", "mh-neon-sweep", "m2-sticker-pop"];
