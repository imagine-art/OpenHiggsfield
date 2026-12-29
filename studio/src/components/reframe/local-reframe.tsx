"use client";

import { useQueryClient } from "@tanstack/react-query";
import { Crop, Download } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { MediaSlot, type SlotValue } from "@/components/studio/media-slot";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { useIsOwner } from "@/lib/api";
import { useKeptDraft } from "@/lib/kept-draft";
import { postFile } from "@/lib/upload";
import { initial, localVideo, placeVideo, restoreReframe, SHAPES, type LocalDraft, type Shape } from "./geometry";

type Film = { blob: Blob; url: string; saved?: string };
type Size = { width: number; height: number; duration: number };

export function LocalReframe() {
  return useIsOwner() ? <FrameTool /> : null;
}

function FrameTool() {
  const cache = useQueryClient();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(initial);
  useKeptDraft("fuobe:kept:reframe", draft, restoreReframe, setDraft, (d) => !d.source && d.mode === "crop" && d.position === 50 && d.ratio === initial.ratio);
  const [upload, setUpload] = useState<SlotValue | null>(null);
  const [mute, setMute] = useState(false);
  const [size, setSize] = useState<Size | null>(null);
  const [result, setResult] = useState<Film | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState("");
  const task = useRef<AbortController | null>(null);
  const preview = useRef<HTMLVideoElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const output = result?.url;
  useEffect(() => () => task.current?.abort(), []);
  useEffect(() => () => { if (output) URL.revokeObjectURL(output); }, [output]);
  const { source, ratio, mode, position } = draft;
  const current: SlotValue | null = upload ?? (source ? { kind: "video", ref: source, preview: source } : null);
  const [width, height] = SHAPES[ratio];
  const axis = size && placeVideo(size.width, size.height, draft).axis;
  const videoType = result?.blob.type.includes("webm") ? "webm" : "mp4";
  const name = "reframed-" + ratio.replace(":", "x") + "." + videoType;
  const busy = progress !== null;
  const valid = !!source && !!size && size.duration >= 0.1 && size.duration <= 60;
  const change = (patch: Partial<LocalDraft>) => {
    if (task.current) return;
    setDraft((before) => ({ ...before, ...patch }));
    setResult(null);
    setError("");
  };
  const select = (value: SlotValue | null) => {
    setUpload(value?.uploading ? value : null);
    setSize(null);
    setMute(false);
    change({ source: localVideo(value?.ref) ? value.ref : "" });
    if (value?.ref && !value.uploading && !localVideo(value.ref)) setError("Choose a video in this Library.");
  };
  const stop = () => {
    if (!task.current) return;
    task.current.abort();
    task.current = null;
    setProgress(null);
    setError("Stopped. Your video and settings are still here.");
  };
  const run = async () => {
    if (!valid || task.current) return;
    const controller = new AbortController();
    const { signal } = controller;
    task.current = controller;
    preview.current?.pause();
    setError("");
    setProgress(0);
    try {
      if (result) {
        const saved = await postFile(new File([result.blob], name, { type: result.blob.type }), signal);
        signal.throwIfAborted();
        setResult({ ...result, saved: saved.id });
        void cache.invalidateQueries({ queryKey: ["assets"] });
      } else {
        const { reframe } = await import("./render");
        const blob = await reframe(draft, mute, signal, (value) => {
          if (!signal.aborted) setProgress(Math.round(value * 100));
        });
        signal.throwIfAborted();
        setResult({ blob, url: URL.createObjectURL(blob) });
      }
    } catch (e) {
      if (!signal.aborted) setError(e instanceof Error && e.name === "Error" ? e.message : "That didn’t finish. Check the clip and try again.");
    } finally {
      if (task.current === controller) {
        task.current = null;
        setProgress(null);
      }
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next) stop(); setOpen(next); }}>
      <div className="flex items-center gap-3 border-b px-4 py-2 sm:px-6">
        <DialogTrigger asChild>
          <Button variant="outline" className="h-10"><Crop />Crop or fit locally</Button>
        </DialogTrigger>
        <span className="text-xs text-muted-foreground">Resize a clip without AI</span>
      </div>
      <DialogContent className="max-h-[94dvh] min-w-0 grid-cols-[minmax(0,1fr)] overflow-y-auto overscroll-contain rounded-2xl p-4 sm:max-w-2xl sm:p-6" onOpenAutoFocus={(e) => { e.preventDefault(); title.current?.focus(); }}>
        <DialogHeader className="pr-4 text-left">
          <DialogTitle ref={title} tabIndex={-1} className="outline-none">Crop or fit locally</DialogTitle>
          <DialogDescription>Crop into your clip or keep the whole shot with dark margins. Files you add go to Library. Up to 60 seconds, 96 MB and 30 fps on export.</DialogDescription>
        </DialogHeader>
        <div className="grid min-w-0 gap-3" inert={busy}>
          <div className="flex items-center gap-4">
            <MediaSlot label="Video" kind="video" slotKey="local-reframe" required accept="video/mp4,video/quicktime,video/webm,.m4v" value={current} onChange={select} />
            <div className="grid min-w-0 flex-1 grid-cols-3 gap-1" role="group" aria-label="Output shape">
              {(Object.keys(SHAPES) as Shape[]).map((shape) => (
                <Button key={shape} className="h-10 px-1" variant={shape === ratio ? "default" : "secondary"} aria-pressed={shape === ratio} onClick={() => change({ ratio: shape })}>{shape}</Button>
              ))}
            </div>
          </div>
          {source && (
            <video ref={preview} key={source} playsInline muted={mute} controls preload="metadata"
              className="mx-auto max-h-[31dvh] max-w-full rounded-xl bg-[#090909]"
              style={{ width: `min(100%, ${31 * width / height}dvh)`, aspectRatio: `${width}/${height}`, objectFit: mode === "crop" ? "cover" : "contain", objectPosition: `${position}% ${position}%` }}
              src={source} aria-label="Framing preview"
              onLoadedMetadata={({ currentTarget: el }) => {
                if (el.videoWidth && el.videoHeight) setSize({ width: el.videoWidth, height: el.videoHeight, duration: el.duration });
              }}
              onError={() => { setSize(null); setError("The source video couldn’t be opened."); }}
            />
          )}
          <div className="flex flex-wrap items-center gap-2">
            {(["crop", "fit"] as const).map((item) => (
              <Button key={item} variant={mode === item ? "default" : "secondary"} aria-pressed={mode === item} onClick={() => change({ mode: item })}>{item === "crop" ? "Crop" : "Fit"}</Button>
            ))}
            <label className="ml-auto inline-flex items-center gap-2 text-sm">
              <Switch aria-label="Mute" checked={mute} onCheckedChange={(value) => { setMute(value); change({}); }} />Mute
            </label>
          </div>
          <div className="text-xs tabular-nums text-muted-foreground">
            {size && <>{size.width} × {size.height} · {size.duration.toFixed(1)}s → </>}
            <strong className="text-foreground">{width} × {height} px</strong>
          </div>
          {axis && <label className="grid gap-1 text-xs">
            {axis === "vertical" ? "Vertical position" : "Horizontal position"} · {position}%
            <input aria-label="Frame position" type="range" min={0} max={100} value={position} className="h-6 w-full accent-primary" onChange={(e) => change({ position: Number(e.target.value) })}/>
          </label>}
        </div>
        {size && !valid && <p role="alert" className="text-sm">Choose a clip between 0.1 and 60 seconds long.</p>}
        {error && <p role="alert" className="text-sm">{error}</p>}
        {source && !size && error && <Button variant="outline" onClick={() => { setError(""); preview.current?.load(); }}>Reload clip</Button>}
        {busy ? (
          <div className="flex items-center gap-3">
            <div className="grid flex-1 gap-1 text-sm" role="status">
              {result ? "Saving to Library…" : "Reframing · " + progress + "%"}
              <progress aria-label="Export progress" max={100} value={result ? undefined : progress} className="h-2 w-full accent-primary"/>
            </div>
            <Button variant="outline" onClick={stop}>Stop</Button>
          </div>
        ) : result ? (
          <>
            <video playsInline controls src={result.url} aria-label="Exported clip" className="mx-auto max-h-[31dvh] max-w-full rounded-xl" />
            <div className="grid gap-2 sm:grid-cols-2">
              <Button asChild variant="outline"><a download={name} href={result.url}><Download/>Download {videoType.toUpperCase()}</a></Button>
              {result.saved ? <Button asChild><Link href={"/library?tab=uploads&open=" + encodeURIComponent(result.saved)}>Open in Library</Link></Button>
                : <Button onClick={() => void run()}>{error ? "Retry save" : "Save to Library"}</Button>}
            </div>
          </>
        ) : <Button className="h-11" onClick={() => void run()} disabled={!valid || !!upload}>{error && valid ? "Try again" : "Export clip"}</Button>}
      </DialogContent>
    </Dialog>
  );
}
