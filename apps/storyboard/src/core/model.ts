export const FRAMINGS = ["wide", "medium", "close-up", "insert"] as const;
export const MOVES = ["static", "push-in", "pull-out", "pan-left", "pan-right", "tilt-up", "tilt-down", "tracking", "orbit", "handheld"] as const;
export type Framing = (typeof FRAMINGS)[number];
export type Move = (typeof MOVES)[number];

export interface Character {
  id: string;
  name: string;
  description: string;
  wardrobe: string;
  imageId?: string;
}

export interface Shot {
  id: string;
  title: string;
  durationSec: number;
  framing: Framing;
  move: Move;
  /** How far the camera travels, 0.25 (subtle) to 2 (fast). */
  speed: number;
  action: string;
  characterIds: string[];
  /** Ids of blobs in the asset store. */
  imageId?: string;
  videoId?: string;
  /** Module-owned data, keyed by module id. */
  extras: Record<string, unknown>;
}

export interface Project {
  version: 1;
  title: string;
  /** Light, colour and mood shared by every shot. */
  look: string;
  characters: Character[];
  shots: Shot[];
  extras: Record<string, unknown>;
}

export const newId = (prefix: string) => `${prefix}_${crypto.randomUUID().slice(0, 12)}`;

export function newShot(patch: Partial<Shot> = {}): Shot {
  return { id: newId("shot"), title: "New shot", durationSec: 3, framing: "medium", move: "static", speed: 1, action: "", characterIds: [], extras: {}, ...patch };
}

export function sampleProject(): Project {
  const engineer: Character = { id: "char_engineer", name: "The engineer", description: "Field engineer in her thirties", wardrobe: "Orange field jacket" };
  const shot = (patch: Partial<Shot>) => newShot({ characterIds: [engineer.id], ...patch });
  return {
    version: 1,
    title: "The Signal",
    look: "Blue evening light on a black sand beach",
    characters: [engineer],
    shots: [
      shot({ title: "Wide", durationSec: 4, framing: "wide", move: "tracking", action: "She walks along the black sand toward the dish." }),
      shot({ title: "Close-up", durationSec: 3, framing: "close-up", move: "push-in", action: "She stops and looks up as the static breaks." }),
      shot({ title: "Insert", durationSec: 3, framing: "insert", move: "handheld", speed: 0.5, action: "The dial lights up. A voice says, \u201cTurn back.\u201d", characterIds: [] }),
    ],
    extras: {},
  };
}

const text = (value: unknown, fallback = "") => (typeof value === "string" ? value : fallback);
const record = (value: unknown): Record<string, unknown> => (value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {});
const list = (value: unknown) => (Array.isArray(value) ? value.map(record) : []);
const clamp = (value: unknown, low: number, high: number, fallback: number) =>
  typeof value === "number" && Number.isFinite(value) ? Math.min(high, Math.max(low, value)) : fallback;
const optional = (key: "imageId" | "videoId", value: unknown) => (typeof value === "string" ? { [key]: value } : {});

/** Turns stored or imported data into a safe Project. Throws if it is not a project at all. */
export function normalizeProject(input: unknown): Project {
  const raw = record(input);
  if (raw.version !== 1 || !Array.isArray(raw.shots)) throw new Error("Not an OpenHiggsfield project");
  return {
    version: 1,
    title: text(raw.title, "Untitled"),
    look: text(raw.look),
    characters: list(raw.characters).map((c) => ({
      id: text(c.id) || newId("char"),
      name: text(c.name),
      description: text(c.description),
      wardrobe: text(c.wardrobe),
      ...optional("imageId", c.imageId),
    })),
    shots: list(raw.shots).map((s) => ({
      id: text(s.id) || newId("shot"),
      title: text(s.title, "Shot"),
      durationSec: clamp(s.durationSec, 1, 60, 3),
      framing: FRAMINGS.includes(s.framing as Framing) ? (s.framing as Framing) : "medium",
      move: MOVES.includes(s.move as Move) ? (s.move as Move) : "static",
      speed: clamp(s.speed, 0.25, 2, 1),
      action: text(s.action),
      characterIds: Array.isArray(s.characterIds) ? s.characterIds.filter((id) => typeof id === "string") : [],
      ...optional("imageId", s.imageId),
      ...optional("videoId", s.videoId),
      extras: record(s.extras),
    })),
    extras: record(raw.extras),
  };
}
