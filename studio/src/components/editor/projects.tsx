"use client";

import { useQuery } from "@tanstack/react-query";
import { AudioLines, Check, Copy, Film, Pencil, Trash2, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { IconButton } from "./controls";
import type { Edit, EditCard } from "./edit";
import { edits } from "./requests";

const href = (id: string) => "/editor?id=" + encodeURIComponent(id);

type Status = { label: string; error?: string; conflict?: boolean };

export function useAutosave(initial?: EditCard) {
  const [status, setStatus] = useState<Status>({ label: initial ? "Saved" : "New edit" });
  const [queue] = useState(() => saveQueue(initial, setStatus));
  useEffect(() => queue.listen(), [queue]);
  return { status, queue };
}

// Serialize saves. A change during a request must use the revision returned by that request.
export function saveQueue(initial: EditCard | undefined, setStatus: (s: Status) => void) {
  let card = initial;
  let pending: Edit | undefined;
  let timer: ReturnType<typeof setTimeout>;
  let saving = false;
  let conflict = false;
  let mounted = false;
  async function flush(copy = false) {
    clearTimeout(timer);
    if (saving || !pending || (conflict && !copy)) return;
    saving = true;
    setStatus({ label: "Saving…" });
    const doc = pending;
    const creating = !card || copy;
    try {
      const saved = card && !copy
        ? await edits<EditCard>(card.id, "PATCH", { revision: card.revision, doc })
        : await edits<EditCard>("", "POST", { doc });
      if (mounted && creating) window.history.replaceState(null, "", href(saved.id));
      card = saved;
      conflict = false;
      if (pending === doc) {
        pending = undefined;
        setStatus({ label: "Saved" });
      } else {
        clearTimeout(timer);
        timer = setTimeout(() => void flush(), mounted ? 500 : 0);
      }
    } catch (err) {
      const { message, status } = err as Error & { status: number };
      conflict ||= !creating && (status === 409 || status === 404);
      setStatus({ label: "Not saved", error: message, conflict });
    } finally {
      saving = false;
    }
  }
  return {
    hasPending: () => !!pending,
    change(doc: Edit) {
      pending = doc;
      if (conflict || saving) return;
      setStatus({ label: "Saving…" });
      clearTimeout(timer);
      timer = setTimeout(() => void flush(), 600);
    },
    flush,
    listen() {
      mounted = true;
      const leave = () => void flush();
      const hide = () => {
        if (document.hidden) leave();
      };
      const warn = (event: BeforeUnloadEvent) => {
        if (pending) {
          leave();
          event.preventDefault();
          event.returnValue = true;
        }
      };
      window.addEventListener("beforeunload", warn);
      window.addEventListener("pagehide", leave);
      document.addEventListener("visibilitychange", hide);
      return () => {
        mounted = false;
        window.removeEventListener("beforeunload", warn);
        window.removeEventListener("pagehide", leave);
        document.removeEventListener("visibilitychange", hide);
        leave();
      };
    },
  };
}

function Cover({ card }: { card: EditCard }) {
  const [failed, setFailed] = useState(false);
  if (failed) return <span className="text-xs">Missing</span>;
  if (card.kind === "audio") return <AudioLines />;
  if (!card.cover) return <Film />;
  if (card.kind === "video") return <video muted playsInline preload="metadata" src={card.cover + "#t=0.1"} onError={() => setFailed(true)} />;
  // eslint-disable-next-line @next/next/no-img-element
  return <img alt="" loading="lazy" src={card.cover} onError={() => setFailed(true)} />;
}

export function RecentEdits() {
  const list = useQuery({ queryKey: ["editor-projects"], queryFn: () => edits<{ items: EditCard[]; removed?: EditCard }>(), retry: false, gcTime: 0 });
  const [renaming, setRenaming] = useState<EditCard>();
  const removed = list.data?.removed;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setRenaming(undefined);
      await list.refetch();
      setBusy(false);
    }
  }
  return (
    <section aria-label="Recent edits" className="recent-edits">
      <h2 className="font-semibold">Recent edits</h2>
      {list.isPending && <p role="status">Loading…</p>}
      {list.isError && <Button variant="outline" onClick={() => void list.refetch()}>Try loading edits again</Button>}
      {list.data?.items.length === 0 && <p className="faint">Your edits will appear here.</p>}
      {error && <p role="alert">{error}</p>}
      {removed && (
        <div role="status" className="row">
          <span className="cut">Deleted {removed.name}</span>
          <Button size="sm" aria-label="Undo deletion" disabled={busy} onClick={() => void run(async () => {
            await edits(removed.id, "PATCH", { revision: removed.revision, restore: true });
          })}>Undo</Button>
        </div>
      )}
      {list.data?.items.map((card) => (
        <div className="edit-card" key={card.id}>
          {renaming?.id === card.id ? (
            <form className="row w-full" onSubmit={(event) => {
              event.preventDefault();
              void run(async () => {
                await edits(card.id, "PATCH", { revision: renaming.revision, name: renaming.name });
              });
            }}>
              <input autoFocus className="input" aria-label="Edit name" maxLength={80} value={renaming.name}
                onChange={(e) => setRenaming({ ...renaming, name: e.target.value })}
                onKeyDown={(e) => { if (e.key === "Escape") setRenaming(undefined); }} />
              <IconButton type="submit" label="Save name" disabled={busy || !renaming.name.trim()}><Check /></IconButton>
              <IconButton type="button" label="Cancel" onClick={() => setRenaming(undefined)}><X /></IconButton>
            </form>
          ) : (
            <>
              <a href={href(card.id)} className="row min-w-0 grow" aria-label={"Open " + card.name}>
                <span className="edit-cover"><Cover card={card} key={card.cover} /></span>
                <span className="min-w-0">
                  <strong className="block cut">{card.name}</strong>
                  <time className="small faint" dateTime={new Date(card.updatedAt).toISOString()}>{new Date(card.updatedAt).toLocaleDateString()}</time>
                </span>
              </a>
              <IconButton label={"Rename " + card.name} disabled={busy} onClick={() => setRenaming(card)}><Pencil /></IconButton>
              <IconButton label={"Duplicate " + card.name} disabled={busy} onClick={() => void run(async () => {
                await edits("", "POST", { duplicate: card.id });
              })}><Copy /></IconButton>
              <IconButton label={"Delete " + card.name} disabled={busy} onClick={() => void run(async () => {
                await edits(card.id, "DELETE", { revision: card.revision });
              })}><Trash2 /></IconButton>
            </>
          )}
        </div>
      ))}
    </section>
  );
}
