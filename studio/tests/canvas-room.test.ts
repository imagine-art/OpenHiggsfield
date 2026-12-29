import { describe, expect, it, vi } from "vitest";
import type { RoomReply } from "@/lib/canvas-room";
import { accountMayChange } from "@/lib/guest-access";
import { recordForPath } from "@/lib/record-pages";
import type { RequestViewer } from "@/server/auth";
import { tempDir } from "./helpers/temp-dir";

vi.mock("next/server", async (load) => ({ ...(await load<typeof import("next/server")>()), connection: async () => {} }));
process.env.FUOBE_DATA_DIR = tempDir("fuobe-room-");
process.env.COMFYUI_URL = "http://127.0.0.1:9";

const { createCanvas, getCanvas, deleteCanvas } = await import("@/server/canvas");
const { roomRequest } = await import("@/server/canvas-room");
const { db } = await import("@/server/db");
const { POST } = await import("@/app/api/canvas/room/route");
const owner: RequestViewer = { kind: "owner" };
const account = (id: string): RequestViewer => ({ kind: "account", account: { id, email: id + "@example.invalid", hash: "", createdAt: 0 } });
const editor = account("editor");
const other = account("other");
const now = Date.now();
function call(who: RequestViewer, body: unknown, at = now) {
  return roomRequest(who, body, at) as RoomReply;
}
function start() {
  const original = createCanvas({ name: "Private board", templateId: "motion-postcard", engine: "open" });
  const host = call(owner, { action: "start", canvas: original.id });
  return { original, host, session: host.session! };
}
function invite(session: string, role = "editor") {
  return call(owner, { action: "invite", session, role }).invitation!;
}
function join(invitation: string, viewer = editor) {
  return call(viewer, { action: "join", invitation, name: "Guest" }).session!;
}
const sync = (session: string) => ({ action: "sync", session });

describe("Shared Canvas rooms", () => {
  it("marks every route response private and refuses missing or malformed grants", async () => {
    const request = (body: unknown) => POST(new Request("http://127.0.0.1/api/canvas/room", { method: "POST", body: JSON.stringify(body) }));
    const original = createCanvas({ name: "API test" });
    const created = await request({ action: "start", canvas: original.id });
    expect(created.status).toBe(200);
    expect(created.headers.get("Cache-Control")).toContain("no-store");
    const result = await created.json();
    expect((await request(sync(result.session))).status).toBe(200);
    expect((await request({ action: "sync" })).status).toBe(400);
    expect((await request(sync(original.id))).status).toBe(400);
    const closed = await request({ action: "close", session: result.session });
    expect(await closed.json()).toEqual({ closed: true });
    const gone = await request(sync(result.session));
    expect(gone.status).toBe(403);
    expect(gone.headers.get("Cache-Control")).toContain("no-store");
    expect(await gone.json()).not.toHaveProperty("room");
  });

  it("reserves one page and one membership-checked POST without exposing other board operations", () => {
    expect(recordForPath("/canvas/room")).toBeNull();
    expect(recordForPath("/canvas/room/")).toBeNull();
    expect(recordForPath("/canvas/room-copy")).toEqual({ kind: "canvas", ids: ["room-copy"] });
    expect(accountMayChange("POST", "/api/canvas/room", "")).toBe(true);
    expect(accountMayChange("POST", "/api/canvas/room/other", "")).toBe(false);
    expect(accountMayChange("PATCH", "/api/canvases/private", "")).toBe(false);
    const { original, session } = start();
    expect(() => call(editor, { action: "start", canvas: original.id })).toThrow();
    expect(() => call({ kind: "guest" }, sync(session))).toThrow();
    expect(() => call(editor, sync(session))).toThrow();
  });

  it("exchanges an invitation once, binds access to one account and revokes it immediately", () => {
    const { session } = start();
    const token = invite(session);
    expect(() => call(other, sync(token))).toThrow();
    expect(() => join(token, { kind: "guest" })).toThrow();
    const member = join(token);
    expect(() => join(token)).toThrow();
    expect(() => call(other, sync(member))).toThrow();
    expect(() => call(owner, sync(member))).toThrow();
    expect(() => call(editor, { action: "invite", session: member, role: "editor" })).toThrow();
    expect(() => call(editor, { action: "close", session: member })).toThrow();
    const room = call(editor, sync(member)).room;
    expect(room.role).toBe("editor");
    const serialized = JSON.stringify(db().prepare("SELECT * FROM canvas_room_members").all());
    for (const secret of [member, session, token]) expect(serialized).not.toContain(secret);
    const grant = room.members.find(m => m.role === "editor")!;
    const another = start();
    expect(() => call(owner, { action: "revoke", session: another.session, member: grant.id })).toThrow();
    call(owner, { action: "revoke", session, member: grant.id });
    expect(() => call(editor, sync(member))).toThrow();
  });

  it("prevents viewer edits even from another locally authorized browser and stops all access on closure", () => {
    const { session, host } = start();
    const viewer = join(invite(session, "viewer"), owner);
    expect(call(owner, sync(viewer)).room.role).toBe("viewer");
    expect(() => call(owner, { action: "save", session: viewer, pages: host.room.board.pages, version: 1 })).toThrow();
    expect(() => call(owner, { action: "restore", session: viewer, restore: 1, version: 1 })).toThrow();
    expect(() => invite(viewer)).toThrow();
    const pending = invite(session);
    call(owner, { action: "close", session });
    expect(() => call(owner, sync(viewer))).toThrow();
    expect(() => join(pending)).toThrow();
  });

  it("refuses expired invitations, stale sessions and deleted sources", () => {
    const { session, original } = start();
    const token = invite(session);
    expect(() => call(editor, { action: "join", invitation: token, name: "Late" }, now + 30 * 60_000)).toThrow();
    expect(() => call(owner, sync(session), now + 24 * 60 * 60_000)).toThrow();
    deleteCanvas(original.id);
    expect(() => call(owner, sync(session))).toThrow();
  });

  it("reopens the existing room from its source and replaces the previous host grant", () => {
    const { session, original, host } = start();
    const member = join(invite(session));
    const resumed = call(owner, { action: "start", canvas: original.id });
    expect(resumed.room.board.id).toBe(host.room.board.id);
    expect(resumed.room.members.filter(m => m.role === "host")).toHaveLength(1);
    expect(() => call(owner, sync(session))).toThrow();
    expect(call(editor, sync(member)).room.role).toBe("editor");
    call(editor, { action: "leave", session: member });
    expect(() => call(editor, sync(member))).toThrow();
    expect(call(owner, sync(resumed.session!)).room.members).toHaveLength(1);
  });

  it("removes private references, output data, and library paths from the workflow copy", () => {
    const source = createCanvas({ graph: {
      nodes: [{ type: "image-input", id: "i", position: { x: 1, y: 2 }, data: { label: "File", url: "/api/files/secret.png", name: "personal.png", preview: "/api/files/secret.png", elementId: "hidden" } }], edges: [],
    } });
    const room = call(owner, { action: "start", canvas: source.id }).room;
    expect(room.board.pages[0].graph.nodes[0].data).toEqual({ label: "File" });
    expect(room.board.runs).toEqual({});
    expect(JSON.stringify(room)).not.toContain("/api/files/");
    expect(JSON.stringify(room)).not.toContain(source.id);
    expect(getCanvas(source.id)!.pages[0].graph.nodes[0].data.url).toContain("secret.png");
  });

  it("merges independent changes, rejects conflicting changes and restores as a new revision", () => {
    const { session, host, original } = start();
    const member = join(invite(session));
    const mine = structuredClone(host.room.board.pages);
    const theirs = structuredClone(host.room.board.pages);
    mine[0].graph.nodes[0].data.text = "Shared scene";
    theirs[0].graph.nodes[0].position.x = 270;
    const base = { action: "save", version: 1 };
    const first = call(owner, { ...base, session, pages: mine }).room;
    expect(first.version).toBe(2);
    const second = call(editor, { ...base, session: member, pages: theirs }).room;
    expect(second.version).toBe(3);
    expect(second.board.pages[0].graph.nodes[0]).toMatchObject({ position: { x: 270 }, data: { text: "Shared scene" } });
    expect(second.history).toBeUndefined();
    theirs[0].graph.nodes[0].data.text = "Different scene";
    expect(() => call(editor, { ...base, session: member, pages: theirs })).toThrow(/collaborator/);
    expect(() => call(owner, { action: "restore", session, version: 2, restore: 1 })).toThrow(/collaborator/);
    const reset = call(owner, { action: "restore", session, version: 3, restore: 1 }).room;
    expect(reset.version).toBe(4);
    expect(reset.board.pages).toEqual(host.room.board.pages);
    expect(reset.history?.map(h => h.version)).toEqual([3, 2, 1]);
    expect(getCanvas(original.id)!.pages).toEqual(original.pages);
  });

  it("never silently merges two new wires onto one single-file port", () => {
    const { host, session } = start();
    const member = join(invite(session));
    const pages = host.room.board.pages;
    const graph = pages[0].graph;
    graph.edges = graph.edges.filter(edge => edge.targetHandle !== "images");
    for (const id of ["photo1", "photo2"]) graph.nodes.push({ id, type: "image-input", data: {}, position: { x: 10, y: 10 } });
    const clean = call(owner, { action: "save", version: 1, session, pages }).room;
    const connected = (source: string) => {
      const copy = structuredClone(clean.board.pages);
      copy[0].graph.edges.push({ id: source + "-wire", source, target: "titles", sourceHandle: "out", targetHandle: "images" });
      return copy;
    };
    call(owner, { action: "save", version: 2, session, pages: connected("photo1") });
    expect(() => call(editor, { action: "save", version: 2, session: member, pages: connected("photo2") })).toThrow(/collaborator/);
    expect(call(owner, sync(session)).room.version).toBe(3);
  });
});
