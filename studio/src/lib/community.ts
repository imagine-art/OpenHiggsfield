import { recreateHref } from "./share";

export const GENRES = ["Landscape", "Animation", "Abstract", "Illustration", "Design", "Documentary", "Other"] as const;
export type Genre = (typeof GENRES)[number];
export const communityType = (type: string) => /^(image\/(png|jpeg|webp)|video\/(mp4|webm))$/.test(type);
export type Art = "harbour" | "radio" | "flight" | "dunes" | "dawn" | "orbit";

export interface Project {
  id: string;
  title: string;
  creator: string;
  description: string;
  genre: Genre;
  createdAt: number;
  permission: "view" | "prompt";
  prompt?: string;
  kind: "image" | "video";
  art?: Art;
}
export interface CommunityFeed {
  projects: Project[];
  unavailable?: Pick<Project, "id" | "title">[];
}

export const projectPath = (p: Project) => "/community/projects/" + p.id;
export const mediaPath = (id: string) => "/api/community/media/" + id;
// Keep the studio's bylines distinct from equally named member credits.
export const creatorId = (p: Project) => (p.art ? "original-" : "member-") + p.creator.toLowerCase();
export const creatorPath = (p: Project) => "/community/creators/" + encodeURIComponent(creatorId(p));
export function remixLink(p: Project) {
  return p.permission === "prompt" && p.prompt ? recreateHref({ kind: p.kind, op: p.kind === "video" ? "t2v" : "t2i" }, p.prompt) : null;
}
