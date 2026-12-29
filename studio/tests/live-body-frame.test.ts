import { expect, it } from "vitest";
import { checkBodyFrame, N_VERTS } from "@/lib/body-double/hmr";

it("checks all detailed body bindings before touching track history", () => {
  const frame: [Float32Array,Float32Array,Float32Array,Float32Array] = [
    new Float32Array(140), new Float32Array(3), new Float32Array(210), new Float32Array(N_VERTS * 3),
  ];
  expect(() => checkBodyFrame(...frame)).not.toThrow();
  for (const i of [0,1,2,3]) {
    const values = frame[i];
    frame[i] = values.subarray(1);
    expect(() => checkBodyFrame(...frame)).toThrow("do not match");
    frame[i] = values;
    values[values.length - 1] = NaN;
    expect(() => checkBodyFrame(...frame)).toThrow("clearer clip");
    values[values.length - 1] = 0;
  }
  expect(() => checkBodyFrame()).toThrow("do not match");
});
