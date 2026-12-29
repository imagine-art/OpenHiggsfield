"use client";

import { Copy, Loader2, Users } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import type { RoomReply, RoomState } from "@/lib/canvas-room";
import { nodeLabel, outline } from "@/lib/catalog/canvas";
import type { CanvasPage } from "@/lib/catalog/canvas-board";
import { toastError } from "@/lib/refusals";
import { BoardEditor, type BoardHost } from "./canvas-editor";
import { keepSession, roomAction, sessionSlot } from "./room-api";
import { Schematic } from "./template-card";
import { useCanvasActions } from "./use-canvas";

const date = (at: number) => new Date(at).toLocaleString(undefined, { dateStyle: "short", timeStyle: "short" });
const denied = (e: unknown) => (e as { status?: number })?.status === 403;

function RoomNotice({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto max-w-md space-y-4 px-5 py-16">
      <Users className="size-7 text-brand-text" />
      <h1 className="font-heading text-2xl">Canvas room</h1>
      {children}
      <Link className="block text-sm underline underline-offset-4" href="/canvas">Back to Canvas</Link>
    </div>
  );
}

function ReadBoard({ room }: { room: RoomState }) {
  return (
    <section aria-label="Shared canvas" className="mx-auto max-w-4xl space-y-5 px-4 py-6">
      <h1 className="font-heading text-2xl">{room.board.name}</h1>
      <p className="text-sm text-muted-foreground">View only · Revision {room.version} · {room.members.filter(m => m.online).length} online</p>
      {room.board.pages.map(p => (
        <section key={p.id}>
          <h2 className="text-lg font-semibold">{p.name}</h2>
          <div className="my-3 h-52 rounded-xl border bg-muted"><Schematic outline={outline(p.graph)} labeled /></div>
          <ol className="grid gap-3 sm:grid-cols-2">
            {p.graph.nodes.map(n => (
              <li key={n.id} className="min-w-0 rounded-xl border p-3">
                <h3 className="font-medium">{nodeLabel(n)}</h3>
                <p className="mt-1 text-sm whitespace-pre-wrap text-muted-foreground wrap-anywhere">{n.data.text || n.data.prompt}</p>
              </li>
            ))}
          </ol>
        </section>
      ))}
      <Link href="/canvas" className="underline underline-offset-4">Back to Canvas</Link>
    </section>
  );
}

function LiveRoom({ initial, session, onEnd }: { initial: RoomState; session: string; onEnd: (message: string) => void }) {
  const router = useRouter();
  const { create } = useCanvasActions();
  const [room, setRoom] = useState(initial);
  const [panel, setPanel] = useState(false);
  const [offline, setOffline] = useState(false);
  const [busy, setBusy] = useState(false);
  const [invite, setInvite] = useState("");
  const [recovery, setRecovery] = useState<CanvasPage[]>();
  const [pick, setPick] = useState("");
  const [closing, setClosing] = useState(false);
  const host = room.role === "host";
  const end = useCallback((message: string) => {
    sessionStorage.removeItem(sessionSlot(initial.board.id));
    onEnd(message);
  }, [onEnd, initial.board.id]);

  const update = useCallback((next: RoomState) => {
    setOffline(false);
    setRoom(previous => {
      if (next.version < previous.version) return previous;
      if (next.version !== previous.version) return next;
      // A presence heartbeat alone leaves the graph and its viewport intact.
      return { ...previous, members: next.members };
    });
  }, []);

  useEffect(() => {
    let live = true;
    let timer: ReturnType<typeof setTimeout>;
    const sync = async () => {
      try {
        const next = await roomAction({ action: "sync", session });
        if (live) update(next.room);
      } catch (error) {
        if (live && denied(error)) return end("Your access ended. Ask the host for a new invitation.");
        if (live) setOffline(true);
      }
      if (live) timer = setTimeout(sync, document.hidden ? 10_000 : 1800);
    };
    timer = setTimeout(sync, 1800);
    return () => { live = false; clearTimeout(timer); };
  }, [session, end, update]);

  const act = async (action: string, data: Record<string, unknown> = {}) => {
    setBusy(true);
    try {
      const next = await roomAction({ action, session, ...data });
      if (action === "close" || action === "leave") return end(action === "close" ? "Room closed. Your original board is unchanged." : "You left the room.");
      update(next.room);
      if (next.invitation) setInvite(location.origin + "/canvas/room#invite=" + next.invitation);
      if (action === "revoke") setInvite("");
      if (action === "restore") {
        setPick("");
        setPanel(false);
        toast.success("Restored as a new revision");
      }
    } catch (error) {
      toastError(error);
    } finally {
      setBusy(false);
    }
  };

  const save = useCallback<BoardHost["save"]>(async (pages, keepalive, version) => {
    try {
      const next = await roomAction({ action: "save", session, pages, version }, keepalive);
      update(next.room);
      setRecovery(undefined);
    } catch (error) {
      if (denied(error)) end("Your access ended. Ask the host for a new invitation.");
      else if ((error as { status?: number }).status === 409) setRecovery(pages);
      throw error;
    }
  }, [session, update, end]);

  const copy = async () => {
    setBusy(true);
    try {
      const board = await create({ name: ("Copy of " + room.board.name).slice(0, 80), pages: room.board.pages });
      router.push("/canvas/" + board.id);
    } catch (error) {
      toastError(error);
    } finally {
      setBusy(false);
    }
  };

  const downloadDraft = () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify({ name: room.board.name, pages: recovery }, null, 2)], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "canvas-draft.json";
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const remote = useMemo(() => ({ version: room.version, pages: room.board.pages }), [room.version, room.board.pages]);
  const view = useMemo(() => ({ canvas: initial.board, generations: [] }), [initial]);
  const people = room.members.filter(m => m.online).length;
  const openPanel = <Button variant="secondary" className="rounded-full" size="sm" onClick={() => setPanel(true)}><Users /> Room · {people}</Button>;
  const boardHost: BoardHost = {
    save, rename: async () => {},
    visitor: {
      room: remote,
      savedLabel: "Synced",
      run: () => toast("Run models from a private copy. Room edits never start a model."),
      action: () => openPanel,
      note: (
        <div className="flex flex-wrap items-center gap-2 border-b bg-muted/40 px-4 py-2 text-xs">
          {recovery ? (
            <>
              <span role="alert">Conflicting edits. Save your draft before reloading.</span>
              <Button size="sm" variant="outline" onClick={downloadDraft}>Download draft</Button>
              <Button size="sm" onClick={() => location.reload()}>Load latest</Button>
            </>
          ) : (
            <span role="status">{offline ? "Reconnecting…" : `Live room · Revision ${room.version}`} · {host ? "Host" : "Editor"} · Workflow only, no files or model runs</span>
          )}
        </div>
      ),
    },
  };

  return (
    <>
      {room.role === "viewer" ? (
        <>
          <div className="flex justify-end border-b px-4 py-2">{openPanel}</div>
          {offline && <p role="status">Reconnecting…</p>}
          <ReadBoard room={room} />
        </>
      ) : <BoardEditor id={initial.board.id} initial={initial.board} view={view} host={boardHost} />}
      <Dialog open={panel} onOpenChange={setPanel}>
        <DialogContent className="max-h-[85dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Canvas room</DialogTitle>
            <DialogDescription>{room.board.name} · Ends {date(room.expires)}. The original board stays private.</DialogDescription>
          </DialogHeader>
          {host && (
            <section className="space-y-2">
              <h3 className="text-sm font-semibold">Single-use invitation</h3>
              <p className="text-xs text-muted-foreground">Valid for up to 30 minutes for someone with access to this studio. Send the link only to the intended person.</p>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" disabled={busy} onClick={() => void act("invite", { role: "editor" })}>Invite editor</Button>
                <Button size="sm" variant="outline" disabled={busy} onClick={() => void act("invite", { role: "viewer" })}>Invite viewer</Button>
              </div>
              {invite && (
                <div className="flex gap-2">
                  <Input aria-label="Invitation link" readOnly value={invite} onFocus={e => e.target.select()} />
                  <Button variant="secondary" aria-label="Copy invitation" onClick={() => void navigator.clipboard.writeText(invite).then(() => toast.success("Link copied"), () => toast.error("Select the link and copy it."))}><Copy /></Button>
                </div>
              )}
            </section>
          )}
          <ul className="divide-y">
            {room.members.map(m => (
              <li key={m.id} className="flex items-center gap-2 py-2 text-sm">
                <span className="min-w-0 flex-1 truncate">{m.name} · {m.role}</span>
                <span className="text-xs text-muted-foreground">{m.pending ? "Pending" : m.online ? "Online" : "Away"}</span>
                {host && m.role !== "host" && (
                  <Button size="sm" variant="outline" disabled={busy} aria-label={"Revoke " + m.name} onClick={() => void act("revoke", { member: m.id })}>Revoke</Button>
                )}
              </li>
            ))}
          </ul>
          {host && !!room.history?.length && (
            <section className="space-y-2">
              <h3 className="text-sm font-semibold">Restore a revision</h3>
              <p className="text-xs text-muted-foreground">Restore adds a new revision for everyone. The current one stays in recent history.</p>
              <div className="flex gap-2">
                <select className="min-w-0 flex-1 rounded-lg border bg-background px-2 text-sm" value={pick} onChange={e => setPick(e.target.value)} aria-label="Revision">
                  <option value="">Recent revisions</option>
                  {room.history.map(h => <option key={h.version} value={h.version}>#{h.version} · {date(h.at)}</option>)}
                </select>
                <Button size="sm" variant="outline" disabled={busy || !pick} onClick={() => void act("restore", { version: room.version, restore: Number(pick) })}>Restore</Button>
              </div>
            </section>
          )}
          <div className="flex flex-wrap gap-2">
            {host && <Button size="sm" disabled={busy} onClick={() => void copy()}>Save private copy</Button>}
            <Button variant="outline" size="sm" disabled={busy} onClick={() => void act("leave")}>Leave room</Button>
            {host && <Button variant="destructive" size="sm" disabled={busy} onClick={() => closing ? void act("close") : setClosing(true)}>{closing ? "Confirm close" : "Close room"}</Button>}
          </div>
          {closing && <p className="text-sm text-destructive">Closing removes everyone’s access and deletes every room revision. Save a private copy first.</p>}
        </DialogContent>
      </Dialog>
    </>
  );
}

export function CanvasRoom() {
  const [reply, setReply] = useState<RoomReply>();
  const [message, setMessage] = useState("");
  const [invite, setInvite] = useState("");
  const [name, setName] = useState("");
  const [joining, setJoining] = useState(false);
  useEffect(() => {
    let live = true;
    const load = async () => {
      const hash = new URLSearchParams(location.hash.slice(1));
      const invitation = hash.get("invite");
      if (invitation) return setInvite(invitation);
      const id = hash.get("room");
      const session = id && sessionStorage.getItem(sessionSlot(id));
      if (!session) return setMessage("Open an invitation from the host or start a room from a saved canvas.");
      const result = await roomAction({ action: "sync", session });
      if (live) setReply({ ...result, session });
    };
    void load().catch((error) => { if (live) setMessage(error.message); });
    return () => { live = false; };
  }, []);

  async function join() {
    setJoining(true);
    try {
      const next = await roomAction({ action: "join", invitation: invite, name });
      history.replaceState(null, "", keepSession(next));
      setInvite("");
      setReply(next);
    } catch (error) {
      setMessage((error as Error).message);
    } finally {
      setJoining(false);
    }
  }

  if (message) return <RoomNotice><p role="alert">{message}</p></RoomNotice>;
  if (reply?.session) return <LiveRoom initial={reply.room} session={reply.session} onEnd={setMessage} />;
  if (!invite) return <RoomNotice><Loader2 className="animate-spin" aria-label="Opening room" /></RoomNotice>;
  return (
    <RoomNotice>
      <p className="text-sm text-muted-foreground">This invitation opens a shared workflow. Your display name will be visible to others in the room.</p>
      <form className="space-y-3" onSubmit={e => { e.preventDefault(); void join(); }}>
        <Input aria-label="Display name" placeholder="Display name" value={name} onChange={e => setName(e.target.value)} required maxLength={40} />
        <Button disabled={joining || !name.trim()} type="submit">Join room</Button>
      </form>
    </RoomNotice>
  );
}
