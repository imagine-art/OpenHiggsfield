import { describe, it, expect } from "vitest";
import { creatorPage, collections, lessons, workFor, creatorPath, workPath, guidePath, related } from "@/components/creator-profiles/catalog";
import { characterBrief, examples, options, restoreDrawing, sheetWithBrief } from "@/components/creator-profiles/plan";

const read = (path: string) => creatorPage(path.split("/").slice(2));
describe("local studio collections", () => {
  it("resolves each byline, project, guide and related item without private media", () => {
    expect(collections.length).toBe(15);
    expect(lessons.length).toBe(9);
    expect(read("/creators")?.type).toBe("index");
    const routes = new Set<string>();
    for (const item of collections) {
      const work = workFor(item);
      expect(work.art).toBeTruthy();
      expect(work.creator).toBe(item.name);
      expect(work.permission).toBe("prompt");
      expect(work.prompt!.length).toBeGreaterThan(65);
      expect(read(creatorPath(item))?.title).toBe(item.name);
      expect(read(workPath(item))?.title).toBe(item.work);
      routes.add(creatorPath(item));
      routes.add(workPath(item));
      expect(related({ ...item })).toHaveLength(3);
      expect(item.tool).toMatch(/^\/[a-z-]+(\/[a-z-]+)?$/);
    }
    for (const lesson of lessons) {
      expect(read(guidePath(lesson))?.title).toBe(lesson.lines.join(" "));
      expect(lesson.steps).toHaveLength(3);
      expect(lesson.steps.every((s) => s.length > 80)).toBe(true);
      routes.add(guidePath(lesson));
    }
    expect(routes.size).toBe(39);
  });
  it("refuses mismatched authors, extra path segments and unknown identifiers", () => {
    for (const path of ["/creators/__proto__", "/creators/other", "/creators/paper-wing/guides/light",
      "/creators/breakwater/projects/study-cirrus", "/creators/breakwater/projects/study-breakwater/no"]) {
      expect(read(path)).toBeNull();
    }
  });
});

describe("cast design", () => {
  it("reopens every complete look and drops unidentified fields", () => {
    for (const look of examples) {
      expect(restoreDrawing({ ...look, note: "unused" })).toEqual(look);
      expect(characterBrief(look)).toContain(options.dress[look.dress].toLowerCase());
      expect(characterBrief(look).includes("round glasses")).toBe(look.glasses);
    }
    expect(new Set(examples.map(characterBrief)).size).toBe(examples.length);
  });
  it("rejects malformed options and keeps sheet work during an approved description change", () => {
    for (const look of [null, [], { ...examples[0], glasses: 1 }, { ...examples[0], dress: 98 },
      { ...examples[0], face: -1 }, { ...examples[0], hair: 2.2 }]) expect(restoreDrawing(look)).toBeNull();
    const previous = { mode: "cast", cast: { build: "narrow" }, brief: "One", details: "Blue chair", refs: ["/api/files/frame"] };
    expect(sheetWithBrief(previous, "Two")).toEqual({ ...previous, mode: "describe", brief: "Two" });
    expect(previous.brief).toBe("One");
  });
});
