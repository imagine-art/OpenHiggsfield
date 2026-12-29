"use client";

import { useQueryClient } from "@tanstack/react-query";
import { ArrowUpRight, Download, Expand, RotateCcw, Save } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { CompareSlider } from "@/components/studio/compare-slider";
import { MediaSlot, type SlotValue } from "@/components/studio/media-slot";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { useIsOwner } from "@/lib/api";
import { useKeptDraft } from "@/lib/kept-draft";
import { outputSize } from "@/lib/upscale-lanczos";
import { postFile } from "@/lib/upload";
import { initial, localPhoto, restoreResize } from "./local-source";
import { resizeImage } from "./resize-client";

type Picture = { blob: Blob; url: string; saved?: string };
type Dimensions = { width: number; height: number };
const sizeText = (size: Dimensions) => size.width + " × " + size.height;
const failure = (e: unknown) => e instanceof Error && e.name === "Error" ? e.message : "That didn’t finish. Please check your connection and try again.";

function ResizeTool() {
  const cache = useQueryClient();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(initial);
  useKeptDraft("fuobe:draft:local-resize", draft, restoreResize, setDraft, (v) => !v.source && v.scale === 2);
  const { source, scale } = draft;
  const [upload, setUpload] = useState<SlotValue | null>(null);
  const [dimensions, setDimensions] = useState<Dimensions | null>(null);
  const [missing, setMissing] = useState(false);
  const [retry, setRetry] = useState(0);
  const [result, setResult] = useState<Picture | null>(null);
  const [status, setStatus] = useState<"resizing" | "saving" | null>(null);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState("");
  const title = useRef<HTMLHeadingElement>(null);
  const task = useRef<AbortController | null>(null);
  const preview = result?.url;
  useEffect(() => () => task.current?.abort(), []);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  const current: SlotValue | null = upload ?? (source ? { ref: source, preview: source, kind: "image" } : null);
  const name = "enlarged-" + scale + "x.png";
  let output: Dimensions | undefined;
  let issue = "";
  if (dimensions) {
    try {
      output = outputSize(dimensions.width, dimensions.height, scale);
    } catch (e) {
      issue = failure(e);
    }
  }

  const select = (value: SlotValue | null) => {
    if (task.current) return;
    const ref = value?.ref || "";
    setUpload(value?.uploading ? value : null);
    setResult(null);
    setError(ref && !localPhoto(ref) ? "Pick a PNG, JPEG or WebP in this Library." : "");
    setDimensions(null);
    setMissing(false);
    setRetry((v) => v + 1);
    setDraft((d) => ({ ...d, source: localPhoto(ref) ? ref : "" }));
  };

  const stop = () => {
    if (!task.current) return;
    task.current.abort();
    task.current = null;
    setStatus(null);
    setError("Stopped. You can try again with these settings.");
  };

  const run = async () => {
    if (!source || !output || task.current) return;
    const controller = new AbortController();
    task.current = controller;
    const { signal } = controller;
    setError("");
    setStatus(result ? "saving" : "resizing");
    setProgress(0);
    try {
      if (result) {
        const asset = await postFile(new File([result.blob], name, { type: "image/png" }), signal);
        signal.throwIfAborted();
        setResult({ ...result, saved: asset.id });
        void cache.invalidateQueries({ queryKey: ["assets"] });
      } else {
        const blob = await resizeImage(source, scale, signal, setProgress);
        signal.throwIfAborted();
        setResult({ blob, url: URL.createObjectURL(blob) });
      }
    } catch (e) {
      if (!signal.aborted) setError(failure(e));
    } finally {
      if (task.current === controller) {
        task.current = null;
        setStatus(null);
      }
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next) stop(); setOpen(next); }}>
      <div className="flex items-center gap-3 border-b px-4 py-2 sm:px-6">
        <DialogTrigger asChild>
          <Button variant="outline" className="h-10">
            <Expand/>Enlarge locally
          </Button>
        </DialogTrigger>
        <span className="text-xs text-muted-foreground">2× or 4× · No AI model needed</span>
      </div>
      <DialogContent
        className="max-h-[calc(100dvh-2rem)] min-w-0 grid-cols-[minmax(0,1fr)] overflow-y-auto overscroll-contain rounded-2xl p-5 sm:max-w-xl"
        onOpenAutoFocus={(e) => { e.preventDefault(); title.current?.focus(); }}
      >
        <DialogHeader className="pr-5 text-left">
          <DialogTitle ref={title} tabIndex={-1} className="outline-none">Enlarge locally</DialogTitle>
          <DialogDescription>
            Lanczos resizes existing pixels in your browser. It won’t invent new details. Files you add go to this studio’s Library.
          </DialogDescription>
        </DialogHeader>
        <div className="flex min-w-0 items-center gap-5" inert={!!status}>
          <MediaSlot label="Image" kind="image" slotKey="resize" size="lg" required accept="image/jpeg,image/png,image/webp"
            value={current} onChange={select}/>
          <div className="grid min-w-0 flex-1 gap-2">
            <div role="group" aria-label="Scale" className="flex gap-1 rounded-xl bg-muted p-1">
              {([2, 4] as const).map((factor) => (
                <Button key={factor} className="h-10 flex-1" variant={factor === scale ? "outline" : "ghost"}
                  aria-pressed={factor === scale} onClick={() => {
                    if (scale === factor) return;
                    setDraft({ source, scale: factor });
                    setError("");
                    setResult(null);
                  }}>{factor}×</Button>
              ))}
            </div>
            {source && (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={source + "-" + retry} src={source} alt="" hidden
                onLoad={({ currentTarget }) => {
                  setMissing(false);
                  setDimensions({ width: currentTarget.naturalWidth, height: currentTarget.naturalHeight });
                }}
                onError={() => { setMissing(true); setDimensions(null); }} />
            )}
            <div className="text-xs tabular-nums text-muted-foreground">
              {dimensions ? <>{sizeText(dimensions)} {output && <strong className="inline-block text-foreground">→ {sizeText(output)} px</strong>}</>
                : "PNG, JPEG or WebP · Up to 25 MB"}
            </div>
          </div>
        </div>
        {result && (
          <div className="h-[clamp(160px,34dvh,340px)] min-w-0 rounded-xl bg-black/25 p-1">
            <CompareSlider before={source} after={result.url} fill alt="Enlarged image"/>
          </div>
        )}
        {missing && (
          <div role="alert" className="grid gap-2 text-sm">
            The original could not be loaded. Try again or replace it.
            <Button variant="outline" onClick={() => { setMissing(false); setRetry((n) => n + 1); }}><RotateCcw/>Reload original</Button>
          </div>
        )}
        {(issue || error) && <p className="text-sm" role="alert">{issue || error}</p>}
        {status ? (
          <div className="flex items-center gap-4">
            <div className="grid min-w-0 flex-1 gap-1 text-xs tabular-nums" role="status">
              {status === "saving" ? "Saving to Library…" : progress === 100 ? "Writing PNG…" : "Enlarging · " + progress + "%"}
              <progress aria-label="Processing image" max={100} value={status === "saving" ? undefined : progress} className="h-2 w-full accent-primary"/>
            </div>
            <Button variant="outline" className="h-11" onClick={stop}>Stop</Button>
          </div>
        ) : result ? (
          <div className="grid gap-2 sm:grid-cols-2">
            <Button variant="outline" asChild className="h-11"><a href={result.url} download={name}><Download/>Download PNG</a></Button>
            {result.saved ? (
              <Button asChild className="h-11"><Link href={"/library?tab=uploads&open=" + encodeURIComponent(result.saved)}>Open in Library<ArrowUpRight/></Link></Button>
            ) : (
              <Button className="h-11" onClick={run}><Save/>{error ? "Retry save" : "Save to Library"}</Button>
            )}
          </div>
        ) : (
          <Button className="h-11" onClick={run} disabled={!output || !source || !!upload}>
            {error && source ? <><RotateCcw/>Try again</> : <><Expand/>Enlarge {scale}×</>}
          </Button>
        )}
      </DialogContent>
    </Dialog>
  );
}

export function LocalResize() {
  const path = usePathname();
  const owner = useIsOwner();
  return owner && (path === "/upscale" || path === "/upscale/image") ? <ResizeTool/> : null;
}
