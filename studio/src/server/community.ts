import "server-only";
import { nanoid } from "nanoid";
import { z } from "zod";
import { communityType, GENRES, type CommunityFeed, type Project } from "@/lib/community";
import type { RequestViewer } from "./auth";
import { assetAccount, fileHeld } from "./account-library";
import { db } from "./db";
import { storedFileResponse } from "./file-response";
import { storedStat } from "./file-store";
import { NOT_TRASHED } from "./share-access";
import { getAsset } from "./storage";

const id = z.string().regex(/^[a-zA-Z0-9_-]{16}$/);
const fields = {
  assetId: z.string().min(1).max(64),
  title: z.string().trim().min(1).max(80),
  creator: z.string().trim().min(1).max(40).regex(/^[\p{L}\p{M}\p{N} ._’'&-]+$/u),
  description: z.string().trim().max(500),
  genre: z.enum(GENRES),
  rights: z.literal(true),
  audience: z.literal("studio-members"),
};
// View-only submissions may not contain a prompt, even an empty one.
const post = z.discriminatedUnion("permission", [
  z.strictObject({ ...fields, permission: z.literal("view") }),
  z.strictObject({ ...fields, permission: z.literal("prompt"), prompt: z.string().trim().min(1).max(600) }),
]);

const ready = new WeakSet<ReturnType<typeof db>>();
function store() {
  const conn = db();
  if (!ready.has(conn)) {
    conn.exec(`CREATE TABLE IF NOT EXISTS community_projects (
      id TEXT PRIMARY KEY, asset TEXT NOT NULL UNIQUE REFERENCES assets(id) ON DELETE CASCADE,
      bytes INTEGER NOT NULL, modified REAL NOT NULL, title TEXT NOT NULL, creator TEXT NOT NULL,
      description TEXT NOT NULL, genre TEXT NOT NULL, prompt TEXT, createdAt INTEGER NOT NULL
    )`);
    ready.add(conn);
  }
  return conn;
}

interface Row extends Pick<Project, "id" | "title" | "creator" | "genre" | "description" | "createdAt"> {
  asset: string;
  prompt: string | null;
  bytes: number;
  modified: number;
}

// Never derive listings from private share tokens or folders. Check the exact file on every read.
function eligible(assetId: string, row?: Row) {
  const asset = getAsset(assetId);
  if (!asset || asset.source === "derived" || !communityType(asset.contentType)) return null;
  if (assetAccount(assetId) !== null || fileHeld(asset.relPath)) return null;
  if (asset.generationId || asset.source === "generation") {
    if (!asset.generationId || !db().prepare(`SELECT 1 FROM generations g WHERE g.id=? AND g.status='succeeded' AND ${NOT_TRASHED} AND json_extract(g.request_json,'$.account') IS NULL`).get(asset.generationId)) return null;
  }
  const stat = storedStat(asset.relPath);
  if (!stat || !stat.size || stat.size !== asset.size || (row && (row.modified !== stat.mtimeMs || row.bytes !== stat.size))) return null;
  return { asset, stat };
}

const headers = {
  "Cache-Control": "private, no-store",
  "Referrer-Policy": "no-referrer",
  "X-Robots-Tag": "noindex, nofollow, noarchive",
  "Cross-Origin-Resource-Policy": "same-origin",
};
const clean = { headers, clean: true };
const error = (message: string, status: number) => Response.json({ error: message }, { status, headers });
const denied = () => error("Only the studio owner can change the gallery.", 403);
const absent = () => error("This piece is unavailable. Choose another project.", 404);

export function communityFeed(viewer: RequestViewer) {
  if (viewer.kind === "guest") return absent();
  const feed: CommunityFeed = { projects: [] };
  const rows = store().prepare("SELECT * FROM community_projects ORDER BY createdAt DESC, id").all() as Row[];
  for (const row of rows) {
    const { id, creator, title, description, genre, createdAt, prompt } = row;
    const file = eligible(row.asset, row);
    if (file) {
      feed.projects.push({
        id, creator, title, description, genre, createdAt,
        kind: file.asset.kind === "video" ? "video" : "image",
        ...(prompt ? { permission: "prompt", prompt } : { permission: "view" }),
      });
    } else if (viewer.kind === "owner") {
      (feed.unavailable ??= []).push({ id, title });
    }
  }
  return Response.json(feed, { headers });
}

export async function addProject(viewer: RequestViewer, body: unknown) {
  if (viewer.kind !== "owner") return denied();
  const parsed = post.safeParse(body);
  if (!parsed.success) return error("Check the title, creator, audience and rights. Add a prompt only if you allow remixing.", 400);
  const data = parsed.data;
  const file = eligible(data.assetId);
  if (!file) return error("Choose an available image or clip from your own library.", 400);
  const check = await storedFileResponse(new Request("http://localhost/", { method: "HEAD" }), file.asset.relPath, clean);
  await check.body?.cancel();
  if (!check.ok) return error("The file could not be prepared for sharing. Choose another file.", 400);
  const row: Row = {
    id: nanoid(16), asset: file.asset.id, bytes: file.stat.size, modified: file.stat.mtimeMs,
    title: data.title, creator: data.creator, description: data.description, genre: data.genre,
    prompt: data.permission === "prompt" ? data.prompt : null, createdAt: Date.now(),
  };
  if (!eligible(row.asset, row)) return absent();
  const result = store().prepare(`INSERT INTO community_projects (id, asset, bytes, modified, title, creator, description, genre, prompt, createdAt)
    VALUES (@id, @asset, @bytes, @modified, @title, @creator, @description, @genre, @prompt, @createdAt)
    ON CONFLICT(asset) DO NOTHING`).run(row);
  if (!result.changes) return error("This file is already shared. Remove the old listing first.", 409);
  return Response.json({ id: row.id }, { status: 201, headers });
}

export function removeProject(viewer: RequestViewer, body: unknown) {
  if (viewer.kind !== "owner") return denied();
  const parsed = z.strictObject({ id }).safeParse(body);
  if (!parsed.success || !store().prepare("DELETE FROM community_projects WHERE id = ?").run(parsed.data.id).changes) return absent();
  return Response.json({ removed: true }, { headers });
}

export async function communityMedia(viewer: RequestViewer, request: Request, key: string) {
  if (viewer.kind === "guest" || !id.safeParse(key).success) return absent();
  const row = store().prepare("SELECT * FROM community_projects WHERE id = ?").get(key) as Row | undefined;
  if (!row) return absent();
  const file = eligible(row.asset, row);
  if (!file) return absent();
  const response = await storedFileResponse(request, file.asset.relPath, clean);
  // Preparing a remote stream can yield. A withdrawal during that time must still win.
  if (!store().prepare("SELECT 1 FROM community_projects WHERE id = ?").get(key) || !eligible(row.asset, row)) {
    await response.body?.cancel();
    return absent();
  }
  return response;
}
