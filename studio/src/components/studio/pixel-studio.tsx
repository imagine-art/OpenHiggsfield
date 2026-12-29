"use client";

import { ArrowLeft, Dices, Download, Grid2x2, HardDrive, Layers, Sparkles } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { PhoneNavButton } from "@/components/nav/phone-nav-button";
import { Button } from "@/components/ui/button";
import { useHydrated } from "@/lib/api";
import { postFile } from "@/lib/upload";
import { paletteFile, spriteModel, vocabFile, words } from "@/lib/pixel-art";
import { mb, RUNTIME } from "@/components/audio-tools/voice/model-runtime.js";

const specs = [spriteModel.files.wasm, paletteFile, vocabFile, RUNTIME.lib, RUNTIME.wasm];
const filename = (spec: typeof specs[number]) => spec.url.split("/").pop()!;
const examples = ["Blue flame in a brass lantern", "Red fox curled up", "Cactus in a clay pot"];
const chip = "rounded-full border px-3 py-2 text-xs hover:bg-accent transition-colors";
type Result = { png: File; url: string; seed: number; caption: string };

async function makePng(rgba: Uint8ClampedArray<ArrayBuffer>, seed: number, caption: string) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 16;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas is unavailable.");
  ctx.putImageData(new ImageData(rgba, 16, 16), 0, 0);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!blob) throw new Error("Could not encode PNG.");
  const png = new File([blob], `sprite-${seed}.png`, { type: "image/png" });
  return { png, url: URL.createObjectURL(png), seed, caption };
}

export function PixelStudio() {
  const [caption, setCaption] = useState("");
  const [seed, setSeed] = useState("42");
  const [files, setFiles] = useState<File[]>([]);
  const [error, setError] = useState("");
  const [progress, setProgress] = useState<{ label: string; fraction: number } | null>(null);
  const [result, setResult] = useState<Result>();
  const [save, setSave] = useState<"new" | "saving" | "saved">("new");
  const worker = useRef<Worker | null>(null);
  const count = words(caption).length;
  const remaining = specs.filter((s) => !files.some((f) => f.name === filename(s))).reduce((n, s) => n + s.size, 0);
  const badSeed = !/^\d{1,10}$/.test(seed) || Number(seed) > 4294967295;
  const hydrated = useHydrated();
  const preview = useRef<HTMLElement | null>(null);
  const locked = !hydrated || !!progress || save === "saving";

  useEffect(() => () => { worker.current?.terminate(); worker.current = null; }, []);
  useEffect(() => () => { if (result) URL.revokeObjectURL(result.url); }, [result]);

  useEffect(() => {
    if (result && window.matchMedia("(max-width: 767px)").matches) preview.current?.scrollIntoView({ block: "center" });
  }, [result]);

  function stop() {
    worker.current?.terminate();
    worker.current = null;
    setProgress(null);
  }

  function draw() {
    if (worker.current || locked || count === 0 || count > 12 || badSeed) return;
    setError("");
    const failed = (reason = "Drawing stopped. Reload the page in a current browser and try again.") => {
      setError(reason);
      stop();
    };
    try {
      const current = new Worker(new URL("./pixel.worker.ts", import.meta.url), { type: "module" });
      worker.current = current;
      setProgress({ label: "Preparing your sprite", fraction: 0 });
      current.onerror = () => failed();
      current.onmessage = async ({ data }) => {
        if (current !== worker.current) return;
        if (data.error) return failed(data.error);
        if (!data.rgba) return setProgress(data);
        try {
          const next = await makePng(data.rgba, Number(seed), caption.trim());
          if (current !== worker.current) return URL.revokeObjectURL(next.url);
          setResult(next);
          setSave("new");
          stop();
        } catch {
          failed("Could not save these pixels. Try again with a different seed.");
        }
      };
      current.postMessage({ caption, seed: Number(seed), files });
    } catch {
      failed();
    }
  }

  async function store() {
    if (!result || save !== "new") return;
    setSave("saving");
    setError("");
    try {
      await postFile(result.png);
      setSave("saved");
    } catch {
      setSave("new");
      setError("Library could not save this image. Download the PNG or reconnect and try again.");
    }
  }

  return (
    <div className="mx-auto w-full max-w-5xl px-4 pb-24 sm:px-6">
      <header className="flex min-h-14 items-center justify-between">
        <Link href="/image" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft size={16} /> Create image</Link>
        <PhoneNavButton />
      </header>
      <div className="mb-5 mt-3 sm:mt-10">
        <h1 className="font-heading text-3xl sm:text-4xl">Pixel art</h1>
        <p className="mt-2 text-sm text-muted-foreground">Draw a transparent icon in your browser. Your prompt stays on this device.</p>
      </div>
      <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <form className="flex min-w-0 flex-col gap-4 rounded-3xl border bg-card p-5" onSubmit={(e) => { e.preventDefault(); draw(); }}>
          <div>
            <div className="flex justify-between gap-2 text-sm">
              <label htmlFor="sprite-caption">Describe one object</label>
              <span className={count > 12 ? "text-destructive" : "text-muted-foreground"}>{count} / 12 words</span>
            </div>
            <textarea id="sprite-caption" placeholder="A tiny comet with a violet tail" value={caption} onChange={(e) => setCaption(e.target.value)} maxLength={200} disabled={locked} className="mt-2 block min-h-24 w-full rounded-xl border bg-background p-3 text-base focus-visible:outline-ring" />
            <div className="mt-2 flex flex-wrap gap-2">
              {examples.map((text) => <button key={text} disabled={locked} className={chip} type="button" onClick={() => setCaption(text)}>{text}</button>)}
            </div>
          </div>
          <div>
            <div className="flex items-center gap-2">
              <label htmlFor="sprite-seed" className="mr-auto text-sm">Seed</label>
              <input id="sprite-seed" inputMode="numeric" value={seed} onChange={(e) => setSeed(e.target.value)} disabled={locked} className="w-36 rounded-xl border bg-background px-3 py-2 text-right tabular-nums" />
              <Button type="button" variant="outline" size="icon" disabled={locked} aria-label="Random seed" onClick={() => setSeed(String(crypto.getRandomValues(new Uint32Array(1))[0]))}><Dices /></Button>
            </div>
            {badSeed && <p className="mt-1 text-xs" role="alert">Use a whole number from 0 to 4294967295.</p>}
          </div>
          <details className="text-xs text-muted-foreground">
            <summary className="cursor-pointer py-2 font-medium text-foreground">Advanced · Use local files{files.length ? ` (${files.length})` : ""}</summary>
            <p>Choose any of these original files together. Missing files download when you draw.</p>
            <ul className="my-2">{specs.map((s) => <li className="break-all leading-5" key={s.url}><a className="underline underline-offset-2" href={s.url} rel="noreferrer">{filename(s)}</a></li>)}</ul>
            <input aria-label="Local pixel art files" type="file" multiple disabled={locked} className="max-w-full cursor-pointer file:mr-2 file:rounded-full file:bg-muted file:px-3 file:py-2 file:text-foreground" onChange={(e) => {
              const selected = Array.from(e.target.files ?? []);
              const ok = new Set(selected.map((f) => f.name)).size === selected.length && selected.every((f) => specs.some((s) => filename(s) === f.name && s.size === f.size));
              setFiles(ok ? selected : []);
              setError(ok ? "" : "Check the names and sizes. Select only the original files listed above.");
              if (!ok) e.target.value = "";
            }} />
          </details>
          <div className="mt-auto space-y-2">
            <p className="flex items-center gap-1.5 text-xs text-muted-foreground"><HardDrive size={14} /> Mini Pixel Art · MIT · {remaining ? `Up to ${mb(remaining)} on first use` : "All files local"}</p>
            {progress ? <>
              <p className="text-sm" role="status">{progress.label}</p>
              <progress className="block h-1 w-full" value={progress.fraction} max={1} />
              <Button type="button" variant="outline" className="w-full" onClick={stop}>Stop</Button>
            </> : <Button type="submit" size="lg" className="w-full" disabled={locked || !count || count > 12 || badSeed}><Sparkles /> Draw sprite</Button>}
            {error && <p role="alert" className="text-sm text-foreground">{error}</p>}
          </div>
        </form>
        <section ref={preview} aria-label="Sprite preview" className="flex min-w-0 flex-col items-center justify-center gap-4 rounded-3xl border bg-card p-5">
          <div className="grid aspect-square w-full max-w-80 place-items-center rounded-2xl bg-muted" style={{ backgroundImage: "repeating-conic-gradient(#8882 0% 25%, transparent 0% 50%)", backgroundSize: "12.5% 12.5%" }}>
            {result ? (
              // The browser must display the exact pixels in the local PNG.
              // eslint-disable-next-line @next/next/no-img-element
              <img className="h-full w-full" style={{ imageRendering: "pixelated" }} alt={result.caption} src={result.url} />
            ) : <Grid2x2 className="text-muted-foreground" size={40} strokeWidth={1.5} />}
          </div>
          <p className="text-center text-xs text-muted-foreground" aria-live="polite">16 × 16 px · Transparent PNG{result && ` · Seed ${result.seed}`}</p>
          {result && <div className="flex flex-wrap justify-center gap-2">
            <Button variant="outline" asChild><a download={result.png.name} href={result.url}><Download /> PNG</a></Button>
            {save === "saved" ? <Button asChild><Link href="/library?tab=uploads"><Layers /> Open Library</Link></Button> :
              <Button onClick={store} disabled={locked}><Layers /> {save === "saving" ? "Saving…" : "Save to Library"}</Button>}
          </div>}
        </section>
      </div>
    </div>
  );
}
