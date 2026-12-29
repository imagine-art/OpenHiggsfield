import type { Project, Shot } from "../../core/model.ts";

export const moods = {
  resolve: ["Resolve", "#b4e593", "steady the gaze and square the shoulders"],
  relief: ["Relief", "#67d7c5", "exhale and let the shoulders drop"],
  doubt: ["Doubt", "#a99afa", "pause and glance aside before answering"],
  alarm: ["Alarm", "#ff947a", "catch a breath and pull back"],
  delight: ["Delight", "#ffd16f", "let a smile reach the eyes"],
  grief: ["Grief", "#88b4fa", "lower the gaze and hold the breath"],
  anger: ["Anger", "#fa778e", "tighten the jaw and lean forward"],
  curiosity: ["Curiosity", "#e1a4f5", "tilt the head and lean closer"],
} as const;

export type Mood = keyof typeof moods;
export type Cue = { actor: string; at: number; mood: Mood; level: number; note: string };

export function read(shot: Shot): Cue[] {
  const values = shot.extras.performance;
  if (!Array.isArray(values)) return [];
  const seen = new Set<string>();
  return values.filter((c) => {
    if (!c || typeof c.actor !== "string" || !Number.isInteger(c.at) || c.at < 0 || c.at > 100 ||
        typeof c.mood !== "string" || !Object.hasOwn(moods, c.mood) || typeof c.note !== "string" ||
        !Number.isInteger(c.level) || c.level < 1 || c.level > 100) return false;
    const key = JSON.stringify([c.actor, c.at]);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  }).sort((a, b) => a.at - b.at);
}

export function put(cues: Cue[], next: Cue): Cue[] {
  return [...cues.filter(c => c.actor !== next.actor || c.at !== next.at), next].sort((a,b) => a.at - b.at);
}

export function previous(project: Project, shot: Shot, actor: string) {
  const prior = project.shots[project.shots.findIndex(s => s.id === shot.id) - 1];
  if (!prior?.characterIds.includes(actor)) return;
  return read(prior).findLast(c => c.actor === actor);
}

export function seconds(at: number, duration: number) {
  return Number((at * duration / 100).toFixed(3));
}

export function direction(project: Project, shot: Shot): string {
  const cast = project.characters.filter(c => shot.characterIds.includes(c.id));
  return read(shot).flatMap(c => {
    const member = cast.find(m => m.id === c.actor);
    if (!member) return [];
    const [label, , behavior] = moods[c.mood];
    const strength = c.level < 34 ? "subtle" : c.level < 67 ? "clear" : "strong";
    const name = member.name.trim() || "Unnamed character";
    const who = cast.filter(m => m.name.trim() === member.name.trim()).length > 1
      ? name + " (" + (cast.indexOf(member) + 1) + ")" : name;
    const action = c.note.trim() || behavior;
    return [seconds(c.at, shot.durationSec) + "s · " + who + " — " + strength + " " +
      label.toLowerCase() + ". " + action + (/[.!?…؟]$/.test(action) ? "" : ".")];
  }).join("\n");
}
