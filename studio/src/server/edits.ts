import "server-only";
import { nanoid } from "nanoid";
import { z } from "zod";
import type { Edit, EditCard, SavedEdit } from "@/components/editor/edit";
import { storedPath } from "@/lib/share";
import { fileAccount } from "./account-library";
import { ACCOUNT_PROJECT_LIMITS, projectSavesLimited } from "./account-projects";
import { requestViewer } from "./auth";
import { db } from "./db";
import { storedStat } from "./file-store";
import { readJsonWithin } from "./link-v1";
import { getAsset } from "./storage";

const id = z.string().min(1).max(64);
const seconds = z.number().nonnegative().max(86400);
const duration = seconds.positive();
const text = z.object({ id, start: seconds, length: duration, text: z.string().max(10000) });
const clip = z.object({
  id,
  assetId: z.string().max(320).refine((url) => storedPath(url) !== null && !/[?#]/.test(url)),
  name: z.string().max(512),
  start: seconds,
  length: duration,
  from: seconds,
  full: duration,
  volume: z.number().min(0).max(1),
});
const transition = z.object({
  to: id,
  kind: z.enum(["fade", "black", "left", "right", "up", "down", "slide", "push", "zoom", "blur"]),
  length: duration,
});
const documentSchema = z.object({
  name: z.string().max(200),
  aspect: z.enum(["16:9", "9:16", "1:1", "4:5", "21:9"]),
  clips: z.array(clip.extend({ kind: z.enum(["video", "image"]), transition: transition.optional() })).max(500),
  sounds: z.array(clip.extend({ kind: z.literal("audio") })).max(500),
  titles: z.array(text).max(500),
  captions: z.array(text).max(5000).optional(),
  captionStyle: z.enum(["box", "outline", "yellow"]).optional(),
});
const revision = z.number().int().positive();
const schemas = {
  create: z.union([z.object({ doc: documentSchema }), z.object({ duplicate: id })]),
  update: z.union([
    z.object({ revision, doc: documentSchema }),
    z.object({ revision, name: z.string().trim().min(1).max(80) }),
    z.object({ revision, restore: z.literal(true) }),
  ]),
  delete: z.object({ revision }),
};

type Owner = string | null;
const columns = "id, name, revision, updated_at AS updatedAt, cover_url AS cover, cover_kind AS kind";
const error = (status: number, error: string) => Response.json({ error }, { status });
export const missingEdit = () => error(404, "This edit is no longer here.");

export function editOwner(request: Request): Owner | Response {
  const viewer = requestViewer(request);
  if (viewer.kind === "guest") return error(401, "Sign in to save edits.");
  return viewer.kind === "account" ? viewer.account.id : null;
}

export function listEdits(owner: Owner) {
  return db().prepare(`SELECT ${columns} FROM editor_projects WHERE account_id IS ? AND undo_until IS NULL ORDER BY updated_at DESC, id DESC LIMIT ?`)
    .all(owner, ACCOUNT_PROJECT_LIMITS.projects) as EditCard[];
}

export function deletedEdit(owner: Owner) {
  return db().prepare(`SELECT ${columns} FROM editor_projects WHERE account_id IS ? AND undo_until > ?`).get(owner, Date.now()) as EditCard | undefined;
}

function getEdit(owner: Owner, id: string): SavedEdit | null {
  const row = db().prepare(`SELECT ${columns}, doc_json FROM editor_projects WHERE account_id IS ? AND id = ? AND undo_until IS NULL`)
    .get(owner, id) as (EditCard & { doc_json: string }) | undefined;
  if (!row) return null;
  const { doc_json, ...card } = row;
  return { ...card, doc: JSON.parse(doc_json) };
}

// A cached preview can outlive its Library file. Check on open even if the browser has a copy.
export function openEdit(owner: Owner, id: string): SavedEdit | null {
  const project = getEdit(owner, id);
  if (!project) return null;
  const urls = new Set([...project.doc.clips, ...project.doc.sounds].map((clip) => clip.assetId));
  const missing = [...urls].filter((url) => {
    const path = storedPath(url);
    return !path || fileAccount(path) !== owner || !storedStat(path);
  });
  return missing.length ? { ...project, missing } : project;
}

// Keep missing clips editable after Library expiry. Only a previously checked reference may be missing.
function validFiles(owner: Owner, doc: Edit, before?: Edit) {
  const known = new Set(before && [...before.clips, ...before.sounds].map((c) => c.kind + c.assetId));
  for (const { assetId, kind } of [...doc.clips, ...doc.sounds]) {
    const key = kind + assetId;
    if (known.has(key)) continue;
    const asset = getAsset(assetId.split("/").pop()!.split(".")[0]);
    if (asset?.url !== assetId || asset.kind !== kind || fileAccount(asset.relPath) !== owner) return false;
    known.add(key);
  }
  return true;
}

export async function writeEdit(request: Request, action: keyof typeof schemas, projectId?: string) {
  const owner = editOwner(request);
  if (owner instanceof Response) return owner;
  const limited = projectSavesLimited(owner ?? "owner");
  if (limited) return limited;
  const body = await readJsonWithin(request, ACCOUNT_PROJECT_LIMITS.bytes);
  if (body === "too-big") return error(413, "This edit is too large to save.");
  const parsed = schemas[action].safeParse(body?.value);
  if (!parsed.success) return error(400, "Check the edit and its version.");
  const input = parsed.data;

  // Take the write lock before checking the revision, including for renames and deletes.
  return db().transaction(() => {
    const now = Date.now();
    const full = () => listEdits(owner).length >= ACCOUNT_PROJECT_LIMITS.projects;
    const limit = () => error(409, `You can keep ${ACCOUNT_PROJECT_LIMITS.projects} edits. Delete one to make room.`);
    const stale = () => error(409, "This edit changed in another tab.");
    if ("revision" in input && "restore" in input) {
      const deleted = deletedEdit(owner);
      if (!deleted || deleted.id !== projectId) return missingEdit();
      if (input.revision !== deleted.revision) return stale();
      if (full()) return limit();
      db().prepare("UPDATE editor_projects SET undo_until = NULL, revision = revision + 1, updated_at = ? WHERE id = ? AND account_id IS ?")
        .run(now, projectId, owner);
      return Response.json({ ...deleted, updatedAt: now, revision: deleted.revision + 1 });
    }
    const current = projectId ? getEdit(owner, projectId) : null;
    if ("revision" in input) {
      if (!current) return missingEdit();
      if (input.revision !== current.revision) return stale();
      if (action === "delete") {
        // Keep just the last deletion for ten minutes. Undo preserves the id and missing clips.
        db().prepare("DELETE FROM editor_projects WHERE account_id IS ? AND undo_until IS NOT NULL").run(owner);
        db().prepare("UPDATE editor_projects SET undo_until = ?, revision = revision + 1 WHERE id = ? AND account_id IS ?")
          .run(now + 600000, projectId, owner);
        return Response.json(deletedEdit(owner));
      }
    } else if (full()) return limit();

    let doc: Edit;
    if ("doc" in input) {
      doc = input.doc;
      if (!validFiles(owner, doc, current?.doc)) return error(422, "A file is missing from your Library.");
    } else if ("duplicate" in input) {
      const source = getEdit(owner, input.duplicate);
      if (!source) return missingEdit();
      doc = { ...source.doc, name: source.name.slice(0, 73) + " (copy)" };
    } else if ("name" in input && typeof input.name === "string" && current) {
      doc = { ...current.doc, name: input.name };
    } else return error(400, "Check the edit and its version.");
    doc.name = doc.name.trim().slice(0, 80) || "Untitled edit";
    const first = doc.clips[0];
    const card: EditCard = {
      id: current?.id ?? nanoid(12),
      name: doc.name,
      revision: (current?.revision ?? 0) + 1,
      updatedAt: now,
      cover: first?.assetId ?? null,
      kind: first?.kind ?? doc.sounds[0]?.kind ?? null,
    };
    const values = { ...card, owner, json: JSON.stringify(doc) };
    if (current) {
      db().prepare(`UPDATE editor_projects SET name = @name, doc_json = @json, cover_url = @cover, cover_kind = @kind,
        revision = @revision, updated_at = @updatedAt WHERE id = @id AND account_id IS @owner`).run(values);
    } else {
      db().prepare(`INSERT INTO editor_projects (id, account_id, name, doc_json, cover_url, cover_kind, revision, created_at, updated_at)
        VALUES (@id, @owner, @name, @json, @cover, @kind, @revision, @updatedAt, @updatedAt)`).run(values);
    }
    return Response.json(card, { status: current ? 200 : 201 });
  }).immediate();
}
