"use client";

import { Pause, Play, Undo2 } from "lucide-react";
import { useEffect, useRef, useState, type PointerEvent } from "react";
import { Button } from "@/components/ui/button";
import { clock, type TrimRange } from "@/lib/trim-range";
import { RoomPainter, paintMask } from "./painter";
import type { Layer, Stroke } from "./room";

export function RoomPreview({ url, range, layers, mask, setMask, time, setTime }: {
  url: string;
  range: TrimRange;
  layers: Layer[];
  mask: Stroke[];
  setMask: (next: Stroke[]) => void;
  time: number;
  setTime: (t: number) => void;
}) {
  const screen = useRef<HTMLCanvasElement>(null);
  const player = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const [drawing, setDrawing] = useState(false);
  const [compare, setCompare] = useState(false);
  const [brush, setBrush] = useState(18);
  const [error, setError] = useState("");
  const stroke = useRef<Stroke | null>(null);

  useEffect(() => {
    const v = player.current!;
    if (v.paused && Number.isFinite(v.duration) && Math.abs(v.currentTime - time) > 0.01) v.currentTime = time;
  }, [time]);
  useEffect(() => {
    const v = player.current!;
    const canvas = screen.current!;
    const painter = new RoomPainter();
    const work = document.createElement("canvas");
    let ticket = 0, live = true, pending = false, repaint = false;
    const paint = async () => {
      if (pending) {
        repaint = true;
        return;
      }
      if (!live || v.readyState < 2) return;
      pending = true;
      try {
        const k = Math.min(1, 960 / Math.max(v.videoWidth, v.videoHeight));
        const w = Math.round(v.videoWidth * k), h = Math.round(v.videoHeight * k);
        if (work.width !== w || work.height !== h) {
          work.width = w;
          work.height = h;
        }
        const g = work.getContext("2d")!;
        g.drawImage(v, 0, 0, w, h);
        if (!compare) await painter.paint(work, v.currentTime, layers);
        if (!live) return;
        if (drawing) paintMask(g, mask, "rgba(60,245,205,.55)");
        if (canvas.width !== w || canvas.height !== h) {
          canvas.width = w;
          canvas.height = h;
        }
        canvas.getContext("2d")!.drawImage(work, 0, 0);
        setError("");
      } catch (err) {
        if (live) setError(err instanceof Error ? err.message : "A video frame could not load.");
      } finally {
        pending = false;
        if (repaint && live) {
          repaint = false;
          void paint();
        }
      }
    };
    const tick = () => {
      if (!live) return;
      void paint();
      if (!v.paused) {
        if (v.currentTime >= range.endTime) v.pause();
        ticket = requestAnimationFrame(tick);
      }
    };
    const play = () => {
      cancelAnimationFrame(ticket);
      tick();
    };
    v.addEventListener("loadeddata", paint);
    v.addEventListener("seeked", paint);
    v.addEventListener("play", play);
    play();
    return () => {
      live = false;
      cancelAnimationFrame(ticket);
      v.removeEventListener("loadeddata", paint);
      v.removeEventListener("seeked", paint);
      v.removeEventListener("play", play);
      painter.dispose();
    };
  }, [layers, mask, drawing, compare, range.endTime]);

  const pointer = (event: PointerEvent<HTMLCanvasElement>) => {
    if (!stroke.current || stroke.current.points.length >= 256) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const unit = (n: number) => Math.min(1, Math.max(0, Math.round(n * 1000) / 1000));
    const point = { x: unit((event.clientX - rect.left) / rect.width), y: unit((event.clientY - rect.top) / rect.height) };
    stroke.current.points.push(point);
    setMask([...mask.slice(0, event.type === "pointerdown" ? mask.length : -1), { ...stroke.current, points: [...stroke.current.points] }]);
  };

  return (
    <div className="space-y-3">
      <video ref={player} src={url} className="hidden" playsInline preload="auto"
        onLoadedData={(e) => { if (e.currentTarget.paused) e.currentTarget.currentTime = time; }}
        onTimeUpdate={(e) => { if (!e.currentTarget.paused) setTime(e.currentTarget.currentTime); }}
        onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)}
        onError={() => setError("This video could not be read. Try an MP4 with H.264 video.")} />
      <div className="grid min-h-44 place-items-center overflow-hidden rounded-xl bg-black">
        <canvas ref={screen} aria-label="Edited video preview"
          className={"block max-h-[45dvh] max-w-full " + (drawing ? "touch-none cursor-crosshair" : "")}
          onPointerDown={(e) => {
            if (!drawing || mask.length >= 24 || !e.isPrimary) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            stroke.current = { points: [], width: brush };
            pointer(e);
          }}
          onPointerMove={(e) => { if (drawing && e.currentTarget.hasPointerCapture(e.pointerId)) pointer(e); }}
          onLostPointerCapture={() => { stroke.current = null; }} />
      </div>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" size="icon-sm" variant="secondary" aria-label={playing ? "Pause selection" : "Play selection"}
          onClick={() => {
            const v = player.current!;
            if (!v.paused) return v.pause();
            if (v.currentTime < range.startTime || v.currentTime >= range.endTime - 0.02) v.currentTime = range.startTime;
            void v.play().catch(() => setError("This browser cannot play the selected clip."));
          }}>
          {playing ? <Pause /> : <Play />}
        </Button>
        <span className="font-mono text-xs tabular-nums">{clock(time)}</span>
        <input aria-label="Preview position" type="range" min={range.startTime} max={range.endTime} step="0.01" value={time}
          className="min-w-20 flex-1 accent-primary" onChange={(e) => {
            player.current?.pause();
            setTime(Number(e.target.value));
          }} />
        <Button type="button" size="sm" aria-pressed={compare} variant={compare ? "default" : "outline"} onClick={() => {
          setCompare(!compare);
          setDrawing(false);
        }}>{compare ? "Show edits" : "Original"}</Button>
        <Button type="button" size="sm" aria-pressed={drawing} variant={drawing ? "default" : "outline"} onClick={() => {
          player.current?.pause();
          setDrawing(!drawing);
          setCompare(false);
        }}>{drawing ? "Finish mask" : "Paint mask"}</Button>
      </div>
      {(drawing || mask.length > 0) && <div className="flex flex-wrap items-center gap-2 rounded-xl bg-muted p-2 text-xs">
        <label className="flex flex-1 items-center gap-2">Brush
          <input type="range" className="min-w-16 flex-1 accent-primary" min={3} max={50} value={brush} onChange={(e) => setBrush(Number(e.target.value))} />
        </label>
        <Button size="sm" type="button" variant="ghost" disabled={!mask.length} onClick={() => setMask(mask.slice(0, -1))}><Undo2 />Stroke</Button>
        <Button size="sm" type="button" variant="ghost" disabled={!mask.length} onClick={() => setMask([])}>Clear</Button>
        <p className="basis-full">The next edit affects painted areas only. {mask.length}/24 strokes.</p>
      </div>}
    </div>
  );
}
