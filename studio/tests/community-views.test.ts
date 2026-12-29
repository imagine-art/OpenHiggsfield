import { describe, expect, it } from "vitest";
import { creatorPath, remixLink, type Project } from "@/lib/community";
import { challenges, communityRoute, creatorGroups, guides, SECTIONS, sectionPath, selectProjects, studies } from "@/lib/community-guide";

const member: Project = { ...studies[0], id: "id_from_my_studio", art: undefined, creator: "Light & Snow", createdAt: 15 };
describe("Community navigation", () => {
  it("recognizes all sections, creator paths and local project IDs while closing unknown tabs", () => {
    for (const key of Object.keys(SECTIONS) as (keyof typeof SECTIONS)[]) {
      expect(communityRoute(sectionPath(key).split("/").slice(2))).toEqual({ section: key, id: "" });
    }
    for (const p of [...studies, member]) {
      const route = communityRoute(creatorPath(p).split("/").slice(2));
      expect(route?.section).toBe("creators");
      expect(route?.id.endsWith(p.creator.toLowerCase())).toBe(true);
      expect(communityRoute(["projects", p.id])).toEqual({ section: "projects", id: p.id });
    }
    for (const paths of [["toString"], ["__proto__"], ["unknown"], ["originals", "absent"], ["creators", "%3zz"], ["projects", "a", "b"]]) {
      expect(communityRoute(paths)).toBeNull();
    }
  });
  it("keeps owner credits separate from built-in collections and groups multiple works by a creator", () => {
    const groups = creatorGroups([member, { ...member, id: "next", creator: "LIGHT & SNOW" }, { ...member, creator: studies[0].creator }, studies[0]]);
    expect(groups.map((g) => g.length)).toEqual([2, 1, 1]);
  });
  it("uses only local illustrations and never offers a remix on a restricted project", () => {
    expect(new Set(studies.map((p) => p.art)).size).toBe(studies.length);
    expect(new Set(studies.map((p) => p.id)).size).toBe(studies.length);
    for (const p of studies) {
      expect(p.art).toBeTruthy();
      if (p.permission === "view") {
        expect(p.prompt).toBeUndefined();
        expect(remixLink(p)).toBeNull();
      } else {
        const href = new URL(remixLink(p)!, "http://localhost");
        expect(href.pathname).toBe(p.kind === "video" ? "/video" : "/image");
        expect([...href.searchParams.keys()]).toEqual(["prompt"]);
        expect(href.searchParams.get("prompt")).toBe(p.prompt);
      }
    }
    expect(studies.some((p) => p.permission === "view")).toBe(true);
    for (const lesson of [...challenges, ...guides]) {
      expect(studies.some((p) => p.id === lesson.work)).toBe(true);
      expect(["/canvas", "/library", "/image"]).toContain(lesson.href);
      expect(lesson.steps.length).toBeGreaterThan(2);
    }
  });
  it("filters across creator, category and kind, orders by time or title and leaves the catalog unchanged", () => {
    const items = [...studies, member];
    expect(selectProjects(items, "", "members", "recent")).toEqual([member]);
    expect(selectProjects(items, " SNOW", "", "name")).toEqual([member]);
    expect(selectProjects(items, "swiFTs", "Landscape", "recent")[0].id).toBe("crosswind");
    expect(selectProjects(items, "", "image", "name").map((p) => p.title)).toEqual(["Crosswind", "Sand Clock", "Second Sun"]);
    expect(selectProjects(items, "", "remix", "recent").every((p) => p.permission === "prompt")).toBe(true);
    expect(selectProjects(items, "", "video", "recent")[0]).toBe(member);
    expect(selectProjects(items, "absent work", "", "recent")).toEqual([]);
    expect(items[0].id).toBe("night-watch");
  });
});
