import type { ElementKind } from "@/lib/catalog/elements";

/** Editable descriptions. Anyone may start from them without bringing a reference photo. */
export interface ElementDesign {
  id: string;
  kind: Extract<ElementKind, "character" | "location" | "prop" | "style">;
  name: string;
  description: string;
  art: string;
}

export const ELEMENT_DESIGNS: readonly ElementDesign[] = [
  {
    id: "night-courier", kind: "character", name: "Night courier", art: "video",
    description: "A tiny tin courier robot with a cobalt enamel shell, a single warm circular headlamp and a satchel full of paper letters.",
  },
  {
    id: "salt-harbor", kind: "location", name: "Salt harbor", art: "cinema",
    description: "A sheltered harbor between black basalt columns. A row of narrow orange houses faces floating gardens on the still green water.",
  },
  {
    id: "weather-dial", kind: "prop", name: "Weather dial", art: "editor",
    description: "A worn brass pocket dial. Beneath its curved glass a single red needle points to small engraved pictures of clouds, rain and sunlight.",
  },
  {
    id: "midnight-print", kind: "style", name: "Midnight print", art: "image",
    description: "Indigo and apricot screen print on rough ivory stock. Bold overlapping shapes with a narrow offset between the two inks.",
  },
];

export function elementDesign(id?: string | null) {
  return ELEMENT_DESIGNS.find(design => design.id === id);
}

export function designLink(design: ElementDesign) {
  return "/elements?" + new URLSearchParams({ kind: design.kind, design: design.id, new: "1" });
}
