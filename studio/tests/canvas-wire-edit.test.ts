import { describe, expect, it } from "vitest";
import { getTemplate, wireEdit, type CanvasGraph } from "@/lib/catalog/canvas";

const graph = getTemplate("motion-postcard")!.build("open");
const title = graph.edges.find((e) => e.source === "title")!;
const picture = graph.edges.find((e) => e.source === "still")!;

describe("Dragging Canvas wires", () => {
  it("rejects repeated connections and keeps a wire dropped back on its own port", () => {
    expect(wireEdit(graph, title)).toMatchObject({ error: "These ports are already connected" });
    expect(wireEdit(graph, title, title.id)).toEqual({ error: null, unchanged: true });
    expect(wireEdit(graph, title, "gone").error).toBeTruthy();
  });

  it("allows moving either end while preserving other words on a multi-input port", () => {
    expect(wireEdit(graph, { ...title, target: "still" }, title.id)).toEqual({ error: null, remove: [] });
    expect(wireEdit(graph, { ...title, source: "prompt" }, title.id)).toEqual({ error: null, remove: [] });
  });

  it("replaces only a single-file input and only if the wire is compatible", () => {
    const withPhoto: CanvasGraph = {
      ...graph,
      nodes: [...graph.nodes, { id: "photo", type: "image-input", position: { x: 0, y: 0 }, data: {} }],
    };
    expect(wireEdit(withPhoto, { ...picture, source: "photo" })).toEqual({ error: null, remove: [picture.id] });
    expect(wireEdit(withPhoto, { ...picture, source: "photo" }, picture.id)).toEqual({ error: null, remove: [] });
    const bad = wireEdit(graph, { ...picture, source: "title" }, title.id);
    expect(bad.error).toMatch(/can't go into Picture/);
    expect(bad.remove).toBeUndefined();
    expect(graph.edges).toHaveLength(4);
  });
});
