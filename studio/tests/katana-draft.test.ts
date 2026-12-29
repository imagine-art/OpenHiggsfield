import { describe, expect, it } from "vitest";
import { readKatanaDraft, storedAttachment, type KatanaDraft } from "@/components/katana/draft";

const video = { ref: "/api/files/uploads/edit.mp4", name: "Edit" };
const picture = { ref: "/api/files/uploads/orbit.png", name: "Orbit" };
const saved: KatanaDraft = {
  reference: video,
  photos: [picture], mode: "scenes", length: 4, instructions: "Keep the yellow disc.", cuts: [4],
  modelId: "oss-wan22-fun-control", keepAudio: false,
};
describe("Shot remake drafts", () => {
  it("restores scene boundaries, instructions, source, subject, model and audio", () => {
    expect(readKatanaDraft(saved)).toEqual(saved);
    expect(readKatanaDraft({ ...saved, cuts: null })?.mode).toBe("fixed");
    expect(readKatanaDraft({ ...saved, modelId: "no-longer-shown" })?.modelId).toBeUndefined();
  });
  it("keeps transient URLs and browser previews out of saved attachments", () => {
    const slot = { ...video, id: "old", preview: "blob:temporary", kind: "video" as const };
    expect(storedAttachment(slot)).toEqual(video);
    expect(storedAttachment({ ...slot, uploading: true })).toBeNull();
    expect(storedAttachment({ ...slot, held: "pending" })).toBeNull();
    for (const ref of ["blob:local", "https://outside.invalid/x", "/api/files/../private", video.ref + "?key=x"]) {
      expect(readKatanaDraft({ ...saved, reference: { ref } })).toBeNull();
      expect(readKatanaDraft({ ...saved, photos: [{ ref }] })).toBeNull();
    }
  });
  it("rejects unsorted cuts, missing references and oversized plans", () => {
    for (const patch of [{ cuts: [8, 4] }, { cuts: [3, 3] }, { cuts: [NaN] }, { cuts: [31] }, { reference: null },
      { instructions: "x".repeat(2001) }, { photos: Array(6).fill(picture) }, { length: 31 }]) {
      expect(readKatanaDraft({ ...saved, ...patch })).toBeNull();
    }
  });
});
