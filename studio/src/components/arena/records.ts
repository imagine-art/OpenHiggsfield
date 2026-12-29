import { z } from "zod";

export type ArenaKind = "image" | "video";
export type Track = "image" | "video" | "motion";
export const leaderboardKey = "fuobe:kept:arena:v1";
export const contestKey = "fuobe:kept:challenge:v1";
export const methods = ["Text", "Reference"] as const;
export const categories = ["video", "motion", "image"] as const;
const image = /^\/api\/files\/(?:outputs|uploads)\/(?:[\w-]+\/)*[\w-]+(?:\.[\w-]+)*\.(?:avif|png|jpe?g|webp)$/i;
const video = /^\/api\/files\/(?:outputs|uploads)\/(?:[\w-]+\/)*[\w-]+(?:\.[\w-]+)*\.(?:mp4|m4v|webm|mov)$/i;
export function playable(ref: unknown, kind: ArenaKind): ref is string {
  return typeof ref === "string" && ref.length <= 600 && (kind === "image" ? image : video).test(ref);
}
const alias = z.string().trim().min(1).max(48);
const match = z.object({
  first: alias, second: alias, winner: z.enum(["first", "second", "tie"]),
  type: z.enum(categories), method: z.enum(methods), note: z.string().max(200),
}).refine(row => key(row.first) !== key(row.second));
export type Match = z.infer<typeof match>;
export const roundLimit = 250;
const matches = z.array(match).max(roundLimit);
export function readMatches(v: unknown) {
  return matches.safeParse(v).data ?? null;
}

function key(text: string) {
  return text.normalize("NFC").trim().toLowerCase();
}

export function pairError(a: string, b: string, one: string, two: string, kind: ArenaKind) {
  if (!playable(one, kind) || !playable(two, kind)) return "Pick two files from this studio.";
  if (one === two) return "Pick two different files.";
  if (!alias.safeParse(a).success || !alias.safeParse(b).success) return "Name both sources in 1–48 characters.";
  if (key(a) === key(b)) return "Use different source names so the results stay separate.";
  return "";
}

type Ranking = { name: string; score: number; rounds: number; wins: number; ties: number };
// Replaying the session makes undo and filters deterministic. Starting at 1000,
// an equally rated opponent changes the score by 16 points after a decisive round.
export function rankings(rows: readonly Match[], type: Track, method: "All" | Match["method"] = "All") {
  const table = new Map<string, Ranking>();
  function rank(name: string) {
    const id = key(name);
    const row = table.get(id) ?? { name: name.trim(), score: 1000, wins: 0, ties: 0, rounds: 0 };
    table.set(id, row);
    return row;
  }
  for (const row of rows) {
    if (row.type !== type || (method !== "All" && row.method !== method)) continue;
    const a = rank(row.first), b = rank(row.second);
    const points = row.winner === "tie" ? .5 : row.winner === "first" ? 1 : 0;
    const change = 32 * (points - 1 / (1 + Math.pow(10, (b.score - a.score) / 400)));
    a.score += change;
    b.score -= change;
    a.rounds++;
    b.rounds++;
    if (points === 1) a.wins++;
    else if (points === 0) b.wins++;
    else { a.ties++; b.ties++; }
  }
  return [...table.values()].sort((a, b) => b.score - a.score || a.name.localeCompare(b.name))
    .map(row => ({ ...row, score: Math.round(row.score), winRate: Math.round(row.wins * 100 / row.rounds) }));
}

export const entryLimit = 24;
const entry = z.object({
  title: z.string().trim().min(1).max(80), story: z.string().trim().min(1).max(140),
  source: z.string().refine(url => playable(url, "video")),
  seconds: z.number().min(1).max(180),
  status: z.enum(["Unseen", "Shortlist", "Pass", "Winner"]),
  review: z.string().max(320),
});
export type Entry = z.infer<typeof entry>;
const entries = z.array(entry).max(entryLimit)
  .refine(rows => new Set(rows.map(row => row.source)).size === rows.length)
  .refine(rows => rows.filter(row => row.status === "Winner").length <= 1);
export function readEntries(v: unknown) {
  return entries.safeParse(v).data ?? null;
}
export function review(rows: Entry[], source: string, status: Entry["status"]) {
  if (!rows.some(row => row.source === source)) return rows;
  return rows.map(row => {
    if (row.source === source) return { ...row, status };
    return status === "Winner" && row.status === "Winner" ? { ...row, status: "Shortlist" as const } : row;
  });
}
