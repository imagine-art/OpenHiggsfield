import { describe, it, expect } from "vitest";
import { CLOUD_MODELS } from "@/lib/catalog/cloud-models.generated";
import { modelPages, findModelPage, localChoice, modelPath, modelVersions } from "@/components/launch/model-pages";
import { toolFor } from "@/components/launch/tools";

describe("model introductions", () => {
  it("gives each model a unique entry, rejecting unknown routes", () => {
    expect(new Set(modelPages.map(p => p.slug)).size).toBe(28);
    expect(modelVersions).toHaveLength(modelPages.filter(p=>p.slug.includes("/")).length);
    for (const {slug,version} of modelVersions) expect(findModelPage(slug+"/"+version)).toBeDefined();
    for (const slug of ["", "toString", "wan/nothing", "evil/../../image"]) expect(findModelPage(slug)).toBeUndefined();
  });
  for (const page of modelPages) it(page.slug + " uses an explicit local or compatible hosted model", () => {
    expect(toolFor(page.slug)).toBeUndefined();
    expect(findModelPage(page.slug)).toBe(page);
    for (const cloud of [false,true]) {
      if (cloud && !page.model) {
        expect(page.missing).toBeTruthy();
        expect(()=>modelPath(page,"hello",true)).toThrow("available");
        continue;
      }
      const prompt = "  a new idea & model=wrong#test  ";
      const url = new URL(modelPath(page,prompt,cloud),"http://localhost");
      expect(url.pathname).toBe("/"+page.mode);
      expect(url.searchParams.get("prompt")).toBe(prompt.trim());
      expect(url.searchParams.getAll("model")).toEqual([cloud ? page.model : localChoice(page.mode).id]);
      if (cloud) {
        const model = CLOUD_MODELS.find(m=>m.id===page.model);
        expect(model?.name).toBe(page.cloudName);
        const op = page.mode === "video" ? "t2v" : page.mode==="edit" ? "edit" : "t2i";
        expect(model?.routes.some(r=>r.op===op)).toBe(true);
      }
    }
    expect(new URL(modelPath(page,"",false),"http://localhost").searchParams.get("prompt")).toBe(page.sample);
    expect(()=>modelPath(page,"X".repeat(1501),false)).toThrow("1500");
  });
});
