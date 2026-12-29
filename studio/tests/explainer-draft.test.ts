import { describe, expect, it } from "vitest";
import { explainerVoiceError, readExplainerDraft } from "@/components/explainer/draft";
import { EXPLAINER_STYLE_IDS } from "@/lib/catalog/faceless";

const draft = {
  duration: "manual", manual: "25", review: true, styleId: EXPLAINER_STYLE_IDS[0],
  aspect: "9:16", animation: "frames", subtitles: true, music: false,
};
describe("Explainer form settings", () => {
  it("restores appearance and review, excluding documents, voice samples and provider choices", () => {
    expect(readExplainerDraft({ ...draft, sources: ["private"], voice: { url: "/media" }, engine: "cloud" })).toEqual(draft);
  });
  it("leaves partial lengths for form validation and rejects invalid options", () => {
    expect(readExplainerDraft({ ...draft, manual: "1" })?.manual).toBe("1");
    for (const bad of [{ duration: "555" }, { manual: "1e3" }, { review: "true" }, { aspect: "1:1" }, { styleId: "absent" }, { animation: "slow" }]) {
      expect(readExplainerDraft({ ...draft, ...bad })).toBeNull();
    }
  });
});

describe("Explainer script review and narration", () => {
  const open = { engine: "open", voice: null } as const;
  const blocked = { demo: false, error: "Choose a narrator" };

  it("allows review with no voice, including after restoring a review draft", () => {
    expect(explainerVoiceError(true, open)).toBeUndefined();
    const restored = readExplainerDraft({ ...draft, voice: { kind: "sample", url: "/old" } });
    expect(explainerVoiceError(restored!.review, open, blocked)).toBeUndefined();
  });

  it("requires a sample again when review is turned off, even before the estimate arrives", () => {
    expect(explainerVoiceError(false, open, blocked)).toBe(blocked.error);
    expect(explainerVoiceError(false, open)).toMatch(/narrator/);
    expect(explainerVoiceError(false, open, { demo: false })).toMatch(/narrator/);
    expect(explainerVoiceError(false, { ...open, voice: { kind: "preset", id: "cloud" } }, blocked)).toBe(blocked.error);
  });

  it("allows a sampled voice, a cloud preset and a confirmed demo without hiding demo errors", () => {
    expect(explainerVoiceError(false, { ...open, voice: { kind: "sample", url: "/sample.wav" } })).toBeUndefined();
    expect(explainerVoiceError(false, { engine: "cloud", voice: { kind: "preset", id: "cloud" } })).toBeUndefined();
    expect(explainerVoiceError(false, open, { demo: true })).toBeUndefined();
    expect(explainerVoiceError(false, open, { ...blocked, demo: true })).toBe(blocked.error);
  });
});
