"use client";

import { ArrowUpRight, Download, Film, Loader2 } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { postFile } from "@/lib/upload";
import type { TrimRange } from "@/lib/trim-range";
import { handoffs, type Layer } from "./room";
import { RoomPainter } from "./painter";

export function RoomExport({ url, range, duration, layers, maxSide }: {
  url: string;
  range: TrimRange;
  duration: number;
  layers: Layer[];
  maxSide: number;
}) {
  const [selection, setSelection] = useState(false);
  const [size, setSize] = useState(1280);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [file, setFile] = useState("");
  const pending = useRef<AbortController | null>(null);
  useEffect(() => () => pending.current?.abort(), []);
  const chosen = selection ? range : { startTime: 0, endTime: duration };
  const length = chosen.endTime - chosen.startTime;
  const run = async () => {
    if (pending.current) return;
    setProgress(0);
    setError("");
    const control = new AbortController();
    pending.current = control;
    const painter = new RoomPainter();
    try {
      const { exportSelection } = await import("@/components/av/export-selection");
      const output = await exportSelection({
        url, range: chosen, signal: control.signal, longSide: Math.min(size, maxSide),
        paint: (canvas, t) => painter.paint(canvas, t, layers),
        onProgress: (p) => setProgress(Math.round(p * 100)),
      });
      setProgress(100);
      const asset = await postFile(output, control.signal);
      if (!control.signal.aborted) setFile(asset.url);
    } catch (e) {
      if (!control.signal.aborted) setError(e instanceof Error ? e.message : "Could not save this movie. Try a smaller size.");
    } finally {
      painter.dispose();
      pending.current = null;
      setProgress(null);
    }
  };
  const optionClass = "h-9 w-full rounded-lg border bg-background px-2 text-sm";
  return (
    <section aria-label="Export" className="space-y-3 rounded-2xl border bg-card p-4">
      <h2 className="font-heading text-lg">Export</h2>
      <div className="flex gap-2">
        <select aria-label="Portion to save" className={optionClass} disabled={progress !== null} value={selection ? "part" : "all"}
          onChange={(e) => { setSelection(e.target.value === "part"); setFile(""); }}>
          <option value="all">Full video</option>
          <option value="part">Selection</option>
        </select>
        <select aria-label="Maximum long side" className={optionClass} disabled={progress !== null} value={size}
          onChange={(e) => { setSize(Number(e.target.value)); setFile(""); }}>
          {[640, 1280, 1920].map((side) => <option key={side} value={side}>Up to {side} px</option>)}
        </select>
      </div>
      <p className="text-xs text-muted-foreground">{length.toFixed(2)} s · MP4 with the source sound · Saved to Library</p>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {file ? (
        <div className="space-y-3">
          <video aria-label="Export preview" src={file} playsInline controls className="max-h-52 w-full rounded-xl bg-black" />
          <div className="flex flex-wrap gap-2">
            <Button asChild size="sm"><a href={file} download="Room.mp4"><Download />Download MP4</a></Button>
            <Button asChild size="sm" variant="outline"><Link href={"/editor?kind=video&media=" + encodeURIComponent(file)}><Film />Open in Editor</Link></Button>
          </div>
          <p className="text-xs text-muted-foreground">Continue in a new tab. Review model settings there, then bring the finished clip back with Insert result.</p>
          <div className="grid grid-cols-2 gap-2">
            {handoffs.map(([label, target, min, max]) => {
              const href = target + (target.includes("?") ? "&" : "?") + "video=" + encodeURIComponent(file);
              return length < min || length > max
                ? <span key={target} className="rounded-lg bg-muted px-2 py-2 text-xs text-muted-foreground">{label} · {min}–{max} s</span>
                : <Link key={target} href={href} target="_blank" rel="noopener" className="inline-flex items-center justify-between gap-1 rounded-lg border p-2 text-xs hover:bg-muted">{label}<ArrowUpRight className="size-4" /></Link>;
            })}
          </div>
        </div>
      ) : progress === null ? (
        <Button type="button" className="w-full rounded-full" onClick={() => void run()}><Film />{error ? "Retry export" : "Save MP4"}</Button>
      ) : (
        <Button type="button" className="w-full rounded-full" variant="secondary" onClick={() => pending.current?.abort()}>
          <Loader2 className="animate-spin" />{progress === 100 ? "Saving" : progress + "%"} · Cancel
        </Button>
      )}
    </section>
  );
}
