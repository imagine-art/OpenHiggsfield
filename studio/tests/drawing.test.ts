// Adapted from OpenHiggsfield for this studio (Apache-2.0). See CREDITS.md.
import { expect, it, vi } from "vitest";
import { arrow, bounds, drawShape, hasExtent, picturePoint, pixelsAt, shapeMotion, type ShapeStroke } from "@/lib/drawing";
const a = { x: 0, y: 0 };
const b = { x: 1, y: 0.5 };
it("maps scaled client coordinates independently and clips drags to the picture", () => {
  const rect = { left: 20, top: 100, width: 300, height: 200 };
  expect(picturePoint(-20, 10, rect)).toEqual(a);
  expect(pixelsAt(picturePoint(400, 200, rect), 900, 600)).toEqual({ x: 900, y: 300 });
  expect(bounds(b, a)).toEqual({ x: 0, y: 0, width: 1, height: 0.5 });
});
it("keeps dots but rejects empty shapes", () => {
  expect(hasExtent("brush", [a])).toBe(true);
  expect(hasExtent("arrow", [a, a])).toBe(false);
  expect(hasExtent("ellipse", [a, { x: 0, y: 1 }])).toBe(false);
  expect(hasExtent("box", [b, a])).toBe(true);
});
it("turns the arrowhead with the curve and limits short heads", () => {
  const tip = { x: 100, y: 0 };
  const line = arrow(a, tip, 5);
  const bent = arrow(a, tip, 5, -0.5);
  expect(line.control).toEqual({ x: 50, y: 0 });
  expect(line.left.y).toBeCloseTo(-line.right.y);
  expect(bent.control).toEqual({ x: 50, y: -50 });
  expect(bent.left.y).toBeLessThan(0);
  expect(bent.right.y).toBeLessThan(0);
  expect(arrow(a, a, 5).left).toEqual(a);
  expect(arrow(a, b, 100).left.x).toBeGreaterThan(0);
});

it("matches the motion track to the drawn curve at the original image aspect", () => {
  const shape: ShapeStroke = {
    type: "shape",
    tool: "curve",
    points: [
      { x: 0, y: 0.5 },
      { x: 1, y: 0.5 },
    ],
    bend: -0.5,
    color: "#000000",
    size: 5,
  };
  const ctx = {
    save: vi.fn(),
    restore: vi.fn(),
    beginPath: vi.fn(),
    stroke: vi.fn(),
    lineTo: vi.fn(),
    moveTo: vi.fn(),
    quadraticCurveTo: vi.fn(),
    rect: vi.fn(),
    ellipse: vi.fn(),
  };
  const paint = (tool: ShapeStroke["tool"]) => drawShape(ctx as unknown as CanvasRenderingContext2D, { ...shape, tool }, 200, 100, 1);
  paint("curve");
  expect(ctx.quadraticCurveTo).toHaveBeenCalledWith(100, -50, 200, 50);
  expect(shapeMotion(shape, 200, 100)[0][16]).toEqual([0.5, 0]);
  paint("arrow");
  expect(ctx.quadraticCurveTo).toHaveBeenCalledWith(100, 50, 200, 50);
  expect(shapeMotion({ ...shape, tool: "arrow" }, 200, 100)).toEqual([
    [
      [0, 0.5],
      [1, 0.5],
    ],
  ]);
  shape.points = [b, a];
  paint("box");
  paint("ellipse");
  expect(ctx.rect).toHaveBeenCalledWith(0, 0, 200, 50);
  expect(ctx.ellipse).toHaveBeenCalledWith(100, 25, 100, 25, 0, 0, Math.PI * 2);
  expect(shapeMotion({ ...shape, tool: "box" }, 200, 100)).toEqual([]);
});
