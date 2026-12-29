import { describe, expect, it } from "vitest";
import { SHORTS } from "@/lib/catalog/shorts";
import {
  CAMPAIGN_CARD_SECONDS, approvedVersions, blankCampaign, campaignClaims, campaignPhoto, campaignVersions, editCampaign,
  exportList, restoreCampaign, reviewBlocker, setCampaignLayout, toggleApproval, type Campaign,
} from "@/components/ads/campaign";

const ready: Campaign = {
  ...blankCampaign(), product: "Tide lamp", photo: "/api/files/uploads/2026-12-29/7b5122.png",
  A: "A little light for the hall", B: "Warm up your reading corner", body: "Made in brass", cta: "See the finish", checked: true,
};
const approved = ["A-1:1", "A-4:5", "A-9:16"].reduce(toggleApproval, ready);
describe("campaign approval", () => {
  it("fits the Shorts range with either one or two cards", () => {
    expect(CAMPAIGN_CARD_SECONDS).toBeGreaterThanOrEqual(SHORTS.minSeconds);
    expect(CAMPAIGN_CARD_SECONDS * 2).toBeLessThanOrEqual(SHORTS.cloudSegmentSeconds);
  });
  it("requires product, source, distinct hooks and manual confirmation", () => {
    for (const change of [{ product: " " }, { photo: "" }, { A: "" }, { B: ready.A.toUpperCase() }, { checked: false }]) {
      const draft = { ...ready, ...change };
      expect(toggleApproval(draft, "A-1:1")).toEqual(draft);
      expect(exportList({ ...draft, approved: approved.approved })).toEqual([]);
    }
    expect(reviewBlocker({ ...ready, B: "" })).toBe("");
    expect(campaignVersions({ ...ready, B: "" })).toHaveLength(3);
    expect(campaignVersions(ready)).toHaveLength(6);
    expect(toggleApproval(ready, "C-9:16")).toBe(ready);
    expect(toggleApproval(approved, "A-1:1").approved).toEqual(["A-4:5", "A-9:16"]);
  });
  it("asks the author for supporting detail before allowing flagged wording", () => {
    const claim = { ...approved, A: "Our best offer", body: "20% off · Free shipping · guaranteed" };
    expect(campaignClaims(claim)).toEqual(["20%", "Free", "guaranteed", "best"]);
    expect(reviewBlocker(claim)).toMatch(/private note/);
    expect(exportList(claim)).toEqual([]);
    expect(restoreCampaign(claim)).toMatchObject({ checked: false, approved: [] });
    expect(reviewBlocker({ ...claim, notes: "Asked the store to confirm." })).toBe("");
  });
  it.each(["photo", "A", "B", "notes", "cta", "product", "body"])("reopens the review when %s changes", (field) => {
    expect(editCampaign(approved, { [field]: "changed" })).toMatchObject({ checked: false, approved: [] });
    expect(approved.approved).toHaveLength(3);
  });
  it("keeps the copy review for colour, and only clears the changed crop for a layout edit", () => {
    expect(editCampaign(approved, { accent: "#ff0000" })).toMatchObject({ checked: true, approved: [] });
    const next = setCampaignLayout(approved, "A-4:5", "band");
    expect(next).toMatchObject({ checked: true, approved: ["A-1:1", "A-9:16"], layouts: { "A-4:5": "band" } });
    expect(setCampaignLayout(next, "A-4:5", "band")).toBe(next);
    expect(setCampaignLayout(approved, "missing", "band")).toBe(approved);
    expect(editCampaign(approved, { cta: ready.cta })).toBe(approved);
  });
  it("keeps approvals only for existing versions when reopening a draft", () => {
    expect(restoreCampaign(JSON.parse(JSON.stringify(approved)))).toEqual(approved);
    expect(restoreCampaign({ ...ready, B: "", approved: ["A-1:1", "B-4:5", "A-1:1"] })?.approved).toEqual(["A-1:1"]);
    expect(restoreCampaign({ ...ready, layouts: { "A-9:16": "unknown" } })).toBeNull();
    expect(restoreCampaign({ ...ready, checked: 1 })).toBeNull();
    expect(restoreCampaign({ ...ready, extra: 2 })).toBeNull();
    expect(restoreCampaign({ ...ready, notes: "x".repeat(481) })).toBeNull();
    expect(restoreCampaign({ ...ready, accent: "url(javascript:)" })).toBeNull();
  });
  it("limits photo paths to this studio's stored images", () => {
    expect(campaignPhoto("/api/files/outputs/2026-12-29/abcd-ef.webp")).toBe(true);
    for (const photo of ["https://example.org/photo.png", "//example.org", "blob:photo", "/api/files/uploads/../secrets.png", "/api/files/outputs/%2e%2e/secrets.png", "/api/files/uploads/test.svg", "/api/files/outputs/1.mp4", "/api/files/u/1.jpg"]) {
      expect(campaignPhoto(photo)).toBe(false);
      expect(restoreCampaign({ ...approved, photo })).toBeNull();
    }
  });
  it("exports only approved versions at all three sizes, excluding private notes and the unapproved hook", () => {
    const list = exportList({ ...approved, notes: "private" });
    expect(list.map((v) => [v.hook, v.width, v.height])).toEqual([["A", 1080, 1080], ["A", 1080, 1350], ["A", 1080, 1920]]);
    expect(approvedVersions(approved).map((v) => v.input.image)).toEqual(Array(3).fill(ready.photo));
    expect(list.map((v) => v.file)).toEqual(["hook-A-1080x1080.png", "hook-A-1080x1350.png", "hook-A-1080x1920.png"]);
    for (const text of [ready.photo, "private", ready.B]) expect(JSON.stringify(list)).not.toContain(text);
  });
});
