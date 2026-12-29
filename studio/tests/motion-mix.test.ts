import { describe, expect, it } from "vitest";
import { initialDraft } from "@/components/studio/draft";
import { EFFECTS, MOTIONS, getModel, getPreset } from "@/lib/catalog";
import { planGeneration } from "@/lib/catalog/plan";
import { handoffKey, withPreset } from "@/lib/composer";
import { fitsMix, readMotionSettings } from "@/lib/motion-mix";
import { VIDEO_STUDIO } from "@/lib/studios";

const first = "motion-dolly-in";
const second = "effect-sand-storm";
const mix = { presetId: second, strength: 0.55 };
const open = (href: string) => initialDraft(VIDEO_STUDIO, new URLSearchParams(handoffKey(new URL(href, "http://localhost").searchParams)), "open", { getModel, getPreset });

describe("motion and effect combinations", () => {
  it("preserves the prompt, frame and both strengths through a reload", () => {
    const url = withPreset("/video?image=/api/files/first.png&prompt=Rain#work", first, { presetStrength: 0.75, mix });
    expect(url).toContain("mixStrength=55#work");
    const draft = open(url);
    expect(draft).toMatchObject({ prompt: "Rain", slots: { image: { ref: "/api/files/first.png" } }, presetId: first, presetStrength: 0.75, mix });
    const one = open(withPreset(url, first));
    expect(one.mix).toBeUndefined();
    expect(one.presetStrength).toBeUndefined();
    expect(one.prompt).toBe(draft.prompt);
    expect(withPreset(url, undefined)).toBe("/video?image=%2Fapi%2Ffiles%2Ffirst.png&prompt=Rain#work");
  });

  it("applies the paired preset to the actual open model plan", () => {
    const d = open(withPreset("/video", first, { mix }));
    const request = { feature: "video", modelId: "fuobe-dop", presetId: d.presetId, inputs: { images: ["start.png"] }, prompt: "A marble sphere" };
    const get = (id: string) => {
      const found = getModel(id);
      return found && { ...found, engine: "open" as const };
    };
    const single = planGeneration(request, get, getPreset);
    const paired = planGeneration({ ...request, mix: d.mix }, get, getPreset);
    expect(paired.prompt).not.toEqual(single.prompt);
    expect(paired.prompt).toContain("A marble sphere");
    expect(paired.op).toBe(single.op);
  });

  it("leaves camera-only links usable and rejects invalid, repeated and unrelated IDs", () => {
    expect(open("/video?preset=" + first).mix).toBeUndefined();
    for (const id of ["", first, "app-relight", "effect-../../x", "https://example.invalid/"]) {
      expect(readMotionSettings(new URLSearchParams({ preset: first, mix: id }))).toEqual({});
    }
    expect(open("/video?preset=" + first + "&mix=" + second + "&mixStrength=9999&presetStrength=NaN")).toMatchObject({ mix: { presetId: second, strength: 0.6 } });
    expect(fitsMix(first, getPreset(first))).toBe(false);
    expect(fitsMix(first, getPreset("app-relight"))).toBe(false);
    expect(fitsMix(first, undefined)).toBe(false);
    expect(fitsMix(first, getPreset(second))).toBe(true);
  });

  it("offers only single-frame choices for each side, all with valid handoff IDs", () => {
    for (const group of [MOTIONS, EFFECTS]) {
      const eligible = group.filter(item => item.open && fitsMix("", item));
      expect(eligible.length).toBeGreaterThan(20);
      for (const item of eligible) {
        expect(item.inputs.some(slot => slot.key === "endImage")).toBe(false);
        const id = item.id === first ? second : first;
        const url = withPreset("/video", id, { mix: { ...mix, presetId: item.id } });
        expect(open(url).mix?.presetId).toBe(item.id);
      }
    }
  });
});
