import { describe, expect, it } from "vitest";
import type { Generation } from "@/lib/catalog/types";
import { NEUTRAL, savedGrade } from "@/lib/grade";
import { outputActions } from "@/lib/output-actions";

function gradeRun(kind: "image" | "video", grade: unknown = { exposure: 16 }, original = "/api/files/uploads/original.png") {
  const inputs = kind === "video" ? { video: original } : { images: [original] };
  return {
    id: "my-grade_1", feature: "grade", modelId: "local-color-grade", op: "grade", status: "succeeded", kind,
    request: { modelId: "local-color-grade", feature: "grade", op: "grade", inputs, params: { extra: { grade } } }, outputs: [{ kind, url: "/api/files/uploads/render" }],
  } as unknown as Generation;
}

describe("editing a saved grade", () => {
  it.each(["image", "video"] as const)("reopens the original %s and fills missing controls with defaults", (kind) => {
    const g = gradeRun(kind);
    expect(savedGrade(g)).toEqual({
      input: { url: "/api/files/uploads/original.png", kind },
      grade: { ...NEUTRAL, exposure: 16 }, href: "/color-grade?from=my-grade_1",
    });
    expect(outputActions(g, 0).find(a => a.id === "grade")).toMatchObject({ label: "Reopen grade", href: "/color-grade?from=my-grade_1" });
  });
  it("uses the finished result for a fresh grade when the private original stayed in the browser", () => {
    const g = gradeRun("image");
    g.request.inputs = {};
    expect(savedGrade(g)).toBeUndefined();
    expect(outputActions(g, 0).find(a => a.id === "grade")?.href).toContain("?image=");
  });
  it.each(["blob:local", "https://example.org/picture", "/api/files/../private", "/api/files/foo?x", "/api/files/"])("ignores invalid originals %s", (url) => {
    expect(savedGrade(gradeRun("image", NEUTRAL, url))).toBeUndefined();
  });
  it("rejects invalid slider values and unrelated runs", () => {
    for (const value of [null, [], {}, { grain: -1 }, { splitShadowHue: 361 }, { tint: NaN }, { hue: "5" }, { contrast: Infinity }])
      expect(savedGrade(gradeRun("video", value))).toBeUndefined();
    expect(savedGrade({ ...gradeRun("image"), modelId: "another" })).toBeUndefined();
    expect(savedGrade({ ...gradeRun("image"), status: "failed" })).toBeUndefined();
  });
});
