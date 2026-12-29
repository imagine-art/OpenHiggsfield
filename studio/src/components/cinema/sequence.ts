import { nanoid } from "nanoid";
import { z } from "zod";
import { addClip, newEdit } from "@/components/editor/edit";
import { rigError, type DirectorSettings } from "@/lib/catalog/cinema";
import { findMentions, type StudioElement } from "@/lib/catalog/elements";
import type { Engine } from "@/lib/catalog/types";
import { storedPath } from "@/lib/share";
import type { CinemaDraft } from "./draft";

const text = z.string();
const file = text.max(320).refine((url) => storedPath(url) !== null && !/[?#]/.test(url));
const visual = z.enum(["image", "video"]);
const format = z.object({ image: text, video: text });
const preset = z.object({ kind: z.literal("preset"), slug: text });
const director = z.object({
  genre: text.nullish(), era: text.nullish(), tempo: text.nullish(), camera: text.nullish(),
  lens: text.nullish(), focal: text.nullish(), aperture: text.nullish(), paletteLock: z.boolean().optional(),
  palette: z.union([preset, z.object({ kind: z.literal("custom"), name: text, hex: z.array(text) })]).nullish(),
  lighting: z.union([preset, z.object({
    kind: z.literal("custom"),
    lights: z.array(z.object({ direction: text, color: text, brightness: z.number(), diffuse: z.number() })),
  })]).nullish(),
  emotions: z.record(text, z.object({ family: text, step: z.number() })).optional(),
});
const draft = z.object({
  mode: visual, imageTool: z.enum(["still", "grid"]), prompt: text, moves: z.array(text),
  exact: z.object({ degrees: z.number(), direction: z.enum(["cw", "ccw"]), tilt: z.number(), pulse: z.number() }).nullish(),
  refs: z.array(z.object({
    id: text, ref: file, preview: file, kind: z.enum(["image", "video", "audio"]),
    name: text.optional(), duration: z.number().optional(),
  })),
  models: z.record(text, text), duration: z.number().positive(), resolution: format, aspect: format,
  batch: z.number().int().positive(), audio: z.boolean(),
  multiShot: z.object({
    mode: z.enum(["off", "auto", "manual"]),
    shots: z.array(z.object({ prompt: text, duration: z.number() })),
  }),
  grid: z.object({ size: z.enum(["2x2", "3x3", "4x4"]), type: z.enum(["freeform", "zooms", "shots", "next_shots", "prev_shots"]) }),
  action: z.enum(["generate", "extend-forward", "extend-backward", "edit"]),
  source: z.object({
    generationId: text, url: file, kind: visual, label: text, modelId: text.optional(), prompt: text.optional(),
    seconds: z.number().optional(), resolution: text.optional(), aspectRatio: text.optional(),
  }).nullable(),
});
const media = z.object({ url: file, kind: visual, label: text, generationId: text.optional() });
const shot = z.object({
  id: text, draft, settings: director, engine: z.enum(["cloud", "open"]),
  links: z.array(z.object({ id: text, handle: text, kind: text, references: z.array(file) })),
  takes: z.array(media), selected: file.nullable(),
}).refine((s) => s.takes.length ? s.takes.some((t) => t.url === s.selected) : s.selected === null);
const scene = z.array(shot).max(500);
export type Shot = z.infer<typeof shot>;
export type SceneTake = z.infer<typeof media>;
export const sequenceKey = (project: string, folder: string | null) =>
  "fuobe.cinema.sequence.v1." + JSON.stringify([project, folder]);

/** Snapshots have no blob previews, identity secrets or model requests. Parsing clones nested state. */
export function saveShot(d: CinemaDraft, settings: DirectorSettings, engine: Engine, elements: StudioElement[], previous?: Shot): Shot {
  if (d.refs.some((r) => !r.ref || r.uploading)) throw Error("Wait for the references to finish uploading.");
  if (!d.prompt.trim() && !d.refs.length && !d.source && !d.multiShot.shots.some((s) => s.prompt.trim()))
    throw Error("Describe the shot or add a reference first.");
  if (settings.lighting?.kind === "custom") {
    const problem = rigError(settings.lighting.lights);
    if (problem) throw Error(problem);
  }
  const words = [d.prompt, ...d.multiShot.shots.map((s) => s.prompt)].join("\n");
  const links = findMentions(words, elements).filter((el) => el.kind !== "voice");
  const parsed = shot.safeParse({
    id: previous?.id ?? nanoid(), engine, settings, links,
    draft: { ...d, refs: d.refs.map((r) => ({ ...r, preview: r.ref })) },
    takes: previous?.takes ?? [], selected: previous?.selected ?? null,
  });
  if (!parsed.success) throw Error("A setting or file could not be saved. Recheck the shot and use references from your Library.");
  return parsed.data;
}

export function changedLink(s: Shot, elements: StudioElement[]) {
  return s.links.find((l) => {
    const live = elements.find((e) => e.id === l.id);
    return !live || live.handle !== l.handle || live.kind !== l.kind || JSON.stringify(live.references) !== JSON.stringify(l.references);
  });
}

export function selectTake(s: Shot, take: SceneTake): Shot {
  const t = media.safeParse(take);
  if (!t.success) throw Error("Pick a saved picture or video from your Library.");
  const takes = s.takes.some((x) => x.url === t.data.url) ? s.takes : [...s.takes, t.data];
  return { ...s, takes, selected: t.data.url };
}

export function detachTake(s: Shot): Shot {
  const takes = s.takes.filter((t) => t.url !== s.selected);
  return { ...s, takes, selected: takes.at(-1)?.url ?? null };
}

export function moveShot(shots: Shot[], index: number, by: 1 | -1) {
  const next = [...shots];
  if (next[index] && next[index + by]) next.splice(index + by, 0, ...next.splice(index, 1));
  return next;
}

export function readSequence(storage: Storage, key: string) {
  const raw = storage.getItem(key);
  const shots = raw === null ? [] : scene.parse(JSON.parse(raw));
  return { raw, shots };
}

export function writeSequence(storage: Storage, key: string, before: string | null, shots: Shot[]) {
  if (shots.length > 500) throw Error("Start a new scene for more than 500 shots.");
  if (storage.getItem(key) !== before) throw Error("This scene changed in another tab. Reopen the shot list to see the latest version.");
  const raw = JSON.stringify(scene.parse(shots));
  try {
    storage.setItem(key, raw);
  } catch {
    throw Error("Your browser could not save this change. Make space or allow site storage, then try again.");
  }
  return { shots, raw };
}

export const chosenTake = (s: Shot) => s.takes.find((t) => t.url === s.selected);

export async function sceneEdit(name: string, shots: Shot[], videoSeconds: (url: string) => Promise<number>) {
  if (!shots.length) throw Error("Add a shot first.");
  let edit = newEdit(name.slice(0, 200));
  const first = shots[0].draft;
  const aspect = first.aspect[first.mode];
  if (["16:9", "9:16", "4:5", "1:1", "21:9"].includes(aspect)) edit.aspect = aspect;
  for (const [i, s] of shots.entries()) {
    const take = chosenTake(s);
    if (!take) throw Error(`Choose a take for shot ${i + 1}.`);
    const length = take.kind === "image" ? s.draft.duration : await videoSeconds(take.url);
    if (!Number.isFinite(length) || length <= 0) throw Error(`Shot ${i + 1} could not be read. Choose a different take.`);
    edit = addClip(edit, {
      assetId: take.url, kind: take.kind, full: length, length,
      name: `${i + 1} · ${s.draft.prompt.trim() || take.label}`.slice(0, 512),
    });
  }
  return edit;
}
