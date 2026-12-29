import { describe, expect, it } from "vitest";
import { PLATE_MM, RELIEF_DEFAULTS, photoRelief, printRelief, reliefSampleSize, reliefSettings } from "@/lib/av/photo-relief";
import { bounds, watertightCheck } from "@/lib/print3d";

const sample = {
  ...reliefSampleSize(2, 2),
  pixels: Uint8ClampedArray.from([255,255,255,255, 0,0,0,255, 255,255,255,0, 255,0,0,255]),
};

describe("local photo relief", () => {
  it("keeps the photo upright, scales to the specified size and leaves transparency on the base", () => {
    const mesh = photoRelief(sample, RELIEF_DEFAULTS);
    expect([...mesh.positions.slice(0, 9)]).toEqual([0,100,8, 100,100,2, 0,0,2]);
    expect(mesh.positions[11]).toBeCloseTo(PLATE_MM + 6 * 0.2126);
    expect(bounds(mesh.positions).size).toEqual([100, 100, 8]);
    const inverse = photoRelief(sample, { length: 120, rise: 10, invert: true });
    expect([...inverse.positions.slice(0, 9)]).toEqual([0,120,2, 120,120,12, 0,0,2]);
    expect(inverse.positions[11]).toBeCloseTo(PLATE_MM + 10 * (1 - 0.2126));
  });

  it.each([[2, 2], [3, 9], [80, 32], [1920, 1080]])("closes all edges with opposite winding at %d × %d", (width, height) => {
    const size = reliefSampleSize(width, height);
    const pixels = new Uint8ClampedArray(size.columns * size.rows * 4).fill(255);
    const mesh = photoRelief({ ...size, pixels }, RELIEF_DEFAULTS);
    expect(Math.max(size.columns, size.rows)).toBeLessThanOrEqual(160);
    expect(Math.max(mesh.width, mesh.height)).toBeCloseTo(100);
    expect(mesh.width / mesh.height).toBeCloseTo(width / height);
    expect(watertightCheck(mesh)).toMatchObject({ watertight: true, openEdges: 0, nonManifoldEdges: 0 });
    const edges = new Set<number>();
    const { indices: ids, positions: pts } = mesh;
    const stride = pts.length / 3;
    let signedVolume = 0;
    for (let i = 0; i < ids.length; i += 3) {
      const a = 3 * ids[i], b = 3 * ids[i+1], c = 3 * ids[i+2];
      signedVolume += (pts[a] * (pts[b+1] * pts[c+2] - pts[b+2] * pts[c+1]) +
        pts[a+1] * (pts[b+2] * pts[c] - pts[b] * pts[c+2]) +
        pts[a+2] * (pts[b] * pts[c+1] - pts[b+1] * pts[c])) / 6;
      for (let n = 0; n < 3; n++) {
        const from = ids[i+n], to = ids[i+(n+1)%3];
        if (!edges.delete(to * stride + from)) edges.add(from * stride + to);
      }
    }
    expect(edges.size).toBe(0);
    expect(signedVolume / (mesh.width * mesh.height)).toBeCloseTo(mesh.highest, 4);
  });

  it("writes complete STL and 3MF files and rejects a mesh with missing triangles", () => {
    const mesh = photoRelief(sample, RELIEF_DEFAULTS);
    const stl = printRelief(mesh, "stl");
    const zip = printRelief(mesh, "3mf");
    const count = new DataView(stl.buffer, stl.byteOffset, stl.byteLength).getUint32(80, true);
    expect(count).toBe(mesh.indices.length / 3);
    expect(stl.length).toBe(84 + 50 * count);
    expect([...zip.slice(0, 4)]).toEqual([80, 75, 3, 4]);
    expect(new TextDecoder().decode(zip)).toContain('unit="millimeter"');
    expect(() => printRelief({ ...mesh, indices: mesh.indices.slice(3) }, "3mf")).toThrow(/open edge/);
  });

  it("bounds allocation, rejects damaged data and restores safe preferences", () => {
    expect(() => reliefSampleSize(99999, 99999)).toThrow(/megapixels/);
    expect(() => reliefSampleSize(0, 1)).toThrow();
    expect(() => photoRelief({ ...sample, columns: 3 }, RELIEF_DEFAULTS)).toThrow(/dimensions/);
    const choice = { length: 120, rise: 12, invert: true };
    expect(reliefSettings(JSON.stringify(choice))).toEqual(choice);
    expect(reliefSettings("bad input")).toEqual(RELIEF_DEFAULTS);
    expect(reliefSettings(JSON.stringify({ ...choice, rise: 0 }))).toEqual(RELIEF_DEFAULTS);
  });
});
