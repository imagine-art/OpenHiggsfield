import { newId, type Shot } from "../../core/model.ts";

const FIELDS = ["durationSec", "framing", "move", "speed", "action", "imageId", "videoId"] as const;
export type Setup = Pick<Shot, (typeof FIELDS)[number]>;
export interface Take extends Setup {
  id: string;
  label: string;
}

export function takesOf(shot: Shot): Take[] {
  const data = shot.extras.takes;
  return Array.isArray(data) ? (data as Take[]) : [];
}

const setupOf = (source: Setup) => Object.fromEntries(FIELDS.map((key) => [key, source[key]])) as unknown as Setup;
const same = (a: Setup, b: Setup) => FIELDS.every((key) => a[key] === b[key]);
export const savedAs = (shot: Shot) => takesOf(shot).find((take) => same(take, shot));

/** Keeps the shot as it is now as a take. Does nothing when an identical take exists. */
export function saveTake(shot: Shot): Shot {
  if (savedAs(shot)) return shot;
  const takes = takesOf(shot);
  const number = 1 + Math.max(0, ...takes.map((t) => Number(/\d+$/.exec(t.label)?.[0] ?? 0)));
  return { ...shot, extras: { ...shot.extras, takes: [...takes, { id: newId("take"), label: `Take ${number}`, ...setupOf(shot) }] } };
}

/** Puts a take back on the shot, first saving the current setup so nothing is lost. */
export function useTake(shot: Shot, takeId: string): Shot {
  const kept = saveTake(shot);
  const take = takesOf(kept).find((t) => t.id === takeId);
  return take ? { ...kept, ...setupOf(take) } : shot;
}

export function removeTake(shot: Shot, takeId: string): Shot {
  return { ...shot, extras: { ...shot.extras, takes: takesOf(shot).filter((t) => t.id !== takeId) } };
}
