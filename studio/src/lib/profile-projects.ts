import type { SearchEntry } from "./nav-search";

export type Room = "canvas" | "cinema";
export type ProfileProject = { room: Room; href: string; title: string; updatedAt: number };

export function profileProjects(room: Room, body: unknown): ProfileProject[] {
  if (!body || typeof body !== "object" || !("items" in body) || !Array.isArray(body.items)) {
    throw new Error("Project list unavailable");
  }
  return body.items.flatMap((item): ProfileProject[] => {
    if (!item || typeof item.id !== "string" || !/^[a-zA-Z0-9_-]{1,160}$/.test(item.id)) return [];
    if (typeof item.name !== "string" || !Number.isSafeInteger(item.updatedAt)) return [];
    return [{ room, href: "/" + room + "/" + item.id, title: item.name.trim() || "Untitled project", updatedAt: item.updatedAt }];
  });
}

export function recentProjects(boards: ProfileProject[] = [], films: ProfileProject[] = []) {
  return [...boards, ...films].sort((a, b) => b.updatedAt - a.updatedAt || a.href.localeCompare(b.href));
}

/** These results stay in this viewer's private palette, never in the shared search index. */
export function projectEntries(projects: ProfileProject[]): SearchEntry[] {
  return projects.map(({ room, href, title }) => ({
    key: "project:" + href, label: title, href, kind: "page",
    what: room === "cinema" ? "Cinema project" : "Canvas board",
    icon: room === "cinema" ? "Clapperboard" : "Network",
    keywords: room + " project",
  }));
}
