import { describe, expect, it } from "vitest";
import { initialDraft } from "@/components/studio/draft";
import { APP_DESTINATIONS, appDestination, openApp } from "@/lib/app-destinations";
import { APPS, getModel, getPreset } from "@/lib/catalog";
import { appStudio } from "@/lib/studios";

const slugs = ["ai-headshot-generator", "ai-stylist", "angles", "character-swap", "color-grading", "expand-image", "face-swap", "image-background-remover", "meme-generator", "outfit-swap", "recast", "relight", "skin-enhancer", "transitions", "video-background-remover"];
const caption = "Blue sky & 3% chance of rain?";
describe("Short app addresses", () => {
  it("maps each introduction once without shadowing the existing editors", () => {
    expect(APP_DESTINATIONS.map((item) => item.slug).sort()).toEqual(slugs);
    expect(new Set(APP_DESTINATIONS.map((item) => item.id)).size).toBe(slugs.length);
    for (const p of APPS) expect(appDestination(p.id)).toBeUndefined();
    expect(appDestination("__proto__")).toBeUndefined();
    expect(appDestination("missing")).toBeUndefined();
  });

  it.each(slugs)("opens %s on the right editor with the chosen media and no automatic run", (slug) => {
    const intro = appDestination(slug)!;
    const p = getPreset(intro.id)!;
    expect(p.type).toBe("app");
    expect(p.inputs.some((slot) => slot.accept === (intro.media ?? "image"))).toBe(true);
    const source = "/api/files/uploads/2026-12-22/qx7_r1t0-P." + (intro.media === "video" ? "mp4" : "png");
    expect(openApp(intro)).toBe("/apps/" + intro.id);
    const href = new URL(openApp(intro, source, caption)!, "http://localhost");
    expect(href.pathname).toBe("/apps/" + intro.id);
    expect([...href.searchParams.keys()]).toEqual([intro.media ?? "image", ...(slug === "meme-generator" ? ["prompt"] : [])]);
    const draft = initialDraft(appStudio(p), href.searchParams, "open", { getPreset, getModel });
    expect(draft.presetId).toBe(p.id);
    expect(Object.values(draft.slots).map((s) => s?.ref)).toEqual([source]);
    expect(draft.prompt).toBe(slug === "meme-generator" ? caption : "");
    expect(getModel(draft.modelId)).toBeDefined();
  });

  it("keeps arbitrary URLs, held placeholders and traversals out of a library handoff", () => {
    for (const bad of ["https://example.invalid/a.jpg", "/api/files/other/1/x.jpg", "/api/files/uploads/../x.jpg", "/api/files/uploads/1/x.jpg?a=1", "blob:x", "held:1"]) {
      expect(openApp(APP_DESTINATIONS[0], bad)).toBeNull();
    }
    expect(openApp(APP_DESTINATIONS[0], "/api/files/outputs/2026-12-22/our_image.png")).toContain("?image=");
  });
});
