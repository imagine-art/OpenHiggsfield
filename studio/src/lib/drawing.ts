// Adapted from OpenHiggsfield for this studio (Apache-2.0). See CREDITS.md.
// Shapes use fractions of the picture for endpoints, and image pixels for stroke size.
export interface Point {
  x: number;
  y: number;
}
export type Tool = "brush" | "arrow" | "curve" | "box" | "ellipse" | "text" | "eraser";

export interface ShapeStroke {
  type: "shape";
  tool: Exclude<Tool, "brush" | "text" | "eraser">;
  points: [Point, Point];
  color: string;
  size: number;
  bend: number;
}
const unit = (n: number) => Math.min(1, Math.max(0, n));
export function picturePoint(x: number, y: number, box: { left: number; top: number; width: number; height: number }): Point {
  return { x: unit((x - box.left) / box.width), y: unit((y - box.top) / box.height) };
}
export function hasExtent(tool: Tool, points: Point[]) {
  const a = points[0];
  const b = points.at(-1);
  if (!a || !b) return false;
  if (tool === "box" || tool === "ellipse") return a.x !== b.x && a.y !== b.y;
  return (tool !== "arrow" && tool !== "curve") || a.x !== b.x || a.y !== b.y;
}
export const pixelsAt = (p: Point, w: number, h: number) => ({ x: p.x * w, y: p.y * h });
export const bounds = (a: Point, b: Point) => ({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), width: Math.abs(a.x - b.x), height: Math.abs(a.y - b.y) });
/** Offset the midpoint along the normal. The head follows the tangent at the tip. */
export function arrow(a: Point, b: Point, size: number, bend = 0) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const control = { x: a.x + dx / 2 - dy * bend, y: a.y + dy / 2 + dx * bend };
  const angle = Math.atan2(b.y - control.y, b.x - control.x);
  const length = Math.min(4 * size, Math.hypot(dx, dy) * 0.45);
  const wing = (turn: number) => ({ x: b.x - Math.cos(angle + turn) * length, y: b.y - Math.sin(angle + turn) * length });
  return { control, left: wing(-0.55), right: wing(0.55) };
}

export function drawShape(g: CanvasRenderingContext2D, m: ShapeStroke, w: number, h: number, scale: number) {
  if (!hasExtent(m.tool, m.points)) return;
  const a = pixelsAt(m.points[0], w, h);
  const b = pixelsAt(m.points[1], w, h);
  const size = m.size * scale;
  g.save();
  g.lineCap = g.lineJoin = "round";
  g.strokeStyle = m.color;
  g.lineWidth = size;
  g.beginPath();
  if (m.tool === "arrow" || m.tool === "curve") {
    const { control, left, right } = arrow(a, b, size, m.tool === "curve" ? m.bend : 0);
    g.moveTo(a.x, a.y);
    g.quadraticCurveTo(control.x, control.y, b.x, b.y);
    g.moveTo(left.x, left.y);
    g.lineTo(b.x, b.y);
    g.lineTo(right.x, right.y);
  } else {
    const { x, y, width, height } = bounds(a, b);
    if (m.tool === "box") g.rect(x, y, width, height);
    else g.ellipse(x + width / 2, y + height / 2, width / 2, height / 2, 0, 0, Math.PI * 2);
  }
  g.stroke();

  g.restore();
}

/** Draw to Video follows the shaft. Boxes, ellipses and arrowheads are annotations. */
export function shapeMotion(m: ShapeStroke, w: number, h: number): [number, number][][] {
  if (m.tool === "box" || m.tool === "ellipse") return [];
  if (m.tool === "arrow") return [m.points.map((p) => [p.x, p.y])];
  const a = pixelsAt(m.points[0], w, h),
    b = pixelsAt(m.points[1], w, h);
  const { control } = arrow(a, b, m.size, m.bend);
  return [
    Array.from({ length: 33 }, (_, i) => {
      const t = i / 32,
        u = 1 - t;
      const at = (v: number, c: number, end: number) => u * u * v + 2 * u * t * c + t * t * end;
      return [unit(at(a.x, control.x, b.x) / w), unit(at(a.y, control.y, b.y) / h)] as [number, number];
    }),
  ];
}
