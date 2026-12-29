import "server-only";
import { nanoid } from "nanoid";
import { handleFor, MAX_ELEMENT_PHOTOS, type ElementKind, type ElementLora, type ElementVoice, type StudioElement } from "@/lib/catalog/elements";
import { nextHistory, type ElementHistory } from "@/lib/element-history";
import { db } from "./db";

interface Row {
  id: string;
  name: string;
  handle: string | null;
  kind: ElementKind;
  description: string | null;
  reference_asset_ids_json: string;
  reference_history_json?: string | null;
  loras_json: string | null;
  voice_json?: string | null;
  status: StudioElement["status"];
  created_at: number;
}

function readHistory(r: Pick<Row, "reference_history_json">): ElementHistory {
  return r.reference_history_json ? JSON.parse(r.reference_history_json) : { version: 1, aliases: [], previous: [] };
}

const toElement = (r: Row): StudioElement => ({
  id: r.id,
  name: r.name,
  ...(r.kind === "character" && { history: readHistory(r) }),
  handle: r.handle ?? handleFor(r.name),
  kind: r.kind,
  description: r.description,
  references: JSON.parse(r.reference_asset_ids_json) as string[],
  loras: r.loras_json ? (JSON.parse(r.loras_json) as ElementLora[]) : [],
  ...(r.voice_json && { voice: JSON.parse(r.voice_json) as ElementVoice }),
  status: r.status,
  createdAt: r.created_at,
});

export function listElements(kind?: ElementKind): StudioElement[] {
  const rows = kind
    ? db().prepare("SELECT * FROM characters WHERE kind = ? ORDER BY created_at DESC").all(kind)
    : db().prepare("SELECT * FROM characters ORDER BY created_at DESC").all();
  // Keep the full reference archive on the detail endpoint only.
  return (rows as Row[]).map(row => {
    const el = toElement(row);
    if (el.history) el.history.previous = [];
    return el;
  });
}

export function getElement(id: string): StudioElement | null {
  const r = db().prepare("SELECT * FROM characters WHERE id = ?").get(id) as Row | undefined;
  return r ? toElement(r) : null;
}

/** A handle nobody else uses: Maya, Maya_2, Maya_3… */
function uniqueHandle(name: string, exceptId?: string): string {
  const base = handleFor(name);
  const taken = new Set(
    (db().prepare("SELECT id, name, handle, reference_history_json FROM characters").all() as Row[])
      .filter((r) => r.id !== exceptId)
      .flatMap((r) => [r.handle ?? handleFor(r.name), ...readHistory(r).aliases].map(h => h.toLowerCase())),
  );
  if (!taken.has(base.toLowerCase())) return base;
  for (let i = 2; ; i++) if (!taken.has(`${base}_${i}`.toLowerCase())) return `${base}_${i}`;
}

type NewElement = { name: string; kind: ElementKind; description?: string | null; references: string[]; voice?: ElementVoice; permission?: boolean };

export function createElement(input: NewElement): StudioElement {
  return db().transaction(insertElement).immediate(input);
}

function insertElement(input: NewElement): StudioElement {
  const now = Date.now();
  const name = input.name.trim().slice(0, 60);
  const row = {
    id: nanoid(10),
    name,
    handle: uniqueHandle(name),
    kind: input.kind,
    description: input.description?.trim() || null,
    reference_asset_ids_json: JSON.stringify(input.references.slice(0, MAX_ELEMENT_PHOTOS)),
    reference_history_json: input.kind === "character" && input.references.length && input.permission
      ? JSON.stringify({ version: 1, aliases: [], previous: [], permissionAt: now }) : null,
    loras_json: null,
    // A designed voice (Design a voice) keeps its model and words; only a voice element has one.
    voice_json: input.kind === "voice" && input.voice ? JSON.stringify(input.voice) : null,
    status: "ready" as const,
    created_at: now,
  };
  db()
    .prepare(
      `INSERT INTO characters (id, name, handle, kind, description, reference_asset_ids_json, reference_history_json, loras_json, voice_json, status, created_at, updated_at)
       VALUES (@id, @name, @handle, @kind, @description, @reference_asset_ids_json, @reference_history_json, @loras_json, @voice_json, @status, @created_at, @created_at)`,
    )
    .run(row);
  return toElement(row);
}

interface ElementPatch {
  name?: string;
  description?: string | null;
  references?: string[];
  loras?: ElementLora[];
  voice?: ElementVoice | null;
  status?: StudioElement["status"];
  permission?: boolean;
  baseVersion?: number;
}

export class StaleElement extends Error {}

export function updateElement(id: string, patch: ElementPatch): StudioElement | null {
  return db().transaction(changeElement).immediate(id, patch);
}

function changeElement(id: string, patch: ElementPatch): StudioElement | null {
  const cur = getElement(id);
  if (!cur) return null;
  const name = patch.name?.trim().slice(0, 60) || cur.name;
  if (patch.baseVersion !== undefined && patch.baseVersion !== cur.history?.version) {
    throw new StaleElement("Another tab saved this character. Reopen it to review the latest changes.");
  }
  const handle = name === cur.name ? cur.handle : uniqueHandle(name, id);
  const references = (patch.references ?? cur.references).slice(0, MAX_ELEMENT_PHOTOS);
  const description = patch.description === undefined ? cur.description : patch.description?.trim() || null;
  const now = Date.now();
  const history = cur.kind === "character"
    ? nextHistory(cur, { name, description, handle, references, permission: patch.permission }, now) : null;
  db()
    .prepare(
      `UPDATE characters SET name = @name, handle = @handle, description = @description, reference_asset_ids_json = @refs,
       reference_history_json = @history, loras_json = @loras, voice_json = @voice, status = @status, updated_at = @now WHERE id = @id`,
    )
    .run({
      id,
      name,
      handle,
      description,
      history: history && JSON.stringify(history),
      refs: JSON.stringify(references),
      loras: JSON.stringify(patch.loras ?? cur.loras),
      // A new recording replaces a designed voice's clip: its embedding (of the old clip) goes unless the patch keeps one.
      voice: voiceAfter(cur, patch),
      status: patch.status ?? cur.status,
      now,
    });
  return getElement(id);
}

/** A voice element's voice after a patch: the patch's, or the old one without an embedding of a clip it no longer has. */
function voiceAfter(cur: StudioElement, patch: { references?: string[]; voice?: ElementVoice | null }): string | null {
  if (cur.kind !== "voice") return null;
  if (patch.voice !== undefined) return patch.voice ? JSON.stringify(patch.voice) : null;
  if (!cur.voice) return null;
  const sameClip = !patch.references || patch.references[0] === cur.references[0];
  if (sameClip) return JSON.stringify(cur.voice);
  const rest = { ...cur.voice };
  delete rest.embedding;
  delete rest.transcript;
  return JSON.stringify(rest);
}

export function deleteElement(id: string): void {
  db().prepare("DELETE FROM characters WHERE id = ?").run(id);
}
