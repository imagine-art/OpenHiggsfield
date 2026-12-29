export const types = ["image", "video", "audio", "text", "model3d"] as const;
export type ModelType = typeof types[number];
export const formats = ["HTTP", "JavaScript", "CLI"] as const;
export type Format = typeof formats[number];

export function modelPath(kind: ModelType, words: string) {
  const q = new URLSearchParams({ kind });
  if (words.trim()) q.set("q", words.trim());
  return "/api/models?" + q;
}

const quote = (s: string) => "'" + s.replaceAll("'", "'\\''") + "'";

export function example(kind: ModelType, words: string, format: Format) {
  const path = modelPath(kind, words);
  if (format === "JavaScript") return [
    "// Run from a page on this studio.",
    "const response = await fetch(" + JSON.stringify(path) + ")",
    "if (!response.ok) throw Error('Request failed')",
    "const { items } = await response.json()",
    "console.table(items.map(({ id, name, runs }) => ({ id, name, runs })))",
  ].join("\n");
  if (format === "CLI") return "node bin/fuobe.mjs models --kind " + kind +
    (words.trim() ? " --search=" + quote(words.trim()) : "") + " --json";
  return "GET " + path + " HTTP/1.1\nAccept: application/json";
}

export type Model = { id: string; name: string; runs: "real" | "demo" | "refused"; opIds: string[] };
function model(v: unknown): v is Model {
  if (!v || typeof v !== "object") return false;
  const item = v as Partial<Model>;
  return typeof item.id === "string" && typeof item.name === "string" &&
    ["real", "demo", "refused"].includes(item.runs ?? "") && Array.isArray(item.opIds) && item.opIds.every((op) => typeof op === "string");
}

export async function listModels(kind: ModelType, words: string, signal: AbortSignal) {
  const response = await fetch(modelPath(kind, words), { method: "GET", redirect: "error", cache: "no-store", signal });
  if (response.status === 403 || response.status === 401) throw Error("This studio limits catalog access. Ask its owner for access.");
  if (!response.ok) throw Error("The catalog did not answer. Wait a moment and try again.");
  const { items } = await response.json();
  if (!Array.isArray(items) || !items.every(model)) throw Error("The catalog returned an unexpected response.");
  return items as Model[];
}
