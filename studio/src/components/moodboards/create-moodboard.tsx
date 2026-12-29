"use client";

import { ArrowLeft, ArrowRight, Check, ImagePlus, Library, Loader2, Plus, Upload, X } from "lucide-react";
import { nanoid } from "nanoid";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DetailTip } from "@/components/ui/detail-tip";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { LibraryGrid } from "@/components/studio/media-slot";
import { uploadFile, useEngine, useStatus } from "@/lib/api";
import type { RGB } from "@/lib/catalog/palettes";
import { cn } from "@/lib/utils";
import { toastError } from "@/lib/refusals";
import { useMoodboardActions } from "./hooks";
import { loadImage, pixelsOf, renderCollages } from "./images";
import { boardMaking, colorFeature, COPY, imageProblem, moodboardError, MOODBOARD_LIMITS, representativeOrder, suggestMoodboardName, type Moodboard } from "./logic";
import { Switch } from "@/components/ui/switch";
import { clearKept, useKeptDraft } from "@/lib/kept-draft";
import { BOARD_DRAFT_KEY, moveReference, parseBoardDraft, type BoardDraft } from "./board-draft";
import { placeholdersOn } from "@/lib/demo-mode";

interface Item {
  id: string;
  /** Duplicate check: the file's name/size/date, or the library URL. */
  key: string;
  preview: string;
  url?: string;
  uploading: boolean;
  pixels: RGB[];
}

type DialogProps = { open: boolean; onOpenChange: (o: boolean) => void; onCreated?: (m: Moodboard) => void };

export function CreateMoodboardDialog(props: DialogProps) {
  return props.open ? <OpenBoard {...props} /> : null;
}

function OpenBoard({ open, onOpenChange, onCreated }: DialogProps) {
  const [items, setItems] = useState<Item[]>([]);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const [engine] = useEngine();
  const status = useStatus();
  const [over, setOver] = useState(false);
  const { create } = useMoodboardActions();
  const keys = useRef(new Set<string>());

  const [ordered, setOrdered] = useState(false);
  const [focusId, setFocusId] = useState<string | null>(null);
  const [prepare, setPrepare] = useState(false);
  const [problem, setProblem] = useState("");
  const [adding, setAdding] = useState(0);
  const mounted = useRef(true);
  const localPreviews = useRef(new Set<string>());
  const savedCollages = useRef(new Map<string, string>());
  const running = useRef(false);
  const pending = adding > 0 || items.some((image) => image.uploading);
  const focused = items.findIndex((image) => image.id === focusId);
  useEffect(() => {
    mounted.current = true;
    const previews = localPreviews.current;
    return () => {
      mounted.current = false;
      for (const url of previews) URL.revokeObjectURL(url);
    };
  }, []);

  const setOpen = (o: boolean) => {
    if (running.current) return;
    onOpenChange(o);
  };

  const suggestion = useMemo(() => {
    const pooled = items.flatMap((i) => i.pixels.slice(0, 400));
    return pooled.length ? suggestMoodboardName(pooled) : "";
  }, [items]);

  useKeptDraft<BoardDraft>(
    BOARD_DRAFT_KEY,
    { name: name || suggestion, images: items.flatMap((item) => item.url ? [item.url] : []), ordered },
    parseBoardDraft,
    (draft) => {
      keys.current = new Set(draft.images);
      setName(draft.name);
      setOrdered(draft.ordered);
      setItems(draft.images.map((url) => ({ id: nanoid(8), key: url, preview: url, url, pixels: [], uploading: false })));
    },
    (draft) => !draft.name.trim() && !draft.images.length,
  );

  const warn = (message: string) => {
    setProblem(message);
    toast(message, { id: "moodboard-reference" });
  };
  const remove = (item: Item) => {
    keys.current.delete(item.key);
    if (item.url) keys.current.delete(item.url);
    setItems((xs) => xs.filter((x) => x.id !== item.id));
    setProblem("");
  };

  const add = async (src: { file?: File; url?: string; key: string }) => {
    if (!mounted.current || running.current) return;
    const preview = src.file ? URL.createObjectURL(src.file) : src.url!;
    if (src.file) localPreviews.current.add(preview);
    const id = nanoid(8);
    setAdding((n) => n + 1);
    try {
      const img = await loadImage(preview);
      if (!mounted.current) return;
      if (keys.current.size >= MOODBOARD_LIMITS.max) return warn(COPY.tooMany);
      if (src.url && items.some((item) => item.url === src.url)) return warn(COPY.duplicate);
      const invalid = imageProblem({ width: img.naturalWidth, height: img.naturalHeight, key: src.key }, [...keys.current]);
      if (invalid) return warn(invalid);
      const pixels = pixelsOf(img);
      keys.current.add(src.key);
      setItems((xs) => [...xs, { id, key: src.key, preview, url: src.url, uploading: !src.url, pixels }]);
      if (src.file) {
        const asset = await uploadFile(src.file);
        if (!mounted.current) return;
        setItems((xs) => xs.map((x) => (x.id === id ? { ...x, url: asset.url, preview: asset.url, uploading: false } : x)));
      }
      toast.dismiss("moodboard-reference");
      setProblem("");
    } catch (e) {
      if (!mounted.current) return;
      keys.current.delete(src.key);
      setItems((xs) => xs.filter((x) => x.id !== id));
      setProblem("That picture could not be added. Check the file and try again.");
      toastError(e, "Upload failed");
    } finally {
      if (src.file) {
        URL.revokeObjectURL(preview);
        localPreviews.current.delete(preview);
      }
      if (mounted.current) setAdding((n) => n - 1);
    }
  };

  // Decode in selection order so large batches do not create 80 full-resolution canvases at once.
  const addFiles = async (files: Iterable<File>) => {
    for (const f of Array.from(files)) {
      if (!mounted.current || running.current) break;
      if (!/^image\/(png|jpe?g|webp)$/.test(f.type)) {
        warn("Choose a PNG, JPEG or WebP image.");
        continue;
      }
      await add({ file: f, key: `${f.name}:${f.size}:${f.lastModified}` });
    }
  };

  const move = (to: number) => {
    setItems((xs) => moveReference(xs, focused, to));
    setOrdered(true);
  };

  const submit = async () => {
    if (running.current || pending) return;
    const finalName = (name.trim() || suggestion).trim();
    const err = moodboardError({ name: finalName, images: [...new Set(items.map((i) => i.url!))] });
    if (err) return warn(err);
    running.current = true;
    setBusy(true);
    setProblem("");
    try {
      const features = [];
      for (const item of items) {
        const pixels = item.pixels.length ? item.pixels : pixelsOf(await loadImage(item.url!));
        features.push(colorFeature(pixels));
      }
      const order = ordered ? items.map((_, i) => i) : representativeOrder(features);
      const urls = order.map((i) => items[i].url!);
      const collages: string[] = [];
      for (const [index, data] of (await renderCollages(urls)).entries()) {
        // A retried save with the same input should reuse any collage already in the Library.
        const key = JSON.stringify([index, urls]);
        const url = savedCollages.current.get(key) ?? (await uploadFile(new File([data], `collage-${index + 1}.jpg`, { type: "image/jpeg" }))).url;
        savedCollages.current.set(key, url);
        collages.push(url);
      }
      const m = await create.mutateAsync({ name: finalName, images: urls, collages, engine, referencesOnly: !prepare });
      clearKept(BOARD_DRAFT_KEY);
      toast.success("Moodboard created");
      onCreated?.(m);
      onOpenChange(false);
    } catch (e) {
      setProblem("The board could not be saved. Your references are still here. Check for missing images and try again.");
      toastError(e);
    } finally {
      running.current = false;
      setBusy(false);
    }
  };
  // "Upload from assets": the Library's images, before and after the first one is added.
  const assets = (
    <Popover open={libraryOpen} onOpenChange={setLibraryOpen}>
      <PopoverTrigger asChild>
        <Button size="sm" variant="outline">
          <Library /> From your library
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-80 p-2" collisionPadding={12}>
        <p className="px-1 pb-2 text-[12.5px] text-muted-foreground">Use images you&apos;ve already created</p>
        {libraryOpen && <LibraryGrid kinds={["image"]} onPick={(v) => void add({ url: v.ref, key: v.ref })} />}
      </PopoverContent>
    </Popover>
  );
  // What making the board does on this engine, and what it costs (the cloud cover job is a Recraft V4 Styles run).
  const n = Math.min(items.length, MOODBOARD_LIMITS.refs);
  const st = status.data;
  const fal = !!st?.providers.fal?.configured;
  const demo = placeholdersOn(st?.demoMode);
  const how = boardMaking(engine, n, !st ? "unknown" : demo ? "placeholder" : fal ? "style" : "references");
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent
        className="max-h-[92svh] min-w-0 gap-3 overflow-y-auto p-4 sm:max-w-2xl sm:p-6"
        onPaste={(e) => {
          const files = [...e.clipboardData.files];
          if (files.length) {
            e.preventDefault();
            addFiles(files);
          }
        }}
      >
        <DialogHeader>
          <DialogTitle className="font-sans text-[15px] font-semibold tracking-wide">{COPY.title}</DialogTitle>
          <DialogDescription>{COPY.subtitle}</DialogDescription>
        </DialogHeader>
        <div className="grid gap-2 text-[12.5px] sm:grid-cols-2">
          <p className="rounded-lg bg-success/10 px-3 py-2">
            <span className="font-medium">Recommended</span> · {COPY.recommended}
          </p>
          <p className="rounded-lg bg-destructive/10 px-3 py-2">
            <span className="font-medium">Avoid</span> · {COPY.avoid}
          </p>
        </div>

        <input ref={input} type="file" accept="image/png,image/jpeg,image/webp" multiple hidden onChange={(e) => (addFiles(e.target.files ?? []), (e.target.value = ""))} />
        <div
          onDragOver={(e) => (e.preventDefault(), setOver(true))}
          onDragLeave={() => setOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setOver(false);
            addFiles(e.dataTransfer.files);
          }}
          className={cn("rounded-xl transition-colors", over && "bg-brand-faint ring-2 ring-primary/50")}
        >
          {items.length === 0 ? (
            <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed px-4 py-8 text-center">
              <ImagePlus className="size-7 text-muted-foreground" />
              <div className="flex flex-wrap justify-center gap-2">
                <Button size="sm" onClick={() => input.current?.click()}>
                  <Upload /> Upload from device
                </Button>
                {assets}
              </div>
              <p className="text-[12px] text-muted-foreground">PNG or JPG, or paste from your clipboard</p>
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
              {items.map((it, i) => (
                <div key={it.id} className="relative aspect-square overflow-hidden rounded-lg bg-muted">
                  <button
                    type="button"
                    aria-label={`Select image ${i + 1}`}
                    aria-pressed={focused === i}
                    disabled={busy || it.uploading}
                    onClick={() => setFocusId(it.id)}
                    className="relative block size-full overflow-hidden rounded-lg focus-visible:ring-2 focus-visible:ring-inset"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={it.preview} alt="" className="size-full object-cover" onError={() => setProblem(`Image ${i + 1} is missing. Remove it or add it again.`)} />
                    <span className={cn("absolute inset-0 rounded-lg border-[3px]", focused === i ? "border-primary" : "border-transparent")} />
                    <span className="absolute bottom-1 left-1 min-w-5 rounded bg-black/65 px-1 text-[12px] text-white">{i + 1}</span>
                  </button>
                  {it.uploading && (
                    <span className="absolute inset-0 grid place-items-center bg-background/60" role="status" aria-label="Uploading">
                      <Loader2 className="size-4 animate-spin" />
                    </span>
                  )}
                  <button
                    type="button"
                    data-touch
                    disabled={busy || it.uploading}
                    onClick={() => remove(it)}
                    aria-label={`Remove image ${i + 1}`}
                    className="absolute top-0.5 right-0.5 grid size-8 place-items-center rounded-full bg-foreground/80 text-background"
                  >
                    <X className="size-3" />
                  </button>
                </div>
              ))}
              {items.length < MOODBOARD_LIMITS.max && (
                <button
                  type="button"
                  onClick={() => input.current?.click()}
                  className="grid aspect-square place-items-center rounded-lg border border-dashed text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                  aria-label="Add image"
                >
                  <span className="flex flex-col items-center gap-1 text-[11.5px]">
                    <Plus className="size-4" /> Add image
                  </span>
                </button>
              )}
            </div>
          )}
        </div>

        {items.length > 0 && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span role="status" className="text-xs text-muted-foreground tabular-nums">
                {pending ? "Adding images…" : `${items.length}/${MOODBOARD_LIMITS.max} pictures`}
              </span>
              <div className="flex flex-wrap gap-1">
                <Button size="sm" variant="outline" onClick={() => input.current?.click()} disabled={busy || pending}>
                  <Upload /> Upload more
                </Button>
                {assets}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 rounded-xl bg-muted/60 px-3 py-2 text-xs">
              {focused < 0 ? <p>Select an image to change its position.</p> : (
                <>
                  <span aria-live="polite">Image {focused + 1}</span>
                  <Button variant="outline" size="sm" onClick={() => move(focused - 1)} disabled={busy || focused === 0}>
                    <ArrowLeft /> Earlier
                  </Button>
                  <Button variant="outline" size="sm" onClick={() => move(focused + 1)} disabled={busy || focused + 1 === items.length}>
                    Later <ArrowRight />
                  </Button>
                </>
              )}
              <label className="ml-auto inline-flex items-center gap-2">
                Keep this order
                <Switch checked={ordered} onCheckedChange={setOrdered} aria-label="Keep this order" disabled={busy} />
              </label>
            </div>
            <p className="text-xs text-muted-foreground">{ordered ? "The collages will follow this order." : "The collages will start with the most representative colors."}</p>
          </>
        )}

        <label className="space-y-1">
          <span className="text-[12.5px] font-medium">{COPY.nameLabel}</span>
          <Input aria-label="Moodboard name" disabled={busy} value={name} maxLength={MOODBOARD_LIMITS.nameMax} placeholder={suggestion || COPY.namePlaceholder} onChange={(e) => setName(e.target.value)} />
          {suggestion && !name && (
            <button type="button" onClick={() => setName(suggestion)} className="inline-flex items-center gap-1 text-[12px] text-brand-text hover:underline">
              <Check className="size-3" /> Use “{suggestion}”
            </button>
          )}
        </label>

        <label className="flex items-center justify-between gap-2 rounded-xl border p-3">
          <span>
            <span className="block text-sm font-medium">Generate a cover with AI</span>
            <span className="block text-xs text-muted-foreground">Off saves your references and collages locally. No model runs.</span>
          </span>
          <Switch checked={prepare} disabled={busy} onCheckedChange={setPrepare} aria-label="Generate a cover with AI" />
        </label>
        {problem && <p role="alert" className="text-sm text-destructive">{problem}</p>}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="min-w-0 flex-1 basis-60 text-[12px] text-muted-foreground">
            {items.length < MOODBOARD_LIMITS.min ? (
              COPY.tooFew
            ) : !prepare ? (
              "Use the saved board in Image whenever you’re ready."
            ) : (
              <>
                {how.text}
                {how.link && (
                  <>
                    {" "}
                    <Link href={how.link.href} className="text-brand-text underline underline-offset-2">
                      {how.link.label}
                    </Link>
                  </>
                )}{" "}
                <DetailTip tip={how.tip} />
              </>
            )}
          </p>
          <div className="flex flex-wrap gap-2">
            {(items.length > 0 || name) && (
              <Button variant="ghost" disabled={busy || pending} onClick={() => {
                clearKept(BOARD_DRAFT_KEY);
                onOpenChange(false);
              }}>Discard draft</Button>
            )}
            <Button onClick={() => void submit()} disabled={busy || pending || items.length < MOODBOARD_LIMITS.min}>
              {busy && <Loader2 className="animate-spin" />} {prepare ? "Create moodboard" : "Save references only"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
