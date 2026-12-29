import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { loadInputs } from "../scripts/comfy/build-requirements.mjs";
import { checkGraph, compareInstallation } from "../scripts/comfy/check-graphs.mjs";
import type { RequirementIndex } from "@/lib/gpu/types";
import type { Manifest } from "@/lib/comfy";

const { manifest, graphs, subset } = loadInputs();
const index: RequirementIndex = JSON.parse(readFileSync("workflows/comfyui/requirements.json", "utf8"));
describe("workflow graph integrity", () => {
  it.each((manifest as Manifest).workflows)("$id reaches its bindings and has valid links", w => {
    const classes = new Set(Object.values(index.workflows[w.id].packs).flat());
    expect(checkGraph(w, graphs[w.id], subset, classes)).toEqual([]);
  });
  it("catches a missing node, cycle, unused node, bad binding and out-of-range output", () => {
    const entry = { outputs: [{ node: "1" }], bindings: { prompt: [{ node: "1", input: "text" }] } };
    const graph = {
      "1": { class_type: "Sink", inputs: { a: ["1", 1], b: ["2", 0] } },
      "3": { class_type: "Sink", inputs: {} },
    };
    expect(checkGraph(entry, graph, { Sink: { output: [] } })).toEqual([
      "Cycle at 1", "Unknown output 1.1", "Unknown node 2", "Missing binding 1.text", "Unused node 3",
    ]);
  });
  it("separates missing files from unreadable menus and understands both menu formats", () => {
    const files = { a: { file: "folder/base", loaders: [["Load", "model"]] } };
    const graph = { "1": { class_type: "Load" } };
    const check = (input: unknown) => compareInstallation(graph, ["a"], files, { Load: { input } });
    expect(compareInstallation(graph, ["a"], files, {})).toEqual({ missingNodes: ["Load"], missingFiles: [], unknownFiles: ["a"] });
    expect(check({ required: { model: [[]] } }).missingFiles).toEqual(["a"]);
    expect(check({ optional: { model: [["folder\\base"]] } }).missingFiles).toEqual([]);
    expect(check({ required: { model: ["COMBO", { options: ["folder/base"] }] } }).missingFiles).toEqual([]);
  });
});
