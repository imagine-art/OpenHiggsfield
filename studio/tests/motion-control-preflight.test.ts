import { describe, expect, it } from "vitest";
import { getModel, getPreset } from "@/lib/catalog";
import { portraitShapeProblem } from "@/lib/catalog/clip-windows";
import { buildPayload } from "@/lib/catalog/payload";
import { estimateCost, planGeneration } from "@/lib/catalog/plan";
import { clipBlocker, clipFitWindow, clipOutcome } from "@/lib/composer";
import { MOTION_CONTROL_STUDIO } from "@/lib/studios";

const hosted = getModel("kling-motion-control")!;
const local = getModel("oss-wan22-animate")!;
const op = "motion-transfer";
const inputs = { images: ["face.png"], video: "dance.mp4" };
function plan(sourceDuration: number, facing: "image" | "video", width = 640) {
  return planGeneration({
    feature: "motion-control",
    modelId: hosted.id,
    inputs,
    op,
    prompt: "The character waves",
    params: { sourceDuration, sourceSize: { width, height: 480 }, extra: { character_orientation: facing } },
  }, getModel, getPreset);
}

describe("motion-control studio", () => {
  it("measures the performance video and requires one character and one clip", () => {
    expect(MOTION_CONTROL_STUDIO.clipFacts).toBe(true);
    expect(clipOutcome(op, { duration: 4, width: 640, height: 360, fps: 12 }, {}, local)).toBe("Driving video · 4 s · 640×360 · 12 fps");
    expect(clipOutcome(op, {}, {}, hosted)).toBeNull();
    expect(MOTION_CONTROL_STUDIO.slots).toMatchObject([{ accept: "image", required: true }, { accept: "video", required: true }]);
    for (const broken of [{ images: inputs.images }, { video: inputs.video }]) {
      expect(() => planGeneration({ feature: "motion-control", modelId: hosted.id, op, inputs: broken }, getModel, getPreset)).toThrow(/character image and a driving video/);
    }
  });

  it("applies the same image-facing limit to trimming, the UI and the generation plan", () => {
    expect(clipFitWindow(op, hosted, 25, "image")).toEqual({ min: 3, max: 10 });
    expect(clipFitWindow(op, hosted, 25, "video")).toEqual({ min: 3, max: 30 });
    expect(clipBlocker(op, { duration: 11 }, { extra: { character_orientation: "image" } }, hosted, undefined)).toMatch(/3–10 s/);
    expect(() => plan(2, "video")).toThrow(/3–30 s/);
    expect(() => plan(11, "image")).toThrow(/3–10 s/);
    expect(() => plan(31, "video")).toThrow(/3–30 s/);
    expect(() => plan(10, "image", 339)).toThrow(/340 px/);
    expect(plan(30, "video").op).toBe(op);
    expect(plan(10, "image", 340).op).toBe(op);
  });

  it("quotes a paid clip from its measured length and passes facing and both media references to the route", () => {
    const request = plan(9, "image");
    expect(estimateCost(hosted, request.params, 1, op)).toBeCloseTo(9 * hosted.pricing!.usd, 5);
    expect(estimateCost(hosted, { sourceDuration: 12 }, 2, op)).toBeCloseTo(24 * hosted.pricing!.usd, 5);
    expect(buildPayload(hosted.routes.find(r => r.op === op)!.map!, { ...inputs, extra: request.params.extra })).toMatchObject({
      image_url: inputs.images[0], video_url: inputs.video, character_orientation: "image",
    });
  });

  it("checks both dimensions and the shape of the selected character", () => {
    expect(portraitShapeProblem(hosted, 339, 350)).toMatch(/340 px/);
    expect(portraitShapeProblem(hosted, 340, 1050)).toMatch(/crop/);
    expect(portraitShapeProblem(hosted, 340, 850)).toBeNull();
    expect(portraitShapeProblem(hosted, 850, 340)).toBeNull();
    expect(portraitShapeProblem(local, 250, 300)).toBeNull();
  });

  it("keeps cloud-only limits off Wan Animate", () => {
    expect(clipFitWindow(op, local, 30, "image")).toBeUndefined();
    expect(clipBlocker(op, { width: 256, height: 256, duration: 35 }, {}, local, undefined)).toBeNull();
    expect(estimateCost(local, { sourceDuration: 35 }, 1, op)).toBe(0);
  });
});
