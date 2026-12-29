"use client";

import { Eraser, Loader2, Pencil, Redo2, Undo2 } from "lucide-react";
import { nanoid } from "nanoid";
import { useEffect, useRef, useState, type PointerEvent } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { addNodes, bboxFromAlpha, roomFor } from "@/lib/layers";
import { useEditor } from "./editor-context";
import { renderDoc, uploadRender } from "./render";

type Point = [number, number];
type Stroke = { points: Point[]; color: string; width: number; erase: boolean };

function mark(canvas: HTMLCanvasElement, line: Stroke, start = 0) {
  const ctx = canvas.getContext("2d")!;
  ctx.globalCompositeOperation = line.erase ? "destination-out" : "source-over";
  ctx.fillStyle = ctx.strokeStyle = line.color;
  ctx.lineWidth = line.width;
  ctx.lineJoin = ctx.lineCap = "round";
  ctx.beginPath();
  const [x, y] = line.points[start]!;
  if (line.points.length === 1) {
    ctx.arc(x, y, line.width / 2, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.moveTo(x, y);
    for (let i = start + 1; i < line.points.length; ++i) ctx.lineTo(...line.points[i]!);
    ctx.stroke();
  }
}

export function DrawLayer() {
  const { doc, commit, select, mask, paint, openTool } = useEditor();
  const latest = useRef(doc);
  useEffect(() => { latest.current = doc; }, [doc]);
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [color, setColor] = useState("#fc6848");
  const [erase, setErase] = useState(false);
  const scale = Math.min(1, 4096 / Math.max(doc.width, doc.height));
  const width = Math.max(1, Math.round(doc.width * scale));
  const height = Math.max(1, Math.round(doc.height * scale));
  const [size, setSize] = useState(Math.max(2, Math.round(Math.max(width, height) / 36)));
  const backdrop = useRef<HTMLCanvasElement>(null);
  const surface = useRef<HTMLCanvasElement>(null);
  const active = useRef<{ id: number; line: Stroke } | null>(null);
  const [history, setHistory] = useState<Stroke[]>([]);
  const [cursor, setCursor] = useState(0);

  useEffect(() => {
    if (!open) return;
    let closed = false;
    void renderDoc(doc, { scale }).then((base) => {
      if (!closed) backdrop.current?.getContext("2d")?.drawImage(base, 0, 0, width, height);
    }).catch(() => {
      if (!closed) setError("Could not load the preview. Close the drawing and reopen the project.");
    });
    return () => { closed = true; };
  }, [doc, open, scale, width, height]);

  function replay(to: number) {
    const canvas = surface.current!;
    canvas.getContext("2d")!.clearRect(0, 0, width, height);
    for (const line of history.slice(0, to)) mark(canvas, line);
    setCursor(to);
    setError("");
  }

  function point(event: PointerEvent<HTMLCanvasElement>): Point {
    const box = event.currentTarget.getBoundingClientRect();
    return [(event.clientX - box.left) * width / box.width, (event.clientY - box.top) * height / box.height];
  }

  function start(event: PointerEvent<HTMLCanvasElement>) {
    if (active.current || event.button !== 0 || saving) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    const line = { points: [point(event)], width: size, color, erase };
    active.current = { id: event.pointerId, line };
    mark(event.currentTarget, line);
  }

  function move(event: PointerEvent<HTMLCanvasElement>) {
    if (active.current?.id !== event.pointerId) return;
    const { line } = active.current;
    line.points.push(point(event));
    mark(event.currentTarget, line, line.points.length - 2);
  }

  function finish(event: PointerEvent<HTMLCanvasElement>) {
    if (active.current?.id !== event.pointerId) return;
    setHistory([...history.slice(0, cursor), active.current.line]);
    setCursor(cursor + 1);
    active.current = null;
    setError("");
  }

  async function save() {
    const canvas = surface.current!;
    const box = bboxFromAlpha(canvas.getContext("2d")!.getImageData(0, 0, width, height).data, width, height);
    if (!box) return setError("Draw a mark before adding the layer.");
    const [left, top, w, h] = box;
    const crop = Object.assign(document.createElement("canvas"), { width: w, height: h });
    crop.getContext("2d")!.drawImage(canvas, -left, -top);
    setSaving(true);
    try {
      const src = await uploadRender(crop, "drawing");
      const id = nanoid(8);
      const natural: [number, number] = [w, h];
      commit(addNodes(latest.current, [{
        id, name: "Drawing", z: 0, rotation: 0, src, natural, revision: 0,
        x: left * doc.width / width, y: top * doc.height / height,
        w: w * doc.width / width, h: h * doc.height / height,
        revisions: [{ label: "Drawn", src, natural, at: Date.now() }],
      }]));
      openTool(null);
      select(id);
      setOpen(false);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => {
      if (saving) return;
      active.current = null;
      setHistory([]);
      setCursor(0);
      setErase(false);
      setError("");
      setOpen(next);
    }}>
      <DialogTrigger asChild>
        <button type="button" aria-label="Draw a layer" title="Draw a layer" disabled={!!mask || !!paint || !roomFor(doc)}
          className="grid size-8 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-accent hover:text-foreground disabled:opacity-40">
          <Pencil className="size-4" />
        </button>
      </DialogTrigger>
      <DialogContent className="max-h-[94dvh] min-w-0 grid-cols-1 overflow-y-auto sm:max-w-3xl" showCloseButton={!saving}>
        <DialogTitle>Draw a layer</DialogTitle>
        <DialogDescription>Draw over the preview. Your marks become a separate transparent layer.</DialogDescription>
        <div className="flex flex-wrap items-center gap-2">
          <input type="color" className="size-8 cursor-pointer" aria-label="Ink color" value={color} disabled={saving}
            onChange={(event) => { setColor(event.target.value); setErase(false); }} />
          <input type="range" className="min-w-16 flex-1 accent-primary" aria-label="Pen size" min={1} max={Math.max(size, Math.ceil(Math.max(width, height) / 5))}
            value={size} disabled={saving} onChange={(event) => setSize(event.target.valueAsNumber)} />
          <Button size="icon-sm" variant={erase ? "default" : "outline"} disabled={saving} aria-label="Erase strokes" aria-pressed={erase} onClick={() => setErase(!erase)}><Eraser /></Button>
          <Button size="icon-sm" variant="outline" aria-label="Undo stroke" disabled={saving || !cursor} onClick={() => replay(cursor - 1)}><Undo2 /></Button>
          <Button size="icon-sm" variant="outline" aria-label="Redo stroke" disabled={saving || cursor === history.length} onClick={() => replay(cursor + 1)}><Redo2 /></Button>
        </div>
        <div className="checkerboard relative mx-auto min-w-0 overflow-hidden rounded-lg" style={{ width: `min(100%, ${54 * width / height}dvh)`, aspectRatio: width / height }}>
          <canvas ref={backdrop} width={width} height={height} aria-hidden className="absolute inset-0 size-full" />
          <canvas ref={surface} width={width} height={height} aria-label="Drawing surface" className="absolute inset-0 size-full touch-none cursor-crosshair"
            onPointerDown={start} onPointerMove={move} onPointerUp={finish} onPointerCancel={finish} onLostPointerCapture={finish} />
        </div>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <Button disabled={!cursor || saving} onClick={() => void save()}>{saving ? <Loader2 className="animate-spin" /> : <Pencil />} Add drawing</Button>
      </DialogContent>
    </Dialog>
  );
}
