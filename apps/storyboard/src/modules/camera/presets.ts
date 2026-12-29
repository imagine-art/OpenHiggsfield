import type { Framing, Move, Project, Shot } from "../../core/model.ts";

export interface Preset {
  name: string;
  framing: Framing;
  move: Move;
  speed: number;
}

export const BUILT_IN: Preset[] = [
  { name: "Slow reveal", framing: "wide", move: "pull-out", speed: 0.5 },
  { name: "Creeping dread", framing: "close-up", move: "push-in", speed: 0.5 },
  { name: "Follow the lead", framing: "wide", move: "tracking", speed: 1 },
  { name: "Hero circle", framing: "medium", move: "orbit", speed: 1 },
  { name: "Nervous detail", framing: "insert", move: "handheld", speed: 1.5 },
  { name: "Locked off", framing: "medium", move: "static", speed: 1 },
];

export function savedPresets(project: Project): Preset[] {
  const data = project.extras.camera as { presets?: Preset[] } | undefined;
  return Array.isArray(data?.presets) ? data.presets : [];
}

const withPresets = (project: Project, presets: Preset[]): Project => ({ ...project, extras: { ...project.extras, camera: { presets } } });

/** Saves a shot's camera setup under a name, replacing a preset with the same name. */
export function savePreset(project: Project, name: string, { framing, move, speed }: Shot): Project {
  const others = savedPresets(project).filter((p) => p.name !== name);
  return withPresets(project, [...others, { name, framing, move, speed }]);
}

export const deletePreset = (project: Project, name: string) => withPresets(project, savedPresets(project).filter((p) => p.name !== name));

export function applyPreset(project: Project, { framing, move, speed }: Preset, shotIds: string[]): Project {
  return { ...project, shots: project.shots.map((s) => (shotIds.includes(s.id) ? { ...s, framing, move, speed } : s)) };
}
