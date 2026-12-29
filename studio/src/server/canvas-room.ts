import "server-only";
import { createHash } from "node:crypto";
import { isDeepStrictEqual as same } from "node:util";
import { z } from "zod";
import type { RoomReply, RoomRole, RoomState } from "@/lib/canvas-room";
import { undoDoc } from "@/lib/canvas-history";
import { singleInput } from "@/lib/catalog/canvas";
import type { CanvasPage } from "@/lib/catalog/canvas-board";
import { isShareToken } from "@/lib/share";
import type { RequestViewer } from "./auth";
import { getCanvas, parsePages } from "./canvas";
import { db } from "./db";
import { newToken } from "./share-access";

const DAY = 24 * 60 * 60_000;
const INVITE_TTL = 30 * 60_000;
const HISTORY = 12;
const MAX_DOC = 1024 * 1024;
const Token = z.string().refine(isShareToken);
const Name = z.string().trim().min(1).max(40);
const Version = z.number().int().positive();
const Action = z.discriminatedUnion("action", [
  z.object({ action: z.literal("start"), canvas: z.string().min(1).max(40) }),
  z.object({ action: z.literal("join"), invitation: Token, name: Name }),
  z.object({ action: z.literal("invite"), session: Token, role: z.enum(["editor", "viewer"]) }),
  z.object({ action: z.literal("revoke"), session: Token, member: z.string().max(40) }),
  z.object({ action: z.literal("sync"), session: Token, version: Version.optional() }),
  z.object({ action: z.literal("save"), session: Token, version: Version, pages: z.unknown() }),
  z.object({ action: z.literal("restore"), session: Token, version: Version, restore: Version }),
  z.object({ action: z.literal("close"), session: Token }),
  z.object({ action: z.literal("leave"), session: Token }),
]);

export class RoomError extends Error {
  constructor(message: string, readonly status = 400) {
    super(message);
  }
}

const unavailable = () => new RoomError("This room link has expired or been revoked. Ask the host for a new invitation.", 403);
const conflict = () => new RoomError("A collaborator edited the same part of the board. Keep a copy before loading the latest version.", 409);
const hash = (token: string) => createHash("sha256").update(token).digest("hex");
const ready = new WeakSet<ReturnType<typeof db>>();

function store() {
  const d = db();
  if (!ready.has(d)) {
    d.exec(`
      CREATE TABLE IF NOT EXISTS canvas_rooms (
        id TEXT PRIMARY KEY, source TEXT UNIQUE NOT NULL REFERENCES canvases(id) ON DELETE CASCADE,
        name TEXT NOT NULL, version INTEGER NOT NULL, created INTEGER NOT NULL, expires INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS canvas_room_members (
        id TEXT PRIMARY KEY, room TEXT NOT NULL REFERENCES canvas_rooms(id) ON DELETE CASCADE,
        role TEXT NOT NULL, label TEXT NOT NULL, token_hash TEXT NOT NULL UNIQUE,
        principal TEXT, expires INTEGER NOT NULL, seen INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS canvas_room_access ON canvas_room_members(room);
      CREATE TABLE IF NOT EXISTS canvas_room_versions (
        room TEXT NOT NULL REFERENCES canvas_rooms(id) ON DELETE CASCADE,
        version INTEGER NOT NULL, pages TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY(room, version)
      );
    `);
    ready.add(d);
  }
  return d;
}

interface Room { id: string; name: string; version: number; created: number; expires: number }
interface Member { id: string; room: string; label: string; role: RoomRole; expires: number; seen: number; principal: string | null }
interface Revision { pages: string; at: number }

/** A room holds the workflow, never a live view of someone's private assets or generations. */
export function roomPages(input: unknown): CanvasPage[] {
  const parsed = parsePages(input);
  if (!parsed) throw new RoomError("Check the board's steps and connections before sharing.");
  for (const p of parsed) {
    const used = new Set<string>();
    for (const wire of p.graph.edges) {
      const endpoint = JSON.stringify([wire.target, wire.targetHandle]);
      if (used.has(endpoint) && singleInput(p.graph, wire.target, wire.targetHandle)) throw conflict();
      used.add(endpoint);
    }
    for (const n of p.graph.nodes) {
      const d = n.data;
      for (const field of ["url", "name", "preview", "elementId", "handle", "pinned", "dubId", "pixelSignature"]) delete d[field];
      if (d.params) {
        delete d.params.extra;
        delete d.params.voice;
      }
      if (d.kinetic) {
        delete d.kinetic.brand.logo;
        delete d.kinetic.media;
        delete d.kinetic.layers;
      }
    }
  }
  const pages = JSON.stringify(undoDoc(parsed));
  if (Buffer.byteLength(pages) > MAX_DOC) throw new RoomError("This room can hold up to 1 MB of workflow data. Remove a page or shorten the text.", 413);
  if (pages.includes("/api/files/")) throw new RoomError("Remove private file links before sharing this board.");
  return JSON.parse(pages);
}

// Merge independent edits by stable id. Concurrent changes to the same value require
// explicit recovery. A move can merge with an edit to that node's words.
function merge(base: unknown, mine: unknown, latest: unknown): unknown {
  if (same(base, mine)) return latest;
  if (same(base, latest) || same(mine, latest)) return mine;
  if (Array.isArray(base) && Array.isArray(mine) && Array.isArray(latest)) {
    const index = (items: { id: string }[]) => {
      if (!items.every((x) => x && typeof x.id === "string")) throw conflict();
      const byId = new Map(items.map((x) => [x.id, x]));
      if (byId.size !== items.length) throw conflict();
      return byId;
    };
    const a = index(base), b = index(mine), c = index(latest);
    const keys = new Set([...c.keys(), ...b.keys()]);
    return [...keys].map((key) => merge(a.get(key), b.get(key), c.get(key))).filter((x) => x !== undefined);
  }
  const record = (x: unknown): x is Record<string, unknown> => !!x && typeof x === "object" && !Array.isArray(x);
  if (record(base) && record(mine) && record(latest)) {
    const keys = new Set([...Object.keys(mine), ...Object.keys(latest)]);
    return Object.fromEntries([...keys].map((key) => [key, merge(base[key], mine[key], latest[key])]).filter(([, v]) => v !== undefined));
  }
  throw conflict();
}

function revision(id: string, version: number): Revision {
  const row = store().prepare("SELECT pages, at FROM canvas_room_versions WHERE room=? AND version=?").get(id, version) as Revision | undefined;
  if (!row) throw conflict();
  return row;
}

function write(room: Room, pages: CanvasPage[], now: number) {
  const d = store();
  room.version++;
  d.prepare("UPDATE canvas_rooms SET version=? WHERE id=?").run(room.version, room.id);
  d.prepare("INSERT INTO canvas_room_versions VALUES (?,?,?,?)").run(room.id, room.version, JSON.stringify(pages), now);
  d.prepare("DELETE FROM canvas_room_versions WHERE room=? AND version<=?").run(room.id, room.version - HISTORY);
}

function state(room: Room, role: RoomRole, now: number): RoomState {
  const d = store();
  const v = revision(room.id, room.version);
  const rows = d.prepare("SELECT id, label, role, principal, expires, seen FROM canvas_room_members WHERE room=? ORDER BY rowid").all(room.id) as Member[];
  const members = rows.filter((m) => role === "host" || m.principal).map((m) => ({
    id: m.id, name: m.label, role: m.role, pending: !m.principal, online: !!m.principal && m.seen > now - 30_000, expires: m.expires,
  }));
  const history = role === "host" ? d.prepare("SELECT version, at FROM canvas_room_versions WHERE room=? AND version<? ORDER BY version DESC").all(room.id, room.version) as RoomState["history"] : undefined;
  return {
    board: { id: room.id, name: room.name, pages: JSON.parse(v.pages), runs: {}, templateId: null, createdAt: room.created, updatedAt: v.at, editedAt: v.at },
    version: room.version, role, expires: room.expires, members, history,
  };
}

export function roomRequest(viewer: RequestViewer, body: unknown, now = Date.now()): RoomReply | { closed: true } {
  if (viewer.kind === "guest") throw unavailable();
  const principal = viewer.kind === "owner" ? "owner" : "account:" + viewer.account.id;
  const payload = Action.safeParse(body);
  if (!payload.success) throw new RoomError("Check the invitation and try again.");
  const a = payload.data;
  const d = store();
  return d.transaction((): RoomReply | { closed: true } => {
    d.prepare("DELETE FROM canvas_rooms WHERE expires<=?").run(now);
    d.prepare("DELETE FROM canvas_room_members WHERE expires<=?").run(now);
    if (a.action === "start") {
      if (viewer.kind !== "owner") throw unavailable();
      const source = getCanvas(a.canvas);
      if (!source) throw unavailable();
      let room = d.prepare("SELECT * FROM canvas_rooms WHERE source=?").get(a.canvas) as Room | undefined;
      if (!room) {
        room = { id: newToken().id, version: 0, name: source.name, created: now, expires: now + DAY };
        d.prepare("INSERT INTO canvas_rooms VALUES (?,?,?,?,?,?)").run(room.id, source.id, room.name, 0, room.created, room.expires);
        write(room, roomPages(source.pages), now);
      }
      const session = newToken();
      d.prepare("DELETE FROM canvas_room_members WHERE room=? AND role='host'").run(room.id);
      d.prepare("INSERT INTO canvas_room_members VALUES (?,?,?,?,?,?,?,?)").run(session.id, room.id, "host", "Host", session.hash, principal, room.expires, now);
      return { room: state(room, "host", now), session: session.token };
    }
    const m = d.prepare("SELECT * FROM canvas_room_members WHERE token_hash=?").get(hash(a.action === "join" ? a.invitation : a.session)) as Member | undefined;
    if (!m) throw unavailable();
    const room = d.prepare("SELECT * FROM canvas_rooms WHERE id=?").get(m.room) as Room | undefined;
    if (!room) throw unavailable();
    if (a.action === "join") {
      if (m.principal || m.role === "host") throw unavailable();
      const session = newToken();
      d.prepare("UPDATE canvas_room_members SET token_hash=?, principal=?, label=?, expires=?, seen=? WHERE id=?").run(session.hash, principal, a.name, room.expires, now, m.id);
      return { room: state(room, m.role, now), session: session.token };
    }
    if (m.principal !== principal) throw unavailable();
    if (a.action === "leave") {
      d.prepare("DELETE FROM canvas_room_members WHERE id=?").run(m.id);
      return { closed: true };
    }
    if (now - m.seen >= 10_000) d.prepare("UPDATE canvas_room_members SET seen=? WHERE id=?").run(now, m.id);
    if (a.action === "sync") return { room: state(room, m.role, now) };
    if (a.action === "save") {
      if (m.role === "viewer") throw unavailable();
      const latest = JSON.parse(revision(room.id, room.version).pages);
      const mine = roomPages(a.pages);
      const combined = a.version === room.version ? null : merge(JSON.parse(revision(room.id, a.version).pages), mine, latest) as CanvasPage[];
      const pages = combined ? roomPages(combined) : mine;
      // A concurrent node deletion can leave the other person's new connection
      // dangling. Never commit a merge if graph cleanup dropped one of their edits.
      if (combined && combined.some((page, i) => page.graph.nodes.length !== pages[i].graph.nodes.length || page.graph.edges.length !== pages[i].graph.edges.length)) throw conflict();
      if (!same(latest, pages)) write(room, pages, now);
      return { room: state(room, m.role, now) };
    }
    if (m.role !== "host" || principal !== "owner") throw unavailable();
    if (a.action === "close") {
      d.prepare("DELETE FROM canvas_rooms WHERE id=?").run(room.id);
      return { closed: true };
    }
    if (a.action === "invite") {
      const count = d.prepare("SELECT count(*) AS n FROM canvas_room_members WHERE room=?").get(room.id) as { n: number };
      if (count.n >= 17) throw new RoomError("Remove a participant or pending invitation first. A room has 16 guest places.");
      const invitation = newToken();
      d.prepare("INSERT INTO canvas_room_members VALUES (?,?,?,?,?,?,?,?)").run(invitation.id, room.id, a.role, "Invitation", invitation.hash, null, Math.min(room.expires, now + INVITE_TTL), 0);
      return { room: state(room, m.role, now), invitation: invitation.token };
    }
    if (a.action === "revoke") {
      if (!d.prepare("DELETE FROM canvas_room_members WHERE id=? AND room=? AND role!='host'").run(a.member, room.id).changes) throw unavailable();
    }
    if (a.action === "restore") {
      if (a.version !== room.version) throw conflict();
      write(room, JSON.parse(revision(room.id, a.restore).pages), now);
    }
    return { room: state(room, m.role, now) };
  }).immediate();
}
