"use client";

import { Download, Layers3, Loader2, RotateCcw } from "lucide-react";
import { createElement, useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { PLATE_MM, RELIEF_DEFAULTS, photoRelief, printRelief, reliefSampleSize, reliefSettings, type ReliefPhoto } from "@/lib/av/photo-relief";
import { imageSize } from "@/lib/image-size";
import { loadModelViewer, TURNTABLE_BACKDROP, viewerLook } from "./model-viewer";

const MEMORY = "fuobe.photoRelief.settings";

async function readPhoto(file: File): Promise<ReliefPhoto> {
  if (!["image/jpeg", "image/webp", "image/png"].includes(file.type))
    throw new Error("Choose a PNG, JPEG or WebP photo.");
  const dimensions = imageSize(new Uint8Array(await file.slice(0, 512 * 1024).arrayBuffer()));
  if (!dimensions) throw new Error("This photo could not be read. Choose a different photo.");
  reliefSampleSize(dimensions.width, dimensions.height);
  const image = await createImageBitmap(file).catch(() => null);
  if (!image) throw new Error("This photo could not be decoded. Try saving it as a PNG.");
  try {
    const size = reliefSampleSize(image.width, image.height);
    const canvas = Object.assign(document.createElement("canvas"), { width: size.columns, height: size.rows });
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Your browser cannot read this image. Try another browser.");
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(image, 0, 0, size.columns, size.rows);
    return { ...size, pixels: ctx.getImageData(0, 0, size.columns, size.rows).data };
  } finally {
    image.close();
  }
}

type Relief = ReturnType<typeof photoRelief>;

/** The display mesh stands vertically, measured in metres as required by glTF. */
async function glbBytes(mesh: Relief) {
  const [three, { GLTFExporter }] = await Promise.all([import("three"), import("three/examples/jsm/exporters/GLTFExporter.js")]);
  const geometry = new three.BufferGeometry();
  const material = new three.MeshStandardMaterial({ color: "#d38b57", metalness: 0.26, roughness: 0.63 });
  try {
    geometry.setAttribute("position", new three.BufferAttribute(mesh.positions.slice(), 3));
    geometry.setIndex(new three.BufferAttribute(mesh.indices, 1));
    geometry.translate(-mesh.width / 2, -mesh.height / 2, -mesh.highest / 2);
    geometry.scale(0.001, 0.001, 0.001);
    geometry.computeVertexNormals();
    const object = new three.Mesh(geometry, material);
    object.name = "Photo relief";
    const bytes = await new GLTFExporter().parseAsync(object, { binary: true });
    if (!(bytes instanceof ArrayBuffer)) throw new Error("The 3D preview could not be created.");
    return bytes;
  } finally {
    geometry.dispose();
    material.dispose();
  }
}

function ReliefPreview({ mesh }: { mesh: Relief }) {
  const [render, setRender] = useState<{ mesh: Relief; url?: string }>();
  const [viewer, setViewer] = useState<HTMLElement | null>(null);
  const [failed, setFailed] = useState<string>();
  const url = render?.mesh === mesh ? render.url : undefined;
  useEffect(() => {
    let live = true;
    let src: string | undefined;
    // Rebuild once after a slider drag. Discard responses to earlier settings.
    const timer = window.setTimeout(async () => {
      try {
        const bytes = await glbBytes(mesh);
        if (!live) return;
        src = URL.createObjectURL(new Blob([bytes], { type: "model/gltf-binary" }));
        const link = src;
        setRender({ mesh, url: link });
        await loadModelViewer().catch(() => { if (live) setFailed(link); });
      } catch {
        if (live) setRender({ mesh });
      }
    }, 120);
    return () => {
      live = false;
      clearTimeout(timer);
      if (src) URL.revokeObjectURL(src);
    };
  }, [mesh]);
  useEffect(() => {
    if (!viewer || !url) return;
    const onError = () => setFailed(url);
    viewer.addEventListener("error", onError);
    return () => viewer.removeEventListener("error", onError);
  }, [url, viewer]);
  return (
    <div className="space-y-2">
      <div className="relative grid h-52 place-items-center overflow-hidden rounded-xl bg-muted sm:h-[300px]">
        {render?.mesh !== mesh ? (
          <Loader2 className="size-5 animate-spin" aria-label="Building surface" />
        ) : !url || failed === url ? (
          <p role="status" className="px-4 text-center text-sm">The interactive preview could not load. You can still save the print files.</p>
        ) : createElement("model-viewer", {
          ref: setViewer,
          src: url,
          alt: "Raised photo surface",
          loading: "eager",
          "camera-controls": "",
          "interaction-prompt": "none",
          ...viewerLook("metal"),
          "camera-orbit": "25deg 62deg 142%",
          style: { width: "100%", height: "100%", background: TURNTABLE_BACKDROP },
        })}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <span aria-live="polite" className="tabular-nums">
          {[mesh.width, mesh.height, mesh.highest].map(v => Math.round(v * 10) / 10).join(" × ")} mm
        </span>
        {url && <a download="photo-relief.glb" className="inline-flex min-h-9 items-center gap-1 rounded-full border px-3 text-foreground hover:bg-muted" href={url}><Download className="size-3.5" /> Save GLB</a>}
      </div>
    </div>
  );
}

function ReliefPanel() {
  const [settings, setSettings] = useState(() => {
    try { return reliefSettings(localStorage.getItem(MEMORY)); } catch { return RELIEF_DEFAULTS; }
  });
  const [photo, setPhoto] = useState<ReliefPhoto>();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const mesh = useMemo(() => photo && photoRelief(photo, settings), [photo, settings]);
  useEffect(() => {
    try { localStorage.setItem(MEMORY, JSON.stringify(settings)); } catch {}
  }, [settings]);
  const choose = async (file: File) => {
    setBusy(true);
    setMessage("");
    try { setPhoto(await readPhoto(file)); }
    catch (error) { setMessage(error instanceof Error ? error.message : "Choose another photo."); }
    finally { setBusy(false); }
  };
  const save = (format: "stl" | "3mf") => {
    if (!mesh) return;
    try {
      const data = printRelief(mesh, format);
      const url = URL.createObjectURL(new Blob([data.slice().buffer], { type: format === "stl" ? "model/stl" : "model/3mf" }));
      const link = Object.assign(document.createElement("a"), { href: url, download: `photo-relief.${format}` });
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch { setMessage("Could not save this surface. Try a smaller photo."); }
  };
  return (
    <div className="grid min-w-0 gap-4 sm:grid-cols-[minmax(0,1fr)_240px]">
      {mesh ? <ReliefPreview mesh={mesh} /> : (
        <button type="button" onClick={() => input.current?.click()} disabled={busy} className="flex min-h-40 flex-col items-center justify-center gap-2 rounded-xl border border-dashed bg-muted/40 text-sm hover:bg-muted sm:min-h-72">
          <Layers3 className="size-7 text-primary" />
          {busy ? "Reading photo…" : "Choose a photo"}
          <span className="text-xs text-muted-foreground">PNG, JPEG or WebP</span>
        </button>
      )}
      <div className="min-w-0 space-y-3">
        <input type="file" hidden ref={input} aria-label="Relief photo" accept="image/png,image/jpeg,image/webp" onChange={event => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) void choose(file);
        }} />
        {message && <p role="alert" className="text-sm text-destructive">{message}</p>}
        {mesh && <Button type="button" disabled={busy} variant="outline" className="w-full" onClick={() => input.current?.click()}>Change photo</Button>}
        {(["length", "rise"] as const).map(key => (
          <label key={key} className="grid gap-1 text-sm">
            <span className="flex justify-between gap-2">
              {key === "length" ? "Longest side" : "Relief depth"}
              <span className="tabular-nums">{settings[key]} mm</span>
            </span>
            <input type="range" className="h-8 w-full accent-primary" min={key === "length" ? 40 : 1} max={key === "length" ? 200 : 20}
              value={settings[key]} aria-label={key === "length" ? "Longest side" : "Relief depth"} aria-valuetext={settings[key] + " mm"}
              onChange={event => setSettings({ ...settings, [key]: Number(event.target.value) })} />
          </label>
        ))}
        <div className="flex items-center justify-between gap-3">
          <label className="inline-flex items-center gap-2 text-sm">
            <input type="checkbox" className="size-4 accent-primary" checked={settings.invert} onChange={e => setSettings({ ...settings, invert: e.target.checked })} />
            Raise dark areas
          </label>
          <Button type="button" variant="ghost" size="icon-sm" aria-label="Reset relief settings" onClick={() => setSettings(RELIEF_DEFAULTS)}><RotateCcw /></Button>
        </div>
        <p className="text-xs text-muted-foreground">The print files include a flat {PLATE_MM} mm base. Only these settings are saved on this device.</p>
        <div className="grid grid-cols-2 gap-2">
          {(["stl", "3mf"] as const).map(format => (
            <Button type="button" key={format} disabled={!mesh || busy} onClick={() => save(format)}>
              <Download /> {format.toUpperCase()}
            </Button>
          ))}
        </div>
      </div>
    </div>
  );
}

export function PhotoRelief({ disabled }: { disabled: boolean }) {
  return (
    <div className="mx-auto mt-3 flex justify-center">
      <Dialog>
        <DialogTrigger asChild>
          <Button type="button" disabled={disabled} variant="outline" className="min-h-10 rounded-full"><Layers3 /> Photo relief · On this device</Button>
        </DialogTrigger>
        <DialogContent className="max-h-[90dvh] overflow-auto sm:max-w-[740px]">
          <DialogHeader>
            <DialogTitle>Photo relief</DialogTitle>
            <DialogDescription>Turn brightness into a raised surface with a flat back. Your photo stays in this browser.</DialogDescription>
          </DialogHeader>
          <ReliefPanel />
        </DialogContent>
      </Dialog>
    </div>
  );
}
