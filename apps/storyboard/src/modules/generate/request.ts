import type { Project, Shot } from "../../core/model.ts";

export const clipSeconds = (shot: Shot) => Math.min(30, Math.max(3, Math.round(shot.durationSec)));

export function defaultPrompt(project: Project, shot: Shot): string {
  const cast = project.characters
    .filter((c) => shot.characterIds.includes(c.id))
    .map((c) => [c.name, c.description, c.wardrobe && `wearing ${c.wardrobe}`].filter(Boolean).join(", "));
  const camera = shot.move === "static" ? "static camera" : `${shot.speed < 1 ? "slow " : shot.speed > 1 ? "fast " : ""}${shot.move} camera`;
  return [`${shot.framing} shot`, shot.action, ...cast, camera, project.look]
    .map((part) => part.trim().replace(/\.$/, ""))
    .filter(Boolean)
    .map((part) => part[0]!.toUpperCase() + part.slice(1))
    .join(". ")
    .slice(0, 2000);
}

export async function api(path: string, key: string, init: RequestInit = {}): Promise<Response> {
  let response: Response;
  try {
    response = await fetch(`/api/generate/${path}`, { ...init, headers: { ...init.headers, "x-api-key": key } });
  } catch {
    throw new Error("The local server is not running. Start the app with npm start.");
  }
  if (!response.ok) {
    const body = (await response.json().catch(() => ({}))) as { error?: string };
    throw new Error(body.error ?? "The local server is not running. Start the app with npm start.");
  }
  return response;
}
