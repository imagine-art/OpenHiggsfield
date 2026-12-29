"use client";

import { useQueryClient } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, Check, Clapperboard, Download, Film, ImagePlus, Plus, Trash2, Undo2, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import type { EditCard } from "@/components/editor/edit";
import { edits } from "@/components/editor/requests";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { useAssets } from "@/lib/api";
import { CAMERA_BODIES, LIGHTING_PRESETS, optionName, type DirectorSettings } from "@/lib/catalog/cinema";
import type { StudioElement } from "@/lib/catalog/elements";
import type { Engine } from "@/lib/catalog/types";
import type { CinemaDraft } from "./draft";
import type { CinemaGeneration } from "./live";
import { mediaDuration } from "./media";
import { changedLink, chosenTake, detachTake, moveShot, readSequence, saveShot, sceneEdit, selectTake, sequenceKey, writeSequence, type SceneTake, type Shot } from "./sequence";

interface Props {
  project: string;
  folder: string | null;
  name: string;
  items: CinemaGeneration[];
  engine: Engine;
  draft: CinemaDraft;
  settings: DirectorSettings;
  elements: StudioElement[];
  onRecall: (shot: Shot) => void;
}

export function ShotList(props: Props) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="secondary" size="sm" className="shrink-0 rounded-full"><Clapperboard />Shot list</Button>
      </DialogTrigger>
      {open && (
        <DialogContent className="max-h-[90dvh] grid-cols-[minmax(0,1fr)] gap-3 sm:max-w-2xl">
          <Board {...props} key={sequenceKey(props.project, props.folder)} onRecall={(shot) => { setOpen(false); props.onRecall(shot); }} />
        </DialogContent>
      )}
    </Dialog>
  );
}

function Preview({ take }: { take: SceneTake }) {
  return take.kind === "image" ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={take.url} alt="" loading="lazy" className="size-full object-cover" />
  ) : <video src={take.url + "#t=0.1"} preload="metadata" muted playsInline className="size-full object-cover" />;
}

function TakePicker({ items, onPick }: { items: CinemaGeneration[]; onPick: (t: SceneTake) => void }) {
  const assets = useAssets();
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const choices = new Map<string, SceneTake>();
  for (const item of items) for (const o of item.outputs) {
    if (o.kind === "video" || o.kind === "image")
      choices.set(o.url, { url: o.url, kind: o.kind, label: item.take?.prompt || item.prompt || "Project take", generationId: item.id });
  }
  for (const a of assets.data ?? []) if (!choices.has(a.url) && (a.kind === "video" || a.kind === "image"))
    choices.set(a.url, { url: a.url, kind: a.kind, label: a.name || a.kind });
  const visible = [...choices.values()].filter((t) => t.label.toLowerCase().includes(query.toLowerCase()));
  return (
    <div className="space-y-2">
      <input type="search" aria-label="Find a take" placeholder="Search project takes and Library" value={query}
        onChange={(e) => { setQuery(e.target.value); setPage(1); }} className="w-full rounded-lg border bg-background px-3 py-2 text-sm" />
      {assets.isError && <Button size="sm" variant="outline" onClick={() => void assets.refetch()}>Try loading the Library again</Button>}
      {!visible.length && <p className="text-xs text-muted-foreground">{assets.isLoading ? "Loading…" : "No matching pictures or videos. Upload a reference or make a take first."}</p>}
      <div className="grid max-h-56 grid-cols-3 gap-2 overflow-y-auto sm:grid-cols-5">
        {visible.slice(0, page * 25).map((t) => (
          <button key={t.url} aria-label={`Use ${t.label} as take`} onClick={() => onPick(t)} className="min-w-0 text-left hover:text-brand-text">
            <span className="block aspect-video overflow-hidden rounded-md bg-muted"><Preview take={t} /></span>
            <span className="block truncate text-xs">{t.label}</span>
          </button>
        ))}
        {page * 25 < visible.length && <Button size="sm" variant="outline" onClick={() => setPage(page + 1)}>More</Button>}
      </div>
    </div>
  );
}

function Board({ project, folder, name, items, engine, elements, draft, settings, onRecall }: Props) {
  const key = sequenceKey(project, folder);
  const [board, setBoard] = useState(() => {
    try { return readSequence(localStorage, key); } catch { return null; }
  });
  const [undo, setUndo] = useState<Shot[] | null>(null);
  const [picking, setPicking] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const task = useRef<AbortController | null>(null);
  const router = useRouter();
  const cache = useQueryClient();
  useEffect(() => () => task.current?.abort(), []);
  const shots = board?.shots ?? [];
  const ready = shots.length > 0 && shots.every(chosenTake);
  function change(transform: () => Shot[], remember = true) {
    if (!board || busy) return;
    try {
      const next = writeSequence(localStorage, key, board.raw, transform());
      setUndo(remember ? shots : null);
      setBoard(next);
      setError("");
      setPicking("");
    } catch (err) { setError((err as Error).message); }
  }
  const replace = (at: number, next: Shot) => shots.map((s, i) => i === at ? next : s);
  async function output(download: boolean) {
    const controller = new AbortController();
    task.current = controller;
    setBusy(download ? "Packing scene…" : "Saving edit…");
    setError("");
    try {
      if (download) {
        const { exportSequence } = await import("./sequence-export");
        const blob = await exportSequence(name, shots, controller.signal);
        controller.signal.throwIfAborted();
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = name.replace(/[^\p{L}\p{N} _-]/gu, "").slice(0, 120).trim() + "-scene.zip";
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 60000);
      } else {
        const doc = await sceneEdit(name, shots, (url) => {
          controller.signal.throwIfAborted();
          return mediaDuration(url, "video");
        });
        controller.signal.throwIfAborted();
        const card = await edits<EditCard>("", "POST", { doc });
        void cache.invalidateQueries({ queryKey: ["editor-projects"] });
        if (!controller.signal.aborted) router.push("/editor?id=" + encodeURIComponent(card.id));
      }
    } catch (err) {
      if (!controller.signal.aborted) setError((err as Error).message);
    } finally {
      if (!controller.signal.aborted) setBusy("");
    }
  }
  return (
    <>
      <div className="min-w-0 space-y-1 pr-8">
        <DialogTitle className="truncate font-heading text-xl">Shot list · {name}</DialogTitle>
        <DialogDescription>Saved in this browser for {folder ? "this scene" : "the main sequence"}. Set up each shot in the composer, then choose its take.</DialogDescription>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" disabled={!board || !!busy} onClick={() => change(() => [...shots, saveShot(draft, settings, engine, elements)])}>
          <Plus />Add current shot
        </Button>
        {undo && <Button variant="ghost" size="sm" disabled={!!busy} onClick={() => change(() => undo, false)}><Undo2 />Undo</Button>}
      </div>
      {!board && <p role="alert">This shot list could not be opened. Check your browser storage. The original list has been left untouched.</p>}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {board && !shots.length && <p className="rounded-xl border border-dashed p-5 text-center text-sm text-muted-foreground">Add a prompt or reference in the composer to start your list.</p>}
      {!!shots.length && <ol className="min-h-0 space-y-2 overflow-y-auto overscroll-contain">
        {shots.map((s, i) => {
          const current = chosenTake(s);
          const light = s.settings.lighting;
          const stale = changedLink(s, elements);
          return (
            <li key={s.id} aria-label={`Shot ${i + 1}`} className="space-y-2 rounded-xl border bg-background/50 p-3">
              <div className="flex items-start gap-2">
                <div className="grid size-12 shrink-0 place-items-center overflow-hidden rounded-lg bg-muted sm:h-16 sm:w-24">
                  {current ? <Preview take={current} /> : <Film className="size-5 text-muted-foreground" />}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="line-clamp-2 text-sm font-medium wrap-anywhere">{i + 1}. {s.draft.prompt || s.draft.refs[0]?.name || "Untitled shot"}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">{optionName(CAMERA_BODIES, s.settings.camera)} camera · {light?.kind === "custom" ? "Custom" : optionName(LIGHTING_PRESETS, light?.slug)} light · {s.draft.refs.length} {s.draft.refs.length === 1 ? "ref" : "refs"}</p>
                  {s.links.length > 0 && <p className="truncate text-xs text-brand-text">{s.links.map((l) => "@" + l.handle).join(" ")}</p>}
                </div>
                <div className="flex shrink-0">
                  <Button size="icon-sm" variant="ghost" aria-label="Move earlier" disabled={!i || !!busy} onClick={() => change(() => moveShot(shots, i, -1))}><ArrowUp /></Button>
                  <Button size="icon-sm" variant="ghost" aria-label="Move later" disabled={i === shots.length - 1 || !!busy} onClick={() => change(() => moveShot(shots, i, 1))}><ArrowDown /></Button>
                </div>
              </div>
              {stale && <p className="text-xs text-warning">@{stale.handle} changed or is unavailable. Check the element and update this shot before loading it.</p>}
              <div className="flex flex-wrap items-center gap-1">
                <Button variant="secondary" size="sm" disabled={!!busy || !!stale} onClick={() => {
                  onRecall(s);
                  if (s.engine !== engine) toast("Loaded the shot. Your current engine is unchanged, so check the model before generating.");
                }}>Load</Button>
                <Button variant="ghost" size="sm" disabled={!!busy} title="Replace settings and references from the composer, keeping all takes" onClick={() => change(() => replace(i, saveShot(draft, settings, engine, elements, s)))}>Update</Button>
                <Button variant="outline" size="sm" aria-expanded={picking === s.id} disabled={!!busy} onClick={() => setPicking(picking === s.id ? "" : s.id)}>
                  <ImagePlus />Add take
                </Button>
                <Button variant="ghost" size="icon-sm" className="ml-auto" aria-label="Remove shot" disabled={!!busy} onClick={() => change(() => shots.filter((other) => other !== s))}><Trash2 /></Button>
              </div>
              {picking === s.id && <TakePicker items={items} onPick={(t) => change(() => replace(i, selectTake(s, t)))} />}
              {current && <div className="flex items-center gap-1 overflow-x-auto">
                {s.takes.map((t, index) => <Button key={t.url} variant={current === t ? "secondary" : "ghost"} size="sm" disabled={!!busy}
                  title={t.label} aria-pressed={current === t} onClick={() => change(() => replace(i, selectTake(s, t)))}>
                  {current === t && <Check />}Take {index + 1}
                </Button>)}
                <Button variant="ghost" size="icon-sm" aria-label="Detach chosen take" disabled={!!busy} onClick={() => change(() => replace(i, detachTake(s)))}><X /></Button>
              </div>}
            </li>
          );
        })}
      </ol>}
      <div className="space-y-2 border-t pt-3">
        <p role="status" className="text-xs text-muted-foreground">{busy || (ready ? "The ZIP includes original takes, references and settings. Open in Editor to export a movie." : "Select a take for every shot to export the scene.")}</p>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="secondary" disabled={!ready || !!busy} onClick={() => void output(true)}><Download />Scene ZIP</Button>
          <Button size="sm" disabled={!ready || !!busy} onClick={() => void output(false)}><Film />Open in Editor</Button>
        </div>
      </div>
    </>
  );
}
