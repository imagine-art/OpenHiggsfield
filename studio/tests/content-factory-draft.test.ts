import { describe, expect, it } from "vitest";
import { ANIMATION_STYLES, PRESETS } from "@/lib/catalog/content-factory";
import { GENRES } from "@/lib/catalog/faceless";
import { CF_START, CONTENT_FACTORY_DRAFT_KEY, DEFAULT_PRESET, parseContentFactoryDraft, SERIES_REFERENCE_KEY, seriesReference } from "@/lib/content-factory-draft";
import { PERSON_LOCAL_PREFIXES, PERSON_SESSION_PREFIXES } from "@/lib/viewer-storage";

describe("Content Factory draft recovery", () => {
  it("scopes the reference and settings to the viewer", () => {
    expect(PERSON_LOCAL_PREFIXES.some((prefix) => SERIES_REFERENCE_KEY.startsWith(prefix))).toBe(true);
    expect(PERSON_SESSION_PREFIXES.some((prefix) => CONTENT_FACTORY_DRAFT_KEY.startsWith(prefix))).toBe(true);
  });

  it("keeps every selectable style with the episode settings", () => {
    for (const { id: presetId } of PRESETS) {
      for (const { id: animation } of ANIMATION_STYLES) {
        for (const { id: genre } of GENRES) {
          const draft = { presetId, animation, genre, prompt: "A lighthouse keeper", seriesId: "cf_R2-z3", length: 120, episodes: 2, review: true, aspect: "16:9" };
          expect(parseContentFactoryDraft(draft)).toEqual(draft);
        }
      }
    }
  });

  it("keeps creative changes even with no topic and ignores the initial values", () => {
    const initial = { ...CF_START, presetId: DEFAULT_PRESET, prompt: "", review: false, animation: "fully-animated", aspect: "9:16", genre: "storytelling" };
    expect(parseContentFactoryDraft(initial)).toBeNull();
    for (const change of [{ aspect: "16:9" }, { review: true }, { presetId: "tiny-worlds" }]) {
      expect(parseContentFactoryDraft({ ...initial, ...change })).toEqual({ ...initial, ...change });
    }
  });

  it("rejects arbitrary paths, hidden engine choices and unknown settings", () => {
    for (const bad of [null, 42, {}, "", "..", "a?draft=1", "a/b", "a%2Fb", "a".repeat(101)]) {
      expect(seriesReference(bad)).toBeNull();
      expect(parseContentFactoryDraft({ prompt: "Keep me", seriesId: bad, animation: "unsupported", review: "yes", genre: -4, presetId: "unknown", aspect: "1:1", engine: "cloud", voice: {} })).toEqual({ prompt: "Keep me", ...CF_START });
    }
  });
});
