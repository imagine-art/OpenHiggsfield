import { describe, expect, it } from "vitest";
import { findOnCanvas, MATCH_LIMIT } from "@/lib/canvas-find";
import { getTemplate } from "@/lib/catalog/canvas";
import type { CanvasPage } from "@/lib/catalog/canvas-board";

function pages(): CanvasPage[] {
  const graph = getTemplate("pixel-film")!.build("open");
  const position = { x: 0, y: 0 };
  return [
    { id: "story", name: "Storyboard", graph },
    {
      id: "notes", name: "Research", graph: {
        nodes: [
          { type: "table", id: "table", position, data: { columns: ["Location", "Object"], rows: [["Desert", "Cactus"], ["Lake", "Boat"]] } },
          { type: "note", id: "note", position, data: { text: "Remember the stars" } },
          { type: "image-input", id: "input", position, data: { url: "/api/files/uploads/hidden.png" } },
        ],
        edges: [],
        comments: [{
          ...position, id: "discussion", text: "Which location?", author: "Me", at: 1,
          replies: [{ id: "reply", author: "Editor", at: 2, text: "Lakeside at sunset" }],
        }],
        shapes: [{ ...position, id: "text", kind: "text", width: 100, height: 80, text: "Selected shots", color: "ink" }],
        groups: [{ ...position, id: "group", width: 500, height: 400, title: "Morning sequence", color: "chart-2" }],
      },
    },
  ];
}

describe("Find on canvas", () => {
  it("searches all pages with current results first and a distinct jump target for each", () => {
    const doc = pages();
    const before = structuredClone(doc);
    expect(findOnCanvas(doc, "notes", "CACTUS").results.map(r => [r.pageId, r.id])).toEqual([["notes", "table"], ["story", "prompt"]]);
    expect(findOnCanvas(doc, "story", "cactus").results[0].id).toBe("prompt");
    expect(doc).toEqual(before);
  });

  it.each([["desert research", "table"], ["stars", "note"], ["sunset", "discussion"], ["selected", "text"], ["morning", "group"], ["sharp", "title"], ["fresh", "titles"]])("finds %s", (query, id) => {
    expect(findOnCanvas(pages(), "story", query).results.map(r => r.id)).toEqual([id]);
  });

  it("does not match file paths, private IDs or cache metadata", () => {
    const doc = pages();
    doc[0].graph.nodes[0].data.pixelSignature = "opaque";
    for (const q of ["hidden", "opaque", "uploads", "discussion"]) expect(findOnCanvas(doc, "notes", q).count).toBe(0);
  });

  it("bounds the list and shows the matching part of longer text", () => {
    const doc = pages();
    const note = doc[1].graph.nodes[1];
    note.data.text = "word ".repeat(45) + "fin";
    doc[1].graph.nodes = Array.from({ length: 75 }, (_, i) => ({ ...note, id: String(i) }));
    const match = findOnCanvas(doc, "notes", "fin");
    expect(match.count).toBe(75);
    expect(match.results).toHaveLength(MATCH_LIMIT);
    expect(match.results[0].detail).toContain("fin");
    expect(match.results[0].detail).toHaveLength(28);
  });
});
