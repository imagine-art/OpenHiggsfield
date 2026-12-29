import { it, expect } from "vitest";
import { normalizeKinetic } from "@/lib/motion/kinetic-catalog";
import { motionIntro, MOTION_INTRO_LINK } from "@/lib/motion/intro";
import { recipeKey } from "@/lib/motion/recipe";

it("opens the same motion design on the page, in the editor and from a saved recipe", () => {
  const recipe = motionIntro();
  const normalized = normalizeKinetic(JSON.parse(JSON.stringify(recipe)));
  expect(normalized?.entry.slug).toBe(new URL(MOTION_INTRO_LINK, "http://localhost").searchParams.get("scene"));
  expect(recipeKey(normalized!.recipe)).toBe(recipeKey(recipe));
  expect(JSON.stringify(recipe)).not.toMatch(/previews|samples|https?:|\/api\/files/);
  expect(recipe.brand.name).toBe("Northline");
  expect(recipe.fps * recipe.duration).toBe(144);
});
