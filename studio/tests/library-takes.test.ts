import { expect, it } from "vitest";
import { compareClips, localFile, takeRecord } from "@/components/library/take-history";
import { NEUTRAL } from "@/lib/grade";

const picture = "/api/files/uploads/amber.png";
const video = "/api/files/outputs/blue.webm";
const old = { status: "succeeded", outputs: [{ url: video, kind: "video" as const }], createdAt: 1 } as const;
const one = { ...old, outputs: [...old.outputs] };
const two = { ...one, createdAt: 2 };

it("compares only two finished videos in chronological order", () => {
  expect(compareClips([two, one])).toEqual([one, two]);
  expect(compareClips([one])).toBeNull();
  expect(compareClips([one, two, two])).toBeNull();
  expect(compareClips([one, { ...two, status: "running" }])).toBeNull();
  expect(compareClips([one, { ...two, outputs: [{ kind: "image", url: picture }] }])).toBeNull();
});

it("separates requested settings from actual model inputs and keeps zero-valued controls", () => {
  const record = takeRecord({
    id: "abc", createdAt: 1, request: {
      feature: "video", modelId: "model-b", prompt: "A lantern", negativePrompt: "letters",
      params: { seed: 0, duration: 5, generateAudio: false }, inputs: { images: [picture, picture], video },
      asked: { feature: "video", modelId: "model-a", prompt: "A light", params: { duration: 4 } },
      loras: [{ file: "dawn.safetensors", strength: 0, version: "stable" }],
    },
  });
  expect(record.sent.params).toEqual({ seed: 0, duration: 5, generateAudio: false });
  expect(record.sent.negativePrompt).toBe("letters");
  expect(record.requested?.model).toBe("model-a");
  expect(record.requested?.params.duration).toBe(4);
  expect(record.sent.files).toEqual([
    { slot: "images", index: 0, url: picture }, { slot: "images", index: 1, url: picture }, { slot: "video", index: 0, url: video },
  ]);
  expect(record.sent.adapters?.[0].strength).toBe(0);
});

it("retains numeric color grading choices and excludes provider-only data and signed addresses", () => {
  const grade = { ...NEUTRAL, exposure: 0.35 };
  const record = takeRecord({
    id: "g", createdAt: 2, request: {
      feature: "grade", op: "grade", modelId: "local-color-grade",
      params: { extra: { grade: { ...grade, unknown: "private" }, private: "private" } },
      inputs: { images: [picture, picture + "?private", "https://invalid.test/private"] },
      loras: [{ file: "test", url: "https://invalid.test/private", hostedUrl: "https://invalid.test/private" }],
    },
  });
  expect(record.sent.grade).toEqual(grade);
  expect(record.sent.files.map((f) => f.url)).toEqual([picture, null, null]);
  expect(record.sent.hasProviderOptions).toBe(true);
  expect(JSON.stringify(record)).not.toContain("private");
  expect(localFile("/api/files/../admin")).toBe(false);
});
