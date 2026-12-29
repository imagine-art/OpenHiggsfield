import { describe, expect, it } from "vitest";
import { mannequin, topology } from "@/lib/body-double/pose";
import { N_VERTS } from "@/lib/body-double/hmr";

function subject() {
  const screen = Array.from({ length: 33 }, (_, i) => ({ x: 0.5 + (i % 2 ? -0.1 : 0.1), y: 0.1 + 0.025 * i, z: 0, visibility: 1 }));
  const world = screen.map((point) => ({ ...point }));
  return { screen, world };
}

describe("browser pose mannequin", () => {
  it("has finite camera geometry and no orphan or out-of-bounds indices", () => {
    const { screen, world } = subject();
    const result = mannequin(screen, world, 480, 640)!;
    expect(result.focal).toBe(840);
    const { positions, normals, centre } = result.body;
    expect(positions.every(Number.isFinite) && normals.every(Number.isFinite) && centre.every(Number.isFinite)).toBe(true);
    expect(positions.length).toBeLessThanOrEqual(N_VERTS * 3);
    expect(normals.length).toBe(positions.length);
    const used = new Set(topology());
    expect(used.size).toBe(positions.length / 3);
    expect(Math.max(...used)).toBe(used.size - 1);
    expect(centre[2]).toBeLessThan(0);
  });
  it("tracks joint movement and refuses missing, occluded or invalid data", () => {
    const { screen, world } = subject();
    const baseline = mannequin(screen, world, 480, 640)!;
    screen[15].x = 0.22;
    const moved = mannequin(screen, world, 480, 640)!;
    expect(moved.body.positions).not.toEqual(baseline.body.positions);
    expect(mannequin([], world, 480, 640)).toBeNull();
    expect(mannequin(screen.map((p) => ({ ...p, visibility: 0 })), world, 480, 640)).toBeNull();
    world[23].z = NaN;
    expect(mannequin(screen, world, 480, 640)).toBeNull();
  });
});
