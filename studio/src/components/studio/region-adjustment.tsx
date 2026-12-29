"use client";

import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { uploadFile, useIsAccount } from "@/lib/api";
import { frameHandOffs } from "@/lib/output-actions";
import { gradeSelection, REGION_LOOKS, type RegionLook } from "@/lib/region-grade";
import { CompareSlider } from "./compare-slider";

type Layers = [HTMLImageElement, HTMLImageElement];
type Settings = { look: RegionLook; amount: number; outside: boolean };
const starting: Settings = { look: "Monochrome", amount: 100, outside: false };

async function picture(url: string) {
  const image = new Image();
  image.crossOrigin = "anonymous";
  image.src = url;
  await image.decode();
  return image;
}

/** Preview at screen size, then process the original in strips to limit peak working memory. */
async function render([source, mask]: Layers, settings: Settings, preview: boolean) {
  const w = source.naturalWidth, h = source.naturalHeight;
  if (mask.naturalWidth !== w || mask.naturalHeight !== h) throw new Error("Repaint the area on this picture.");
  const scale = preview ? Math.min(1, 1280 / Math.max(w, h)) : 1;
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(w * scale));
  canvas.height = Math.max(1, Math.round(h * scale));
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  const stripe = document.createElement("canvas");
  stripe.width = canvas.width;
  stripe.height = Math.min(canvas.height, 256);
  const brush = stripe.getContext("2d", { willReadFrequently: true });
  if (!ctx || !brush) throw new Error("Try a smaller image and paint again.");
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  let changed = false;
  for (let y = 0; y < canvas.height; y += stripe.height) {
    const height = Math.min(stripe.height, canvas.height - y);
    brush.clearRect(0, 0, stripe.width, stripe.height);
    brush.drawImage(mask, 0, -y, canvas.width, canvas.height);
    const selection = brush.getImageData(0, 0, canvas.width, height).data;
    const pixels = ctx.getImageData(0, y, canvas.width, height);
    const graded = gradeSelection(pixels.data, selection, settings.look, settings.amount, settings.outside, true);
    if (!graded) continue;
    changed = true;
    pixels.data.set(graded);
    ctx.putImageData(pixels, 0, y);
  }
  if (!changed) throw new Error("No visible pixels selected. Switch the area or paint again.");
  const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, "image/png"));
  canvas.width = stripe.width = 0;
  if (!blob) throw new Error("Try a smaller image and paint again.");
  return new File([blob], "selection.png", { type: "image/png" });
}

function Adjustment({ image, mask, busy, onBusy }: { image: string; mask: string; busy: boolean; onBusy: (busy: boolean) => void }) {
  const account = useIsAccount();
  const client = useQueryClient();
  const [settings, setSettings] = useState(starting);
  const [layers, setLayers] = useState<Layers>();
  const [attempt, retry] = useState(0);
  const [preview, setPreview] = useState<{ url: string; for: Settings }>();
  const [error, setError] = useState("");
  const [saved, setSaved] = useState<{ url?: string }>();
  const uploaded = useRef<{ settings: Settings; url: string } | null>(null);
  useEffect(() => {
    let disposed = false;
    Promise.all([picture(image), picture(mask)]).then(pair => {
      if (!disposed) setLayers(pair);
    }, () => {
      if (!disposed) setError("Couldn’t open the picture or selection. Retry or choose the picture again.");
    });
    return () => { disposed = true; };
  }, [image, mask, attempt]);

  useEffect(() => {
    if (!layers) return;
    let disposed = false;
    let url = "";
    const timeout = setTimeout(() => {
      render(layers, settings, true).then(file => {
        if (disposed) return;
        url = URL.createObjectURL(file);
        setPreview({ url, for: settings });
      }, e => {
        if (!disposed) setError(e.message || "Choose a smaller picture and try again.");
      });
    }, 80);
    return () => {
      disposed = true;
      clearTimeout(timeout);
      if (url) URL.revokeObjectURL(url);
    };
  }, [layers, settings]);

  const update = (patch: Partial<Settings>) => {
    setSettings(old => ({ ...old, ...patch }));
    setSaved(undefined);
    setError("");
  };
  const ready = !!preview && preview.for === settings;
  const save = async (download: boolean) => {
    if (!layers || !ready || busy) return;
    onBusy(true);
    setError("");
    try {
      if (download || uploaded.current?.settings !== settings) {
        const file = await render(layers, settings, false);
        if (download) {
          const a = document.createElement("a");
          a.href = URL.createObjectURL(file);
          a.download = file.name;
          a.click();
          setTimeout(() => URL.revokeObjectURL(a.href), 30000);
          return;
        }
        const asset = await uploadFile(file, { kinetic: account });
        uploaded.current = { settings, url: asset.url };
      }
      const response = await fetch("/api/generations/local", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          feature: "edit", op: "grade", modelId: "local-color-grade",
          prompt: `${settings.look} at ${settings.amount}% ${settings.outside ? "outside" : "inside"} the painted area`,
          inputs: { images: [image] }, params: { extra: { selectionGrade: settings } },
          output: { url: uploaded.current.url, kind: "image", contentType: "image/png" },
        }),
      });
      const result = await response.json();
      if (!response.ok) {
        setError(result.error || "Couldn’t save. Your selection is safe. Retry or download a PNG.");
        return;
      }
      setSaved({ url: result.status === "succeeded" ? result.outputs[0]?.url : undefined });
      for (const key of ["generations", "library", "library-facets", "assets"]) void client.invalidateQueries({ queryKey: [key] });
    } catch {
      setError("Couldn’t finish. Check your connection and retry, or download a PNG.");
    } finally {
      onBusy(false);
    }
  };
  const animate = saved?.url ? frameHandOffs(saved.url).find(action => action.id === "animate")?.href : undefined;
  return <>
    <DialogHeader>
      <DialogTitle>Adjust the painted area</DialogTitle>
      <DialogDescription>Drag the divider to compare. This edit runs in your browser and keeps the original.</DialogDescription>
    </DialogHeader>
    <div className="grid h-[min(40svh,480px)] place-items-center overflow-hidden rounded-xl bg-muted">
      {preview ? <CompareSlider before={image} after={preview.url} fill alt="Adjusted picture" /> : <span role="status">{error ? "Preview unavailable" : "Preparing preview…"}</span>}
    </div>
    <fieldset className="space-y-3" disabled={busy}>
      <div className="flex flex-wrap gap-1.5">
        {REGION_LOOKS.map(look => <Button key={look} type="button" className="min-h-10" aria-pressed={settings.look === look}
          variant={settings.look === look ? "default" : "outline"} onClick={() => update({ look })}>{look}</Button>)}
      </div>
      <label className="flex h-10 items-center gap-3 text-sm">Strength
        <input aria-label="Strength" className="h-full min-w-0 flex-1 accent-primary" type="range" min={1} max={100} value={settings.amount} onChange={e => update({ amount: Number(e.target.value) })}/>
        <span className="w-10 text-right tabular-nums">{settings.amount}%</span>
      </label>
      <label className="flex min-h-10 items-center gap-2 text-sm">
        <input type="checkbox" className="size-4 accent-primary" checked={settings.outside} onChange={e => update({ outside: e.target.checked })}/>
        Adjust outside the selection
      </label>
    </fieldset>
    {error && <div role="alert" className="text-sm text-destructive">{error}
      {!layers && <Button type="button" variant="outline" onClick={() => { setError(""); retry(n => n + 1); }}>Retry</Button>}
    </div>}
    <div className="flex flex-wrap items-center justify-end gap-2">
      <Button type="button" variant="outline" disabled={!ready || busy} className="min-h-11" onClick={() => save(true)}>Download PNG</Button>
      {saved ? <>
        <span role="status" className="text-sm">{saved.url ? "Saved" : "Sent for review"}</span>
        {animate && <Button asChild className="min-h-11"><a href={animate}>Open in Video</a></Button>}
      </> : <Button type="button" disabled={!ready || busy} className="min-h-11" onClick={() => save(false)}>
        {busy ? "Working…" : error && ready ? "Retry save" : account ? "Save to my runs" : "Save to Library"}
      </Button>}
    </div>
  </>;
}

export function RegionAdjustment({ image, mask }: { image: string; mask: string }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  return <>
    <button type="button" onClick={() => setOpen(true)} aria-label="Adjust painted area"
      className="flex size-14 shrink-0 flex-col items-center justify-center gap-1 rounded-xl border border-border bg-muted hover:border-primary">
      <SlidersHorizontal className="size-4"/><span className="text-[10px] font-medium">Adjust</span>
    </button>
    <Dialog open={open} onOpenChange={next => !busy && setOpen(next)}>
      <DialogContent className="max-h-[94svh] gap-3 overflow-y-auto sm:max-w-2xl">
        {open && <Adjustment image={image} mask={mask} busy={busy} onBusy={setBusy}/>}
      </DialogContent>
    </Dialog>
  </>;
}
