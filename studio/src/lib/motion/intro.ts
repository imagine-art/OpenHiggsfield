import { entryBySlug, startRecipe } from "./kinetic-catalog";
import type { Recipe } from "./recipe";

export const MOTION_INTRO = "islands";
export const MOTION_INTRO_LINK = "/kinetic?scene=big-number&sample=" + MOTION_INTRO;

/** The preview and the editor share one definition. No external font, logo or footage. */
export function motionIntro(): Recipe {
  const base = startRecipe(entryBySlug("big-number")!);
  return {
    ...base,
    fields: { stat: "18", caption: "islands on our *route*", website: "north.example", note: "Day 03" },
    controls: { ...base.controls, look: "brand" },
    size: "16:9",
    fps: 24,
    duration: 6,
    seed: 3511,
    brand: { name: "Northline", colors: ["#146dab", "#f8c45e"], fonts: { heading: "Kinetic Geist", body: "Kinetic Inter Tight" } },
  };
}
