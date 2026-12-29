"use client";

import Image from "next/image";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, ArrowUpRight, Copy, Download, Loader2, Upload } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useHydrated, useViewer, type Asset } from "@/lib/api";
import { verifyColabResult } from "@/lib/gpu/colab-result";
import { checkColabOwner, colabMime, colabName, pairColab, type ColabProject } from "@/lib/gpu/colab-transport";
import { copyWithToast } from "@/lib/clipboard";
import { storedPath } from "@/lib/share";
import { sniffMedia } from "@/lib/sniff";
import { postFile } from "@/lib/upload";

type Session = Awaited<ReturnType<typeof pairColab>>;
type Studio = {
  kind: Session["info"]["kind"];
  project?: ColabProject;
  title: string;
  paired: boolean;
  enter: () => void;
  close: () => void;
};

type SavedResult = Asset & Awaited<ReturnType<typeof verifyColabResult>>;

const TASK_HINT = {
  image: "Choose Z-Image Turbo in step 1 to make a picture from text.",
  edit: "Choose Z-Image Turbo Restyle in step 1. Use one photo and describe the new look. This changes the whole image. Masks and extra references stay in the regular editor.",
  upscale: "Choose Real-ESRGAN x4+ in step 1. It enlarges one picture to four times its width and height.",
  video: "Choose Wan 2.2 TI2V 5B in step 1 for a three-second video. A single start frame is optional.",
  audio: "Choose ACE-Step 1.5 Turbo in step 1 for a 30-second instrumental. Vocals, covers, speech and sound effects stay in the regular studio.",
};

const PROJECT_HINT = {
  canvas: "Use the saved picture in Canvas. Open an Image input and choose Library. The notebook makes one picture at a time. The canvas graph stays local.",
  cinema: "Use the saved shot as a reference clip in Cinema. Open Blockout in a project and choose Library. Camera controls and timelines stay in Cinema.",
};

function Result({ asset, project }: { asset: SavedResult; project?: ColabProject }) {
  const preview = useRef<HTMLDivElement>(null);
  useEffect(() => {
    preview.current?.scrollIntoView({ block: "nearest" });
  }, [asset.id]);
  return (
    <div ref={preview} className="scroll-mb-24 space-y-3 rounded-2xl border bg-card p-3 sm:scroll-mb-6">
      {asset.kind === "audio"
        ? <audio controls src={asset.url} preload="metadata" aria-label="Colab instrumental" className="w-full" />
        : asset.kind === "video"
        ? <video controls playsInline src={asset.url} width={asset.width} height={asset.height} className="mx-auto h-auto max-h-[48dvh] w-auto max-w-full rounded-xl" />
        : <Image unoptimized src={asset.url} alt="Last Colab result" width={asset.width} height={asset.height}
            className="mx-auto h-auto max-h-[48dvh] w-auto max-w-full rounded-xl object-contain" />}
      {project && <p className="text-sm text-muted-foreground">{PROJECT_HINT[project]}</p>}
      <div className="flex flex-wrap gap-2">
        <Button asChild variant="secondary"><a href={`/editor?kind=${asset.kind}&media=${encodeURIComponent(asset.url)}`}>Open in Editor <ArrowUpRight /></a></Button>
        <Button asChild variant="outline"><a href={asset.url} download><Download /> Download</a></Button>
      </div>
    </div>
  );
}

export function ColabSource({ studio, initialPrompt = "", image }: {
  studio?: Studio; initialPrompt?: string; image?: string;
} = {}) {
  const hydrated = useHydrated();
  const query = useViewer();
  const viewer = hydrated ? query.data : undefined;
  const qc = useQueryClient();
  const code = useRef<HTMLInputElement>(null);
  const picture = useRef<HTMLInputElement>(null);
  const savedFile = useRef<HTMLInputElement>(null);
  const controller = useRef<AbortController | null>(null);
  const [session, setSession] = useState<Session>();
  const [prompt, setPrompt] = useState(initialPrompt);
  const [useImage, setUseImage] = useState(false);
  const [hasPicture, setHasPicture] = useState(false);
  const localImage = storedPath(image) ? image : undefined;
  const [busy, setBusy] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [note, setNote] = useState("");
  const [result, setResult] = useState<SavedResult>();
  const owner = viewer?.owner && !viewer.publicSignup;
  const launched = owner && !!window.opener && !window.opener.closed;
  useEffect(() => () => controller.current?.abort(), [owner]);

  async function connect() {
    if (busy || !code.current) return;
    const raw = code.current.value;
    code.current.value = "";
    const active = new AbortController();
    controller.current = active;
    setBusy(true);
    setNote("Connecting to Colab…");
    try {
      const paired = await pairColab(raw, active.signal, () => {
        setSession(undefined);
        setConfirmed(false);
        setHasPicture(false);
        setUseImage(false);
        setNote("Disconnected. Run step 5 and delete the runtime to release the GPU.");
      });
      active.signal.throwIfAborted();
      if (studio && (paired.info.kind !== studio.kind || paired.info.project !== studio.project)) {
        paired.stop();
        throw new Error("This notebook is set up for a different studio. Choose the matching task and pair again.");
      }
      setSession(paired);
      setNote("Keep this tab and Colab open.");
      studio?.enter();
    } catch (e) {
      if (!active.signal.aborted) setNote((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function save(file: File, signal: AbortSignal) {
    setNote("Checking the notebook result…");
    const dimensions = await verifyColabResult(file, signal);
    signal.throwIfAborted();
    setNote("Saving to your library…");
    await checkColabOwner();
    signal.throwIfAborted();
    const asset = await postFile(file, signal);
    setResult({ ...asset, ...dimensions });
    setNote("Saved in Library → Uploads.");
    for (const key of ["assets", "uploads", "library"]) void qc.invalidateQueries({ queryKey: [key] });
  }

  async function importResult(file: File) {
    if (!owner || busy || session) return;
    const active = new AbortController();
    controller.current = active;
    setBusy(true);
    setResult(undefined);
    try {
      const type = sniffMedia(new Uint8Array(await file.slice(0, 64).arrayBuffer()))?.contentType;
      if ((type !== "image/png" && type !== "video/mp4" && type !== "audio/mpeg") || (studio && type !== colabMime(studio.kind)))
        throw new Error("Select the original PNG, MP4 or MP3 downloaded in step 3 for this task.");
      await save(new File([file], colabName(type), { type }), active.signal);
    } catch (e) {
      if (!active.signal.aborted) setNote((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const pictureReady = useImage ? !!localImage : hasPicture;
  const needsPicture = session?.info.kind === "upscale" || session?.info.kind === "edit";
  const ready = session && (!needsPicture || pictureReady) &&
    (session.info.kind === "upscale" || (prompt.trim().length > 0 && prompt.length <= 2000));

  async function run() {
    const signal = controller.current?.signal;
    if (!session || !signal || !confirmed || !ready || busy) return;
    setBusy(true);
    setConfirmed(false);
    setResult(undefined);
    setNote("Running on Colab…");
    try {
      let input = picture.current?.files?.[0];
      if (useImage && localImage) {
        const response = await fetch(localImage, { redirect: "error", signal });
        if (!response.ok) throw new Error("That picture is no longer in your library.");
        const blob = await response.blob();
        input = new File([blob], "picture", { type: blob.type });
      }
      signal.throwIfAborted();
      const file = await session.run(session.info.kind === "upscale" ? "" : prompt, input);
      await save(file, signal);
    } catch (e) {
      if (!signal.aborted) setNote((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const status = <p role="status" className="text-[13px] leading-relaxed text-muted-foreground empty:hidden">{note}</p>;
  const setup = (
    <div className="min-w-0 space-y-4 text-[13px] leading-relaxed">
      {launched && (
        <div className="space-y-2">
          <label className="block font-medium" htmlFor="colab-code">Pair with step 4</label>
          <div className="flex gap-2">
            <Input id="colab-code" ref={code} type="password" autoComplete="off" maxLength={1024} className="h-10 min-w-0"
              placeholder="Pairing code" aria-label="Colab pairing code" disabled={busy} />
            <Button type="button" className="h-10" disabled={busy} onClick={connect}>Connect</Button>
          </div>
          <p className="text-muted-foreground">Codes expire after two minutes. Pair only with paid units left.</p>
        </div>
      )}
      {status}
      {result && <Result asset={result} project={studio?.project} />}
      <div className="space-y-3 rounded-xl border bg-muted/40 p-4">
        <p className="font-medium">Run the notebook</p>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="secondary"><a href="/api/gpu/colab" download><Download /> Notebook</a></Button>
          <Button asChild variant="outline"><a href="https://colab.research.google.com/" target="_blank" rel="noreferrer">Open Colab <ArrowUpRight /></a></Button>
        </div>
        <p>Choose File → Upload notebook, select a GPU and run steps 1 and 2. For notebook use, run step 3 and download the result.</p>
        <p>{studio ? TASK_HINT[studio.kind] : "Start with Z-Image Turbo for a picture from text."}</p>
        {studio?.project && <p>{PROJECT_HINT[studio.project]}</p>}
        <p className="text-muted-foreground">On a free plan or with no units left, use step 3 only. Stop with step 5 and delete the runtime in Colab.</p>
        {owner && (
          <>
            <input hidden type="file" ref={savedFile} aria-label="Notebook result"
              accept={studio ? colabMime(studio.kind) : "image/png,video/mp4,audio/mpeg"}
              onChange={e => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (file) void importResult(file);
              }} />
            <Button type="button" variant="outline" disabled={busy} onClick={() => savedFile.current?.click()}><Upload /> Import step 3 result</Button>
          </>
        )}
      </div>
      {owner ? (
        <div className="space-y-2 text-muted-foreground">
          <p>With paid units left, copy your studio address into step 4.</p>
          {studio?.project && <p>Set <strong>Open in</strong> to <strong>{studio.title}</strong> in step 4.</p>}
          <Button type="button" variant="outline" className="h-10 w-full justify-between gap-2"
            aria-label="Copy studio address" onClick={() => void copyWithToast(window.location.origin, "Studio address copied")}>
            Copy studio address<Copy />
          </Button>
          <p>Copy the pairing code and choose Open local studio. Paste it in the tab that opens.</p>
          <details>
            <summary className="cursor-pointer py-2 hover:text-foreground">Advanced</summary>
            <code className="text-xs wrap-anywhere text-foreground">{window.location.origin}</code>
          </details>
        </div>
      ) : <p>Pairing needs a private local studio and its owner.</p>}
    </div>
  );

  if (studio && !studio.paired) return (
    <Dialog open onOpenChange={show => { if (!show) studio.close(); }}>
      <DialogContent className="max-h-[88dvh] min-w-0 grid-cols-[minmax(0,1fr)] overflow-y-auto rounded-2xl sm:max-w-md sm:p-6">
        <DialogHeader className="pr-6">
          <DialogTitle>Google Colab · {studio.title}</DialogTitle>
          <DialogDescription>Use your notebook GPU for this task. Pairing changes only this tab.</DialogDescription>
        </DialogHeader>
        {setup}
      </DialogContent>
    </Dialog>
  );

  if (!studio && !session) return setup;
  const kind = session?.info.kind;
  const takesPicture = kind === "upscale" || kind === "edit" || kind === "video";
  const workspace = (
    <section data-colab-workspace={studio ? "" : undefined} aria-label="Google Colab workspace" className={studio ? "mx-auto w-full max-w-[760px] min-w-0 space-y-5 px-4 py-5 sm:px-6 sm:py-10" : "space-y-4"}>
      {studio && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="font-heading text-2xl">{studio.title} <span className="text-brand-text">· Colab</span></h1>
          <Button type="button" variant="ghost" disabled={busy} onClick={studio.close}>
            <ArrowLeft /> {session ? <span>Disconnect<span className="hidden sm:inline"> and return</span></span> : "Back to studio"}
          </Button>
        </div>
      )}
      {session && (
        <div className="min-w-0 space-y-4 rounded-3xl border bg-card p-4 shadow-sm sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="min-w-0 font-medium wrap-anywhere">{session.info.name}</p>
            <span className="inline-flex min-w-0 items-center gap-2 rounded-xl bg-brand-faint px-3 py-1.5 text-xs text-brand-text wrap-anywhere">
              <span className="size-1.5 shrink-0 rounded-full bg-current" />{session.info.gpu}
            </span>
          </div>
          <p className="text-sm text-muted-foreground">Only this job uses the notebook. Its model and settings come from step 1. Your regular studio draft stays here.</p>
          {kind === "edit" && (
            <p className="text-sm text-muted-foreground">Restyle uses a single picture and changes the whole image. It sends no masks or extra references.</p>
          )}
          {kind === "audio" && <p className="text-sm text-muted-foreground">{TASK_HINT.audio}</p>}
          {studio?.project && <p className="text-sm text-muted-foreground">{PROJECT_HINT[studio.project]}</p>}
          {kind !== "upscale" && (
            <div>
              <Textarea aria-label="Colab prompt" className="min-h-32 resize-y text-base" disabled={busy}
                placeholder={kind === "audio" ? "Describe the style, mood and instruments" : kind === "video" ? "Describe the shot and movement" : kind === "edit" ? "Describe the final look of your picture" : "Describe the image"}
                maxLength={2000} value={prompt} onChange={e => { setPrompt(e.target.value); setConfirmed(false); }} />
              <p className="mt-1 text-right text-xs text-muted-foreground">{prompt.length} / 2000</p>
            </div>
          )}
          {takesPicture && localImage && (
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={useImage} disabled={busy}
                onChange={e => { setUseImage(e.target.checked); setHasPicture(false); setConfirmed(false); }} />
              Send the studio picture to Colab
            </label>
          )}
          {takesPicture && !useImage && (
            <label className="flex flex-col gap-2 text-sm">
              {kind === "video" ? "Start frame (optional)" : kind === "edit" ? "Picture to restyle" : "Picture to enlarge"}
              <Input type="file" className="h-10 py-2" disabled={busy} ref={picture} accept="image/png,image/jpeg,image/webp"
                onChange={e => { setConfirmed(false); setHasPicture(!!e.target.files?.length); }} />
              <span className="block text-xs text-muted-foreground">PNG, JPEG or WebP up to 8 MB, 2 megapixels and 2048 pixels per side.</span>
            </label>
          )}
          <label className="flex cursor-pointer items-start gap-2.5 border-t pt-4 text-sm">
            <input className="mt-0.5 size-4 shrink-0 accent-primary" type="checkbox" checked={confirmed} disabled={busy} onChange={e => setConfirmed(e.target.checked)} />
            I checked my paid Colab balance and have units left.
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" className="h-11 flex-1 rounded-full max-[399px]:basis-full" disabled={busy || !confirmed || !ready} onClick={run}>
              {busy && <Loader2 className="animate-spin" />} Run on Colab
            </Button>
            <Button type="button" className="h-11 rounded-full max-[399px]:w-full" variant="outline" onClick={() => controller.current?.abort()}>Stop and disconnect</Button>
          </div>
          <p className="text-xs leading-relaxed text-muted-foreground">Stop when units run out. Run step 5 and delete the runtime to release the GPU.</p>
        </div>
      )}
      {status}
      {result && <Result asset={result} project={studio?.project} />}
    </section>
  );
  if (!studio?.project) return workspace;
  return (
    <Dialog open onOpenChange={show => { if (!show && !busy) studio.close(); }}>
      <DialogContent showCloseButton={false} className="max-h-[88dvh] min-w-0 grid-cols-[minmax(0,1fr)] overflow-y-auto p-0 sm:max-w-2xl">
        <DialogHeader className="sr-only">
          <DialogTitle>{studio.title} on Colab</DialogTitle>
          <DialogDescription>{PROJECT_HINT[studio.project]}</DialogDescription>
        </DialogHeader>
        {workspace}
      </DialogContent>
    </Dialog>
  );
}
