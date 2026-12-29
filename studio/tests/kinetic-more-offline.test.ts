import { expect,it,vi } from "vitest";
import { existsSync } from "node:fs";
import { KINETIC_SCENES, startRecipe } from "@/lib/motion/kinetic-catalog";
import { isKineticFamily, facesOf, faceUrl } from "@/lib/motion/type/faces";
import { initialState } from "@/lib/motion/template";
import { TEMPLATE_INDEX } from "@/lib/catalog/marketing";

vi.mock("@/lib/illustrated",()=>({ILLUSTRATED:true}));

it("ships every opening typeface and leaves personal imagery up to its creator",()=>{
  expect(KINETIC_SCENES.length).toBeGreaterThan(10);
  for (const entry of KINETIC_SCENES) {
    const recipe = startRecipe(entry);
    const editor = initialState(TEMPLATE_INDEX.get(entry.template)!);
    for (const brand of [recipe.brand,editor.brand]){
      for (const family of [brand.fonts.heading,brand.fonts.body]){
        expect(isKineticFamily(family), family).toBe(true);
        const fonts=facesOf([family]);
        expect(fonts.length).toBeGreaterThan(0);
        for (const f of fonts) expect(existsSync("public"+faceUrl(f).split("?")[0])).toBe(true);
      }
      expect(brand.logo).toBeFalsy();
    }
    expect(editor.product).toBeNull();
    expect(recipe.media?.product).toBeUndefined();
  }
});
