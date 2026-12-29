import { describe, expect, it } from "vitest";
import { ownGpuRun } from "@/lib/guest-access";
import { filmFrames, frameTakes, moveFrame, preferredTake, retakeFrame } from "@/lib/storyboard-takes";
import { parseStoryboardDraft } from "@/lib/storyboard-draft";
import { planStoryboard } from "@/lib/catalog/storyboard";
import type { Generation } from "@/lib/catalog/types";

const reference = "/api/files/uploads/lamp.png";
const board = (engine: "open" | "cloud" = "open") =>
  planStoryboard({ engine, references: [reference], scenes: ["A beacon", "Waves", "Safe passage"], batchTitle: "The crossing" })
    .map((request, i) => ({
      id: "card-" + i, batchId: "harbor", status: "succeeded", createdAt: i + 1,
      request, outputs: [{ url: "/api/files/take-" + i + ".png" }],
    } as Generation));

describe("Storyboard production", () => {
  it("keeps only stored assets for the current person's draft", () => {
    expect(parseStoryboardDraft({ references: ["blob:preview", "https://example.org/x.png", reference, "/api/files/../a"] })?.references).toEqual([reference]);
    expect(parseStoryboardDraft({ references: ["/api/files/a?private=1", "/api/files/%2f"] })).toBeNull();
  });
  it("keeps several versions of one scene and honors the chosen film order", () => {
    const [a, b, c] = board();
    const d = { ...b, id: "later", createdAt: 100 };
    const all = [a, b, c, d];
    expect(frameTakes(all).length).toBe(3);
    expect(preferredTake([d, b], b.id)).toBe(b);
    expect(filmFrames(all)).toEqual([a, d, c]);
    expect(filmFrames(all, [c.id, b.id])).toEqual([c, b]);
    expect(moveFrame(all, 1, 2)).toEqual([a, c, b, d]);
    expect(moveFrame(all, -1, 0)).toBe(all);
    expect(() => filmFrames(all, [a.id, "unknown"])).toThrow(/available/);
    expect(() => filmFrames(all, [d.id, b.id])).toThrow(/one take/);
  });
  it.each(["failed", "canceled"] as const)("retains a good frame after a %s retake and refuses unfinished dependencies", (status) => {
    const [a, b] = board();
    const retry = { ...b, status };
    expect(preferredTake([retry, b])).toBe(b);
    expect(retakeFrame(retry, a).after).toBe(a.id);
    expect(() => retakeFrame(b, { ...a, status })).toThrow(/previous/);
    expect(() => retakeFrame(b, { ...a, batchId: "other" })).toThrow(/previous/);
    expect(() => retakeFrame({ ...a, status: "running" })).toThrow(/finish/);
  });
  it.each(["open", "cloud"] as const)("rebuilds only one %s frame with its previous take, original cast reference and no payment state", (engine) => {
    const [a, b] = board(engine);
    const images = b.request.chainFrom === "first" ? [a.outputs[0].url, reference] : [reference, a.outputs[0].url];
    const stored = { ...b, request: { ...b.request, account: "other", hold: "old", charge: "sent", chainFilled: true, inputs: { images } } };
    const result = retakeFrame(stored, a);
    expect(result.request.inputs?.images).toEqual([reference]);
    expect(result.after).toEqual(a.id);
    expect(result.request.batchTitle).toBe("The crossing");
    expect(result.request.prompt).toBe(b.request.prompt);
    expect(result.request.account).toBeUndefined();
    expect(result.request.charge).toBeUndefined();
    expect(result.request.hold).toBeUndefined();
    expect(result.request.chainFilled).toBeUndefined();
    expect(images.length).toBe(2);
    expect(retakeFrame(b, a).request.inputs?.images).toEqual([reference]);
    expect(retakeFrame(a).after).toBeUndefined();
  });
  it("classifies only a board's exact POST retake as an account tool run", () => {
    expect(ownGpuRun("POST", "/api/storyboards/harbor/retakes")).toBe(true);
    expect(ownGpuRun("GET", "/api/storyboards/harbor/retakes")).toBe(false);
    expect(ownGpuRun("POST", "/api/storyboards/a/b/retakes")).toBe(false);
  });
});
