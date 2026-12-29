import { expect, test } from "vitest";
import { cameraPose } from "./camera.ts";
import { MOVES, normalizeProject, sampleProject } from "./model.ts";

test("the sample is the README's ten second sequence", () => {
  expect(sampleProject().shots.map((s) => s.durationSec)).toEqual([4, 3, 3]);
});

test("normalize keeps a good project and repairs bad values", () => {
  const sample = sampleProject();
  expect(normalizeProject(JSON.parse(JSON.stringify(sample)))).toEqual(sample);
  const repaired = normalizeProject({ version: 1, shots: [{ durationSec: 1e9, move: "warp", speed: -1 }, null] });
  expect(repaired.shots[0]).toMatchObject({ durationSec: 60, move: "static", speed: 0.25 });
  expect(repaired.shots).toHaveLength(2);
  expect(() => normalizeProject({ shots: [] })).toThrow();
});

test("no camera move ever shows past the edge of the frame", () => {
  for (const move of MOVES)
    for (let t = 0; t <= 1; t += 0.05) {
      const pose = cameraPose({ move, speed: 2 }, t);
      expect(Math.abs(pose.x)).toBeLessThanOrEqual((pose.scale - 1) / 2);
      expect(Math.abs(pose.y)).toBeLessThanOrEqual((pose.scale - 1) / 2);
    }
});
