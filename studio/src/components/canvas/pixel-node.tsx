"use client";

import { Download, Play, RotateCcw, Square } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { toast } from "sonner";
import { checkPixelFiles, checkSprite, drawSprite, pixelSpecs, remainingBytes, type PixelProgress } from "@/components/studio/pixel-client";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { pixelInput } from "@/lib/canvas-pixel";
import { ancestors, type CanvasGraph, type CanvasNodeData } from "@/lib/catalog/canvas";
import { plainErrorMessage } from "@/lib/network-error";
import { postFile } from "@/lib/upload";
import { useEditorActions, useEditorGlobals, useEditorSnapshot } from "./canvas-context";
import { KINETIC_BUSY_EVENT, KINETIC_STOP_EVENT } from "./kinetic-node";

const RUN = "fuobe:canvas-pixel";
const mb = (bytes: number) => Math.ceil(bytes / 100_000) / 10 + " MB";
type Job = { canvasId: string; id: string; force: boolean; result?: Promise<boolean> };

/** Serialize browser inference and only start a dependent title after its PNG is available. */
export async function drawCanvasSprites(graph: CanvasGraph, canvasId: string, targets?: string[], force?: boolean) {
  const upstream = targets && ancestors(graph, targets);
  for (const node of graph.nodes) {
    if (node.type !== "pixel" || (targets && !targets.includes(node.id) && !upstream?.has(node.id))) continue;
    const job: Job = { canvasId, id: node.id, force: !!force && (!targets || targets.includes(node.id)) };
    window.dispatchEvent(new CustomEvent(RUN, { detail: job }));
    if (!job.result) {
      toast.error("The sprite step is still opening. Try Run all again.");
      return false;
    }
    if (!(await job.result)) return false;
  }
  return true;
}

const inputStyle = "nodrag mt-1 block h-10 w-full min-w-0 rounded-lg border bg-background px-2.5 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring";

export function PixelNodeBody({ id, data }: { id: string; data: CanvasNodeData }) {
  const actions = useEditorActions();
  const globals = useEditorGlobals();
  const { canvasId, visitor } = globals;
  const panel = globals.kineticPanels?.get(id);
  const { graph } = useEditorSnapshot();
  const input = pixelInput(graph, id, data);
  const [files, setFiles] = useState<File[]>([]);
  const [error, setError] = useState<string>();
  const [progress, setProgress] = useState<PixelProgress>();
  const abort = useRef<AbortController | null>(null);
  const [ask, setAsk] = useState<{ bytes: number; resolve: (answer: boolean) => void }>();
  const missing = remainingBytes(files);
  const locked = !!progress || (globals.readOnly && !panel);
  const draw = useCallback(async (force: boolean) => {
    if (visitor || abort.current) return false;
    const g = actions.getGraph();
    const current = g.nodes.find(n => n.id === id);
    if (!current) return false;
    const { caption, seed, result, signature } = pixelInput(g, id, current.data);
    const ctl = new AbortController();
    abort.current = ctl;
    const mark = (active: boolean) => window.dispatchEvent(new CustomEvent(KINETIC_BUSY_EVENT, { detail: { canvasId, id, active } }));
    mark(true);
    setError(undefined);
    try {
      checkSprite(caption, seed);
      if (!force && result) {
        const ready = await fetch(result, { method: "HEAD", signal: ctl.signal });
        if (ready.ok) return true;
      }
      setProgress({ label: "Preparing the sprite", fraction: 0 });
      if (missing) {
        const approved = await new Promise<boolean>(resolve => {
          ctl.signal.addEventListener("abort", () => resolve(false), { once: true });
          setAsk({ bytes: missing, resolve });
        });
        setAsk(undefined);
        if (!approved) return false;
      }
      const png = await drawSprite({ caption, seed, files, approvedBytes: missing, signal: ctl.signal, progress: setProgress });
      setProgress({ label: "Saving PNG to Library", fraction: 1 });
      const asset = await postFile(png, ctl.signal);
      ctl.signal.throwIfAborted();
      const latest = actions.getGraph();
      const node = latest.nodes.find(n => n.id === id);
      if (!node || pixelInput(latest, id, node.data).signature !== signature) throw new Error("The description changed. Run the step again.");
      actions.update(id, { url: asset.url, pixelSignature: signature }, { step: true });
      // Let the editor publish the new graph before Kinetic reads the photo.
      await new Promise(resolve => requestAnimationFrame(() => setTimeout(resolve, 0)));
      return !ctl.signal.aborted;
    } catch (err) {
      if (!ctl.signal.aborted) {
        const message = plainErrorMessage(err, "Couldn't draw the sprite. Try again.");
        setError(message);
        toast.error(message);
      }
      return false;
    } finally {
      abort.current = null;
      setProgress(undefined);
      mark(false);
    }
  }, [id, canvasId, visitor, actions, files, missing]);

  useEffect(() => {
    const run = (e: Event) => {
      const job = (e as CustomEvent<Job>).detail;
      if (job?.id === id && job.canvasId === canvasId) job.result = draw(job.force);
    };
    const stop = (e: Event) => {
      if ((e as CustomEvent).detail?.canvasId === canvasId) abort.current?.abort();
    };
    window.addEventListener(RUN, run);
    window.addEventListener(KINETIC_STOP_EVENT, stop);
    return () => {
      window.removeEventListener(RUN, run);
      window.removeEventListener(KINETIC_STOP_EVENT, stop);
      abort.current?.abort();
    };
  }, [draw, id, canvasId]);

  const controls = (
    <div className="space-y-2.5 p-3 text-[12px]">
      <p className="text-muted-foreground">Mini Pixel Art · 16 × 16 · Runs in this browser</p>
      {!input.source && (
        <label className="block">Object
          <input className={inputStyle} value={data.prompt ?? ""} maxLength={200} placeholder="A green cactus" disabled={locked} onChange={e => actions.update(id, { prompt: e.target.value })} />
        </label>
      )}
      <label className="block">Seed
        <input className={inputStyle} inputMode="numeric" value={input.seed < 0 ? "" : input.seed} disabled={locked} onChange={e => {
          if (/^\d{0,10}$/.test(e.target.value)) actions.update(id, { params: { seed: e.target.value ? Number(e.target.value) : -1 } });
        }} />
      </label>
      {input.result && (
        <div className="rounded-lg border bg-muted p-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={input.result} alt={input.caption} data-canvas-sprite width={128} height={128} className="mx-auto [image-rendering:pixelated]" />
          <a href={input.result + "?download=sprite-" + input.seed + ".png"} download className="nodrag flex h-10 items-center justify-center gap-2 font-medium">
            <Download className="size-4" /> Download PNG
          </a>
        </div>
      )}
      {!visitor && <>
        <details className="nodrag rounded-lg border px-2.5">
          <summary className="cursor-pointer py-3 font-medium">Advanced · Local files</summary>
          <p>Choose all five original files together to work offline.</p>
          <ul className="my-2 space-y-0.5 break-all text-muted-foreground">
            {pixelSpecs.map(s => <li key={s.name}>{s.name}</li>)}
          </ul>
          <input type="file" multiple disabled={locked} className="mb-3 block w-full text-xs file:mr-2 file:rounded-md file:bg-muted file:px-2 file:py-2" aria-label="Local pixel art files" onChange={e => {
            const selected = Array.from(e.target.files ?? []);
            try {
              checkPixelFiles(selected);
              setFiles(selected);
              setError(undefined);
            } catch (err) {
              setFiles([]);
              e.target.value = "";
              setError(plainErrorMessage(err, "Check the selected files."));
            }
          }} />
        </details>
        <p className="text-muted-foreground">{missing ? "First use · up to " + mb(missing) : "All five files local"}</p>
        {progress && <div data-sprite-progress>
          <span role="status">{progress.label}</span>
          <progress aria-label="Sprite progress" className="block h-1.5 w-full accent-primary" value={progress.fraction} max={1} />
        </div>}
        <Button type="button" className="nodrag h-10 w-full" disabled={!progress && locked} onClick={() => progress ? abort.current?.abort() : void draw(true)}>
          {progress ? <><Square /> Stop</> : error ? <><RotateCcw /> Retry</> : <><Play /> Draw sprite</>}
        </Button>
        {error && <p role="alert" className="text-destructive">{error}</p>}
        <Dialog open={!!ask} onOpenChange={open => { if (!open) ask?.resolve(false); }}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Get Pixel art ready</DialogTitle>
              <DialogDescription>Download up to {mb(ask?.bytes ?? missing)} of model and runtime files from Hugging Face and jsDelivr. The browser checks each file and can reuse it next time. Your prompt stays in this studio.</DialogDescription>
            </DialogHeader>
            <p className="text-sm text-muted-foreground">Mini Pixel Art L-P1 and ONNX Runtime Web use the MIT license. Already have the files? Cancel and open Advanced on the Pixel art step.</p>
            <DialogFooter>
              <Button variant="outline" onClick={() => ask?.resolve(false)}>Cancel</Button>
              <Button onClick={() => ask?.resolve(true)}>Download and draw</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </>}
    </div>
  );
  return panel ? createPortal(controls, panel) : controls;
}
