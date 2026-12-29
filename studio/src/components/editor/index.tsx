// Adapted from OpenHiggsfield for this studio (Apache-2.0). See CREDITS.md.
"use client";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { LibraryGrid, ACCEPT, kindOfFile } from "@/components/studio/media-slot";
import { change, redo, settle, startHistory, undo } from "@/lib/history";
import { postFile } from "@/lib/upload";
import { toast } from "sonner";
import { clock, save } from "./media";
import { movieSize, writeMovie } from "./movie";
import { addClip, changeClip, clipAt, lengthOf, moveClip, newEdit, newId, removeItem, soundRows, splitAt, type Clip, type Edit, type MediaKind, type SavedEdit } from "./edit";
import { ArrowLeft, ArrowRight, Download, Film, Library, Upload, Pause, Play, Redo2, Scissors, SkipBack, Trash2, Type, Undo2 } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { CaptionTools, Join, Seconds, IconButton, Range } from "./controls";
import { drawFrame, lengthOfMedia, mixSound, Pictures } from "./film";
import { edits } from "./requests";
import { RecentEdits, useAutosave } from "./projects";
import "./editor.css";

function Thumb({ clip, onError }: { clip: Clip; onError: () => void }) {
  const url = clip.assetId;
  if (clip.kind === "audio") return <audio src={url} preload="metadata" onError={onError} />;
  if (clip.kind === "video") {
    const at = clip.from + Math.min(0.1, clip.length / 2);
    return <video src={`${url}#t=${at}`} muted playsInline preload="metadata" onError={onError} />;
  }
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={url} alt="" draggable={false} onError={onError} />;
}

type Source = { media?: string; kind?: MediaKind };

export default function Editor({ id, ...source }: Source & { id?: string }) {
  const [session, restart] = useState(0);
  const project = useQuery({
    queryKey: ["editor-project", id],
    enabled: !!id,
    queryFn: () => edits<SavedEdit>(id),
    staleTime: Infinity,
    gcTime: 0,
    retry: false,
  });
  if (id && project.isError) {
    return (
      <div className="p-6">
        <p role="alert">{project.error.message}</p>
        <Button onClick={() => void project.refetch()}>Retry</Button>
        <Button variant="link" asChild><Link prefetch={false} href="/editor">Recent edits</Link></Button>
      </div>
    );
  }
  if (id && !project.data) return <p className="p-6" role="status">Opening edit…</p>;
  return <Timeline key={session} restart={() => restart(n => n + 1)} initial={project.data} {...source} />;
}

function Timeline({ initial, media, kind, restart }: Source & { initial?: SavedEdit; restart: () => void }) {
  const [history, setHistory] = useState(() => startHistory(initial?.doc ?? newEdit()));
  const { status, queue } = useAutosave(initial);
  const edit = history.present;
  const query = useQueryClient();
  const [picker, setPicker] = useState(false);
  const files = useRef<HTMLInputElement>(null);
  const [missing, setMissing] = useState(() => new Set(initial?.missing));
  const [adding, setAdding] = useState(false);
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [chosen, setChosen] = useState<string>();
  const tracks = useRef<HTMLDivElement>(null);
  const [trackWidth, setTrackWidth] = useState(0);
  const [manualZoom, setZoom] = useState<number>();
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setTrackWidth(entry.contentRect.width));
    observer.observe(tracks.current!);
    return () => observer.disconnect();
  }, []);
  const [busy, setBusy] = useState<number>();
  const canvas = useRef<HTMLCanvasElement>(null);
  const film = useRef<Pictures>(undefined);
  film.current ??= new Pictures();
  const stop = useRef<AbortController>(undefined);
  const tools = useRef<HTMLElement>(null);
  const now = useRef(history);
  const last = useRef(0);
  const apply = useCallback((next: typeof history) => {
    if (next.present !== now.current.present) queue.change(next.present);
    now.current = next;
    setHistory(next);
    setPlaying(false);
    const end = lengthOf(next.present);
    setTime((t) => Math.min(t, end));
  }, [queue]);
  const put = useCallback(
    (f: (e: Edit) => Edit, group = false) => {
      const h = Date.now() - last.current > 700 ? settle(now.current) : now.current;
      last.current = group ? Date.now() : 0;
      apply(change(h, f(h.present), { gesture: group }));
    },
    [apply],
  );
  const step = (direction: typeof undo<Edit>) => {
    last.current = 0;
    apply(direction(now.current));
  };
  const fromLibrary = useCallback(async (assetId: string, kind: MediaKind, name: string) => {
    try {
      const response = await fetch(assetId);
      if (!response.ok) throw new Error();
      const blob = await response.blob();
      const full = kind === "image" ? 60 : await lengthOfMedia(blob, kind);
      if (kind === "image") (await createImageBitmap(blob)).close();
      if (!canvas.current) return;
      put((e) => addClip(e, { assetId, kind, name, full, length: kind === "image" ? 3 : full }));
    } catch {
      toast.error("Could not open " + name + " from the Library.");
    }
  }, [put]);
  const opened = useRef(false);
  useEffect(() => {
    if (opened.current || !media || !kind) return;
    opened.current = true;
    window.history.replaceState(null, "", "/editor");
    setAdding(true);
    void fromLibrary(media, kind, kind === "audio" ? "Sound" : kind === "image" ? "Picture" : "Video").finally(() => setAdding(false));
  }, [media, kind, fromLibrary]);
  const total = lengthOf(edit);
  const welcome = !initial && !history.past.length && !history.future.length && !total;
  const unavailable = [...edit.clips, ...edit.sounds].find((c) => missing.has(c.assetId));
  const [w, h] = edit.aspect.split(":").map(Number);
  const ratio = w / h;
  const { width: W, height: H } = movieSize(ratio, 1280);
  const jump = (at: number) => {
    setPlaying(false);
    setTime(at);
  };
  useEffect(() => {
    if (chosen && tools.current && tools.current.scrollHeight > tools.current.clientHeight)
      tools.current.querySelector(".edit-props")?.scrollIntoView({ block: "nearest" });
  }, [chosen]);
  const timer = useRef(0);
  useEffect(() => {
    timer.current = time;
  }, [time]);
  useEffect(() => {
    if (playing) return;
    let here = true;
    void (async () => {
      await film.current!.pauseAll();
      const c = canvas.current;
      if (here && c) await drawFrame(c, edit, time, film.current!, true);
    })();
    return () => {
      here = false;
    };
  }, [time, edit, playing, W, H]);
  useEffect(() => {
    if (!playing) return;
    let frame = 0;
    let alive = true;
    let at = timer.current >= total - 0.05 ? 0 : timer.current;
    let before = performance.now();
    const loop = (t: number) => {
      if (!alive) return;
      at += Math.min(0.2, (t - before) / 1000);
      before = t;
      if (at >= total) {
        setPlaying(false);
        setTime(0);
        return;
      }
      setTime(at);
      const e = now.current.present;
      if (canvas.current) {
        film.current!.play(e, at);
        void drawFrame(canvas.current, e, at, film.current!, false);
      }
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    return () => {
      alive = false;
      cancelAnimationFrame(frame);
      void film.current!.pauseAll();
    };
  }, [playing, total]);
  useEffect(
    () => () => {
      stop.current?.abort();
      film.current?.dispose();
    },
    [],
  );
  const item = edit.clips.find((c) => c.id === chosen) ?? edit.sounds.find((c) => c.id === chosen);
  const title = edit.titles.find((t) => t.id === chosen);
  const split = () => {
    const target = item ?? clipAt(edit, time);
    if (target) {
      const next = splitAt(edit, target.id, time);
      if (next.clips.length + next.sounds.length === edit.clips.length + edit.sounds.length) toast("Cut inside a clip, away from overlaps and edges.");
      else put(() => next);
    }
  };
  const drop = (id = chosen) => {
    if (id) {
      put((e) => removeItem(e, id));
      setChosen(undefined);
    }
  };
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (!(e.target instanceof HTMLElement) || e.isComposing || e.altKey) return;
      if (e.defaultPrevented || document.querySelector('[role="dialog"]') || e.target.closest("input, textarea, select, dialog, [contenteditable]")) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        void queue.flush();
      } else if (e.key === " ") {
        if (e.target.closest("button, a")) return;
        e.preventDefault();
        if (total) setPlaying((p) => !p);
      } else if (e.key.toLowerCase() === "s" && !e.metaKey && !e.ctrlKey) split();
      else if (e.key === "Delete" || e.key === "Backspace") {
        e.preventDefault();
        drop(e.target.closest<HTMLElement>(".clip")?.dataset.id);
      } else if (e.key.toLowerCase() === "z" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        if (e.shiftKey) step(redo);
        else step(undo);
      } else if (!e.metaKey && !e.ctrlKey && (e.key === "ArrowLeft" || e.key === "ArrowRight")) {
        e.preventDefault();
        jump(Math.min(total, Math.max(0, time + (e.key === "ArrowLeft" ? -1 : 1) / 24)));
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  const exportFilm = async () => {
    if (!total) return;
    setPlaying(false);
    const control = new AbortController();
    stop.current = control;
    setBusy(0);
    const c = document.createElement("canvas");
    Object.assign(c, movieSize(ratio, 1920));
    const own = new Pictures();
    try {
      const sound = await mixSound(edit, total);
      const blob = await writeMovie({
        canvas: c,
        seconds: total,
        draw: (_, s) => drawFrame(c, edit, Math.min(s, total - 0.001), own, true),
        sound,
        onProgress: setBusy,
        signal: control.signal,
      });
      control.signal.throwIfAborted();
      const name = (edit.name.trim() || "Video") + ".mp4";
      save(blob, name);
      try {
        await postFile(new File([blob], name, { type: blob.type }), control.signal, { kinetic: true });
        void query.invalidateQueries({ queryKey: ["assets"] });
        toast.success("Saved to Library.");
      } catch (err) {
        if (!control.signal.aborted) toast.error("Downloaded MP4. Could not save to Library.", { description: (err as Error).message });
      }
    } catch (e) {
      if ((e as Error).name !== "AbortError") toast.error((e as Error).message);
    } finally {
      own.dispose();
      setBusy(undefined);
    }
  };
  // Fit the whole edit on a narrow screen until the person zooms in.
  const fit = trackWidth && trackWidth < 720 ? Math.max(0.001, Math.min(60, (trackWidth - 16) / Math.max(5, total))) : 60;
  const zoom = manualZoom ?? fit;
  const audio = useMemo(() => soundRows(edit.sounds, zoom), [edit.sounds, zoom]);
  const rowHeight = audio.count > 1 ? 32 : 44;
  const drag = (e: PointerEvent, clip: { id: string; start: number }, mode: "move" | "left" | "right") => {
    e.stopPropagation();
    setChosen(clip.id);
    const x = e.clientX;
    const base = edit.clips.concat(edit.sounds).find((c) => c.id === clip.id);
    const text = edit.titles.find((t) => t.id === clip.id);
    const picture = edit.clips.some((c) => c.id === clip.id);
    let went = 0;
    const move = (m: globalThis.PointerEvent) => {
      const by = (m.clientX - x) / zoom;
      if (base) {
        if (mode === "right") put((n) => changeClip(n, base.id, { length: base.length + by }), true);
        else if (mode === "left")
          put(
            (n) =>
              changeClip(
                n,
                base.id,
                base.kind === "image"
                  ? { length: base.length - by }
                  : { from: Math.max(0, base.from + by), length: base.length - Math.max(-base.from, by), ...(picture ? {} : { start: base.start + by }) },
              ),
            true,
          );
        else if (!picture) put((n) => changeClip(n, base.id, { start: base.start + by }), true);
        else {
          const i = edit.clips.findIndex((c) => c.id === base.id);
          const center = base.start + base.length / 2 + by;
          const want = edit.clips.filter((c) => c !== base && c.start + c.length / 2 < center).length - i;
          if (want !== went) {
            put(() => moveClip(edit, base.id, want), true);
            went = want;
          }
        }
      } else if (text)
        put(
          (n) => ({
            ...n,
            titles: n.titles.map((t) =>
              t.id !== text.id
                ? t
                : mode === "right"
                  ? { ...t, length: Math.max(0.3, text.length + by) }
                  : mode === "left"
                    ? { ...t, start: Math.max(0, text.start + by), length: Math.max(0.3, text.length - by) }
                    : { ...t, start: Math.max(0, text.start + by) },
            ),
          }),
          true,
        );
    };
    const up = () => {
      last.current = 0;
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  };
  const seek = (e: PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const at = (x: number) => setTime(Math.min(total, Math.max(0, (x - box.left) / zoom)));
    setPlaying(false);
    at(e.clientX);
    const move = (m: globalThis.PointerEvent) => at(m.clientX);
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  };
  const width = Math.max(trackWidth, total * zoom + 16);
  const every = Math.max(Math.ceil(50 / zoom), Math.ceil(total / 2000), zoom > 90 ? 1 : zoom > 40 ? 2 : 5);
  const block = (c: Clip, i: number) => {
    const enter = c.kind === "audio" ? 0 : (edit.clips[i - 1]?.transition?.length ?? 0);
    const leave = c.transition?.length ?? 0;
    const style = {
      left: c.start * zoom,
      width: Math.max(8, c.length * zoom - (leave ? 0 : 2)),
      ...(c.kind === "audio" && { top: audio.rows[i]! * rowHeight + 2, height: rowHeight - 4, bottom: "auto" }),
      "--enter": enter * zoom + "px",
      "--leave": leave * zoom + "px",
    } as CSSProperties;
    return (
      <button
        type="button"
        key={c.id}
        onClick={() => setChosen(c.id)}
        aria-pressed={chosen === c.id}
        data-id={c.id}
        title={c.name}
        className={`clip clip-${c.kind}`}
        data-on={chosen === c.id || undefined}
        data-missing={missing.has(c.assetId) || undefined}
        data-enter={enter > 0 || undefined}
        style={style}
        onPointerDown={(e) => drag(e, c, "move")}
      >
        {missing.has(c.assetId) ? <span>Missing file · {c.name}</span> : (
          <>
            <Thumb clip={c} onError={() => setMissing((m) => new Set(m).add(c.assetId))} />
            <span>{c.name}</span>
          </>
        )}
        <i className="edge" onPointerDown={(e) => drag(e, c, "left")} />
        <i className="edge edge-r" onPointerDown={(e) => drag(e, c, "right")} />
      </button>
    );
  };
  const addButtons = (
    <>
      <Dialog open={picker} onOpenChange={setPicker}>
        <DialogTrigger asChild>
          <Button disabled={adding} variant={welcome ? "default" : "outline"}>
            <Library />
            Add from Library
          </Button>
        </DialogTrigger>
        <DialogContent>
          <DialogTitle>Add from Library</DialogTitle>
          <LibraryGrid
            kinds={["video", "image", "audio"]}
            onPick={({ ref, kind, name }) => {
              if (kind !== "video" && kind !== "audio" && kind !== "image") return;
              setPicker(false);
              setAdding(true);
              void fromLibrary(ref, kind, name ?? kind).finally(() => setAdding(false));
            }}
          />
        </DialogContent>
      </Dialog>
      <Button variant="secondary" disabled={adding} onClick={() => files.current?.click()}>
        <Upload />
        Add files
      </Button>
    </>
  );
  return (
    <div className="timeline-editor">
      <aside ref={tools} className="edit-tools">
        <h1 className="text-lg font-semibold">Editor</h1>
        {!welcome && addButtons}
        <input
          ref={files}
          type="file"
          hidden
          multiple
          accept={[ACCEPT.video, ACCEPT.image, ACCEPT.audio].join(",")}
          onChange={async (e) => {
            const selected = Array.from(e.target.files ?? []);
            e.target.value = "";
            setAdding(true);
            for (const file of selected) {
              if (!canvas.current) break;
              const kind = kindOfFile(file);
              if (kind !== "video" && kind !== "image" && kind !== "audio") {
                toast.error("Choose a video, picture or sound.");
                continue;
              }
              try {
                const asset = await postFile(file);
                void query.invalidateQueries({ queryKey: ["assets"] });
                await fromLibrary(asset.url, kind, file.name);
              } catch (err) {
                toast.error((err as Error).message);
              }
            }
            setAdding(false);
          }}
        />
        <div className="row">
          <Button
            variant="secondary"
            size="sm"
            className="grow"
            onClick={() => {
              const id = newId("title");
              put((e) => ({ ...e, titles: [...e.titles, { id, text: "Your title", start: time, length: 3 }] }));
              setChosen(id);
            }}
          >
            <Type size={18} />
            Title
          </Button>
        </div>
        {!edit.captions?.some((c) => c.id === chosen) && (
          <div className="edit-props">
            {title ? (
              <div className="stack">
                <span className="label">Title</span>
                <textarea
                  aria-label="Title"
                  className="input"
                  value={title.text}
                  onChange={(e) => put((n) => ({ ...n, titles: n.titles.map((t) => (t.id === title.id ? { ...t, text: e.target.value } : t)) }), true)}
                />
                <div className="row" key={title.id}>
                  {(["start", "length"] as const).map((key) => (
                    <Seconds
                      key={key}
                      label={key === "start" ? "Start (s)" : "Length (s)"}
                      value={title[key]}
                      onChange={(v) =>
                        put((e) => ({ ...e, titles: e.titles.map((t) => (t.id === chosen ? { ...t, [key]: Math.max(key === "start" ? 0 : 0.3, v) } : t)) }))
                      }
                    />
                  ))}
                </div>
              </div>
            ) : item ? (
              <div className="stack">
                <strong className="cut">{item.name}</strong>
                {item.kind === "audio" && (
                  <Seconds key={item.id} label="Start (s)" value={item.start} onChange={(start) => put((e) => changeClip(e, item.id, { start }))} />
                )}
                <Range
                  label="Length"
                  value={item.length}
                  min={0.2}
                  max={item.kind === "image" ? 20 : Math.max(0.3, item.full - item.from)}
                  step={0.1}
                  show={`${item.length.toFixed(1)} s`}
                  onChange={(length) => put((e) => changeClip(e, item.id, { length }), true)}
                />
                {item.kind !== "image" && (
                  <>
                    <Range
                      label="Starts inside the file at"
                      value={item.from}
                      min={0}
                      max={Math.max(0.1, item.full - 0.2)}
                      step={0.1}
                      show={`${item.from.toFixed(1)} s`}
                      onChange={(from) => put((e) => changeClip(e, item.id, { from }), true)}
                    />
                    <Range
                      label="Volume"
                      value={item.volume}
                      min={0}
                      max={1}
                      step={0.05}
                      show={`${Math.round(item.volume * 100)}%`}
                      onChange={(volume) => put((e) => changeClip(e, item.id, { volume }), true)}
                    />
                  </>
                )}
                {item.kind !== "audio" && (
                  <div className="row">
                    <Button size="sm" variant="secondary" onClick={() => put((e) => moveClip(e, item.id, -1))}>
                      <ArrowLeft size={13} />
                      Earlier
                    </Button>
                    <Button size="sm" variant="secondary" onClick={() => put((e) => moveClip(e, item.id, 1))}>
                      Later
                      <ArrowRight size={13} />
                    </Button>
                  </div>
                )}
              </div>
            ) : (
              <p className="faint small">Select a clip to trim it. Use + between clips for transitions. Space plays, S cuts, Delete removes.</p>
            )}
          </div>
        )}
        <CaptionTools
          edit={edit}
          time={time}
          chosen={chosen}
          put={put}
          select={(c) => {
            setChosen(c.id);
            jump(c.start);
          }}
          drop={() => drop()}
        />
        <p className="small faint">Export downloads an MP4 and saves it to your Library.</p>
      </aside>
      <section className="edit-view">
        <header className="row">
          {!welcome && (
            <Button size="sm" variant="outline" disabled={adding} asChild={!adding}>
              {adding ? "Edits" : (
                <Link href="/editor" prefetch={false} onNavigate={event => {
                  // A client transition skips beforeunload, so guard unsaved work here too.
                  if (queue.hasPending()) {
                    event.preventDefault();
                    if (status.error) toast.error(status.error);
                    else {
                      void queue.flush();
                      toast("Saving the latest changes. Open Edits when the save finishes.");
                    }
                    return;
                  }
                  // A new project's URL changed through replaceState. Returning to the
                  // same route can otherwise leave the old timeline mounted.
                  if (!initial && !media) restart();
                }}>Edits</Link>
              )}
            </Button>
          )}
          <input className="board-title" aria-label="Name" maxLength={80} value={edit.name} onChange={(e) => put((n) => ({ ...n, name: e.target.value }), true)} />
          <span role="status" className="small faint">{adding ? "Adding…" : status.label}</span>
          <span className="grow" />
          <select
            aria-label="Aspect ratio"
            className="rounded-md border bg-background px-2 py-1 text-sm"
            value={edit.aspect}
            onChange={(event) => put((e) => ({ ...e, aspect: event.target.value }))}
          >
            {["16:9", "9:16", "1:1", "4:5", "21:9"].map((a) => (
              <option key={a}>{a}</option>
            ))}
          </select>
          {busy === undefined ? (
            <Button size="sm" title="Download MP4 and save to Library" disabled={!total || !!unavailable} onClick={() => void exportFilm()}>
              <Download size={14} />
              Export MP4
            </Button>
          ) : (
            <Button size="sm" variant="secondary" onClick={() => stop.current?.abort()}>
              {Math.round(busy * 100)}% · Stop
            </Button>
          )}
        </header>
        <div className="edit-screen" data-welcome={welcome || undefined}>
          <canvas ref={canvas} width={W} height={H} aria-label="Preview" hidden={welcome} />
          {welcome && (
            <div className="edit-start">
              <Film aria-hidden />
              <p>Turn videos, pictures and sound into one movie.</p>
              <div className="row">{addButtons}</div>
              <RecentEdits />
            </div>
          )}
          {(status.error || unavailable) && (
            <div role="alert" className="edit-alert">
              {unavailable && <p>Missing file · {unavailable.name}. Remove this clip before exporting.</p>}
              {status.error && (
                <>
                  <p>{status.error}</p>
                  {status.conflict ? (
                    <>
                      <Button size="sm" onClick={() => {
                        put((e) => ({ ...e, name: e.name.slice(0, 73) + " (copy)" }));
                        void queue.flush(true);
                      }}>Save a copy</Button>
                      <Button size="sm" variant="outline" onClick={() => window.location.reload()}>Reload saved edit</Button>
                    </>
                  ) : <Button size="sm" onClick={() => void queue.flush()}>Retry save</Button>}
                </>
              )}
            </div>
          )}
        </div>
      </section>
      <section className="edit-line" aria-label="Timeline">
        <div className="edit-bar">
          <IconButton label="Undo" disabled={!history.past.length} onClick={() => step(undo)}>
            <Undo2 size={16} />
          </IconButton>
          <IconButton label="Redo" disabled={!history.future.length} onClick={() => step(redo)}>
            <Redo2 size={16} />
          </IconButton>
          <IconButton label="Cut here (S)" onClick={split}>
            <Scissors size={16} />
          </IconButton>
          <IconButton label="Delete" disabled={!chosen} onClick={() => drop()}>
            <Trash2 size={16} />
          </IconButton>
          <span className="grow" />
          <IconButton label="To the start" onClick={() => jump(0)}>
            <SkipBack size={16} />
          </IconButton>
          <button type="button" className="play" aria-label={playing ? "Pause" : "Play"} disabled={!total} onClick={() => setPlaying(!playing)}>
            {playing ? <Pause size={17} /> : <Play size={17} />}
          </button>
          <span className="small">
            {clock(time)} / {clock(total)}
          </span>
          <span className="grow" />
          <div style={{ width: 130 }}>
            <input
              type="range"
              aria-label="Zoom"
              min={Math.min(14, Math.floor(fit))}
              max={180}
              value={Math.round(zoom)}
              aria-valuetext={manualZoom ? manualZoom + " pixels per second" : "Automatic"}
              onChange={(e) => setZoom(e.target.valueAsNumber || undefined)}
              onDoubleClick={() => setZoom(undefined)}
            />
          </div>
        </div>
        <div className="tracks" ref={tracks}>
          <div style={{ width }} className="tracks-in">
            <div
              className="ruler"
              tabIndex={0}
              role="slider"
              aria-label="Playhead"
              aria-valuemin={0}
              aria-valuenow={time}
              aria-valuemax={total}
              onKeyDown={(e) => {
                if (e.key === "ArrowUp" || e.key === "ArrowDown") {
                  e.preventDefault();
                  jump(Math.min(total, Math.max(0, time + (e.key === "ArrowUp" ? 1 : -1) / 24)));
                } else if (e.key === "Home" || e.key === "End") {
                  e.preventDefault();
                  jump(e.key === "Home" ? 0 : total);
                }
              }}
              onPointerDown={seek}
            >
              {Array.from({ length: Math.ceil(width / zoom / every) }, (_, i) => (
                <span key={i} style={{ left: i * every * zoom }}>
                  {clock(i * every)}
                </span>
              ))}
            </div>
            <div className="track track-title">
              {edit.titles.map((t) => (
                <button
                  type="button"
                  key={t.id}
                  onClick={() => setChosen(t.id)}
                  className="clip clip-title"
                  aria-pressed={chosen === t.id}
                  data-id={t.id}
                  data-on={chosen === t.id || undefined}
                  style={{ left: t.start * zoom, width: Math.max(8, t.length * zoom - 2) }}
                  onPointerDown={(e) => drag(e, t, "move")}
                >
                  <span>{t.text || "Empty title"}</span>
                  <i className="edge" onPointerDown={(e) => drag(e, t, "left")} />
                  <i className="edge edge-r" onPointerDown={(e) => drag(e, t, "right")} />
                </button>
              ))}
            </div>
            <div className="track track-caption" role="group" aria-label="Caption track">
              {edit.captions?.map((c) => (
                <button
                  type="button"
                  className="clip clip-caption"
                  aria-pressed={chosen === c.id}
                  data-id={c.id}
                  key={c.id}
                  data-on={chosen === c.id || undefined}
                  style={{ left: c.start * zoom, width: Math.max(8, c.length * zoom - 2) }}
                  onClick={() => {
                    setChosen(c.id);
                    jump(c.start);
                  }}
                >
                  <span>{c.text || "Empty caption"}</span>
                </button>
              ))}
            </div>
            <div className="track track-picture" role="group" aria-label="Picture track">
              {edit.clips.map(block)}
              {edit.clips.slice(1).map((c, i) => (
                <Join key={c.id} edit={edit} i={i} zoom={zoom} put={put} seek={jump} />
              ))}
            </div>
            <div className="track track-sound" role="group" aria-label="Audio tracks" style={{ height: audio.count * rowHeight }}>
              {edit.sounds.map(block)}
            </div>
            <i className="playhead" style={{ left: time * zoom }} />
          </div>
        </div>
      </section>
    </div>
  );
}
