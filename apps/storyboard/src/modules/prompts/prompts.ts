import type { Move, Project, Shot } from "../../core/model.ts";

const MOVE_WORDS: Record<Move, string> = {
  static: "locked-off static camera",
  "push-in": "push in toward the subject",
  "pull-out": "pull back away from the subject",
  "pan-left": "pan left",
  "pan-right": "pan right",
  "tilt-up": "tilt up",
  "tilt-down": "tilt down",
  tracking: "tracking shot following the subject",
  orbit: "orbit around the subject",
  handheld: "handheld camera with natural drift",
};

const sentence = (text: string) => {
  const trimmed = text.trim();
  return !trimmed ? "" : /[.!?\u2026]["'\u201d\u2019)]?$/.test(trimmed) ? trimmed : `${trimmed}.`;
};

export function cameraWords({ move, speed }: Shot): string {
  const pace = move === "static" || speed === 1 ? "" : speed < 1 ? "slow " : "fast ";
  return pace + MOVE_WORDS[move];
}

/** One self-contained prompt, so each shot carries the same characters and light. */
export function buildPrompt(project: Project, shot: Shot): string {
  const cast = project.characters
    .filter((c) => shot.characterIds.includes(c.id))
    .map((c) => sentence([c.name, c.description, c.wardrobe && `wearing ${c.wardrobe}`].filter(Boolean).join(", ")));
  return [sentence(`${shot.framing} shot`), sentence(shot.action), ...cast, sentence(`Camera: ${cameraWords(shot)}`), sentence(project.look)]
    .filter(Boolean)
    .map((s) => s[0]!.toUpperCase() + s.slice(1))
    .join(" ");
}

function cell(value: string | number): string {
  let text = String(value);
  // Spreadsheets run cells that start like a formula.
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

export function toCsv(project: Project): string {
  const rows = [["Shot", "Title", "Seconds", "Framing", "Move", "Speed", "Action", "Prompt"], ...project.shots.map((s, i) => [i + 1, s.title, s.durationSec, s.framing, s.move, s.speed, s.action, buildPrompt(project, s)])];
  return rows.map((row) => row.map(cell).join(",")).join("\r\n");
}

export function toMarkdown(project: Project): string {
  const shots = project.shots.map((s, i) => `## ${String(i + 1).padStart(2, "0")} ${s.title} (${s.durationSec} s)\n\n${buildPrompt(project, s)}\n`);
  return [`# ${project.title}\n`, ...shots].join("\n");
}
