import { describe, expect, it } from "vitest";
import { readMarketingDraft } from "@/components/marketing/studio-draft";

const photo = "/api/files/uploads/2026-12-29/1234-ab.jpg";
const raw = {
  format: "product-standalone", templateId: "ps-sunlit-plinth", aspectRatio: "3:4", batch: 2, prompt: "Warm light",
  headline: "", cta: "", website: "", hookId: null, settingId: null, product: { images: [photo] }, avatar: null,
  reference: { ref: photo, kind: "image", preview: "blob:temporary" }, voiceSample: null,
};

describe("Marketing editor draft", () => {
  it("preserves edits and rebuilds the preview from the stored reference", () => {
    const parsed = readMarketingDraft({ ...raw, modelId: "wrong-provider" });
    expect(parsed).toEqual({ ...raw, reference: { ...raw.reference, preview: photo } });
    expect(parsed).not.toHaveProperty("modelId");
  });
  it("keeps the words if an upload was in progress or a preview references a remote site", () => {
    const result = readMarketingDraft({ ...raw, avatar: { ref: "", preview: "blob:uploading", kind: "image" }, product: { images: ["//example.org/item.png"] } });
    expect(result).toMatchObject({ prompt: raw.prompt, avatar: null, product: null });
  });
  it.each([
    { format: "__proto__" }, { templateId: "removed" }, { templateId: null, aspectRatio: "12:9" }, { batch: 9 }, { duration: 8 },
    { format: "motion-hyper", templateId: null, duration: 80 }, { format: "motion-hyper", duration: 6 },
  ])("discards stale or incompatible choices %j", (patch) => {
    expect(readMarketingDraft({ ...raw, ...patch })).toBeNull();
  });
  it("restores the duration of a video draft", () => {
    expect(readMarketingDraft({ ...raw, format: "motion-hyper", templateId: null, duration: 6 })).toMatchObject({ duration: 6 });
  });
});
