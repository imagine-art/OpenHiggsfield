import { describe, expect, it } from "vitest";
import { feedsOf, nodeRecipe, rowRecipe } from "@/components/canvas/kinetic-node";
import { ancestors, connectionError, getTemplate, planCanvas } from "@/lib/catalog/canvas";
import { docFiles } from "@/lib/motion/kinetic-doc";
import { RecipeSchema, recipeKey } from "@/lib/motion/recipe";

const graph = getTemplate("motion-postcard")!.build("open");
const base = nodeRecipe(graph.nodes.find((n) => n.id === "titles")!.data);
const url = "/api/files/outputs/still.png";
const still = (id: string) => id === "still" ? { url, kind: "image", busy: false } : null;

describe("Motion postcard", () => {
  it("only queues one free model and wires the picture and title into the browser encoder", () => {
    const plan = planCanvas(graph, { engineMode: "open" });
    expect(plan.errors).toEqual([]);
    expect(plan.costUsd).toBe(0);
    expect(plan.steps).toHaveLength(1);
    expect(plan.steps[0].request).toMatchObject({ modelId: "oss-z-image-turbo", op: "t2i", params: { aspectRatio: "1:1", resolution: "1K" } });
    expect(plan.steps[0].request.prompt).toContain("Lisbon");
    expect([...ancestors(graph, ["out"])]).toEqual(expect.arrayContaining(["prompt", "still", "title", "titles"]));
    for (const edge of graph.edges) expect(connectionError({ ...graph, edges: graph.edges.filter((e) => e !== edge) }, edge)).toBeNull();
  });

  it("renders the generated picture as the full photo and records it with the film", () => {
    const f = feedsOf(graph, "titles", still);
    expect(f).toMatchObject({ image: url, missing: null, waiting: false });
    const film = RecipeSchema.parse(rowRecipe(base, f.rows[0], f.image, f.video));
    expect(film).toMatchObject({ scene: "marketing/lookbook", media: { product: url }, fields: { headline: "Lisbon" }, duration: 4 });
    expect(film.brand.logo).toBeUndefined();
    expect(docFiles(film)).toEqual([url]);
    expect(base.media).toBeUndefined();
    expect(base.fields.headline).toBeUndefined();
    expect(recipeKey(film)).not.toEqual(recipeKey(rowRecipe(base, ["Kyoto"], url, null)));
    expect(recipeKey(film)).not.toEqual(recipeKey(rowRecipe(base, ["Lisbon"], "/api/files/outputs/change.png", null)));
  });

  it("distinguishes queued and missing files from an intentionally picture-free scene", () => {
    expect(feedsOf(graph, "titles", () => ({ url: "", kind: "", busy: true }))).toMatchObject({ waiting: true, missing: null });
    expect(feedsOf(graph, "titles", () => null)).toMatchObject({ waiting: false, missing: "image" });
    expect(feedsOf(graph, "titles", () => ({ url: "https://example.invalid/image.png", kind: "image", busy: false })).missing).toBe("image");
    expect(feedsOf({ ...graph, edges: [] }, "titles", () => null).missing).toBeNull();
  });
});
