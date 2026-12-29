// A project file holds the project and every image and video it refers to.
import { getAsset, putAsset } from "../../core/assets.ts";
import { newId, normalizeProject, type Project } from "../../core/model.ts";

interface StoredAsset {
  type: string;
  data: string;
}

/** Visits every string in a JSON value and returns the value with `change` applied. */
function mapStrings(value: unknown, change: (text: string) => string): unknown {
  if (typeof value === "string") return change(value);
  if (Array.isArray(value)) return value.map((v) => mapStrings(v, change));
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, mapStrings(v, change)]));
  return value;
}

export function assetIds(project: Project): string[] {
  const ids = new Set<string>();
  mapStrings(project, (text) => {
    if (/^asset_[\w-]+$/.test(text)) ids.add(text);
    return text;
  });
  return [...ids];
}

async function toBase64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}

export async function exportBundle(project: Project): Promise<{ file: Blob; missing: number }> {
  const parts: string[] = [];
  let missing = 0;
  for (const id of assetIds(project)) {
    const blob = await getAsset(id);
    if (!blob) missing++;
    else parts.push(`${JSON.stringify(id)}:${JSON.stringify({ type: blob.type, data: await toBase64(blob) })}`);
  }
  // Built from pieces so that large videos are not copied into one giant string.
  const head = `{"format":"openhiggsfield","project":${JSON.stringify(project)},"assets":{`;
  return { file: new Blob([head, ...parts.flatMap((p, i) => (i ? [",", p] : [p])), "}}"], { type: "application/json" }), missing };
}

/** Reads a project file and stores its media under new ids, so it cannot overwrite what is already here. */
export async function importBundle(json: string): Promise<Project> {
  let file: { format?: unknown; project?: unknown; assets?: Record<string, StoredAsset> };
  try {
    file = JSON.parse(json);
  } catch {
    throw new Error("That file is not a project file");
  }
  if (file?.format !== "openhiggsfield") throw new Error("That file is not a project file");
  const project = normalizeProject(file.project);
  const renamed = new Map<string, string>();
  const blobs: [string, Blob][] = [];
  for (const id of assetIds(project)) {
    const asset = file.assets?.[id];
    if (!asset) continue;
    if (!/^(image\/(png|jpeg|webp)|video\/(mp4|webm|quicktime))(;|$)/.test(asset.type)) throw new Error(`Unsupported media type in file: ${asset.type}`);
    const next = newId("asset");
    renamed.set(id, next);
    blobs.push([next, new Blob([Uint8Array.from(atob(asset.data), (c) => c.charCodeAt(0))], { type: asset.type })]);
  }
  for (const [id, blob] of blobs) await putAsset(blob, id);
  return normalizeProject(mapStrings(project, (text) => renamed.get(text) ?? text));
}
