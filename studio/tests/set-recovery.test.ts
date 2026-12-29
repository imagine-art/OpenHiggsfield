import { describe, expect, it } from "vitest";
import { restoreShoot } from "@/components/fashion/draft";
import { readSetDraft, PHOTO_DRAFT } from "@/components/photodump/draft";
import { DEFAULT_ASPECT, FASHION, FASHION_START, PACKS } from "@/lib/catalog/packs";
import { claimForPage, currentDraftScope, forgetPerson, PERSON_LOCAL_PREFIXES, PERSON_SESSION_PREFIXES } from "@/lib/viewer-storage";

describe("recovering local photo and fashion shoots", () => {
  const base = "/api/files/uploads/city.png";
  const outfit = "/api/files/generations/green.png";
  const templateId = FASHION[0].id;
  const packId = PACKS[0].id;
  const ready = {
    step: "photoset", templateId, elementId: "model-1", baseIds: ["g1"], base,
    garment: { url: base, uploading: false }, outfitIds: ["o2"], outfit, photosetBatch: "last-1",
  };
  it("retains the selected template, outfit references, picks and results", () => {
    expect(restoreShoot(ready)).toEqual(ready);
    expect(restoreShoot({ ...ready, step: "character" })).toEqual({ ...ready, step: "character" });
    expect(restoreShoot({ ...ready, step: "clothing", garment: { url: "", uploading: true } }).garment).toBeUndefined();
  });
  it("does not leave a wizard stranded on an unreachable step", () => {
    expect(restoreShoot({ templateId: "gone" })).toEqual(FASHION_START);
    expect(restoreShoot({ ...ready, baseIds: false })).toMatchObject({ step: "character", baseIds: [], outfitIds: [] });
    expect(restoreShoot({ ...ready, base: "https://example.invalid/a.png" }).step).toBe("generation");
    expect(restoreShoot({ ...ready, outfit: "blob:revoked" }).step).toBe("clothing");
    expect(restoreShoot({ ...ready, photosetBatch: [] }).step).toBe("clothing");
    expect(restoreShoot({ ...ready, step: 19 }).step).toBe("template");
  });
  it("recovers photo pack selection, crops and completed uploads without external URLs", () => {
    const data = { tab: "mine", packId, step: 1, aspect: "1:1", selfie: base, subject: "selfie", query: "rain" };
    expect(readSetDraft(data)).toMatchObject(data);
    expect(readSetDraft({ ...data, step: 2, batchId: "out-1" })).toMatchObject({ step: 2, batchId: "out-1" });
    expect(readSetDraft({ step: 1, aspect: "11:0", tab: false })).toMatchObject({ step: 0, aspect: DEFAULT_ASPECT, tab: "all" });
    for (const selfie of ["data:image/x", "blob:x", "//example.invalid/p", "/api/files/../secrets", base + "?q=x", 1]) {
      expect(readSetDraft({ selfie })?.selfie).toBeUndefined();
    }
  });
  it("clears drafts when a different person takes over, including private-browsing fallback state", () => {
    expect(PERSON_LOCAL_PREFIXES.some(k => "fuobe.fashion".startsWith(k))).toBe(true);
    expect(PERSON_SESSION_PREFIXES.some(k => PHOTO_DRAFT.startsWith(k))).toBe(true);
    claimForPage("a");
    const a = currentDraftScope();
    claimForPage("a");
    expect(currentDraftScope()).toBe(a);
    claimForPage("b");
    expect(currentDraftScope()).not.toBe(a);
    const b = currentDraftScope();
    forgetPerson();
    expect(currentDraftScope()).not.toBe(b);
  });
});
