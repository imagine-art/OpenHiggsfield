import { describe, expect, it } from "vitest";
import { inspectFiles, report, support } from "../scripts/comfy/inspect-workflows.mjs";

const graph = { "1": { class_type: "Load" } };
const index = {
  workflows: { paint: { files: ["m/full", "m/vae"], variants: [{ id: "light", files: { "m/full": "m/lite" } }], vramGb: 12 } },
  files: {
    "m/full": { file: "full", presence: "loader", loaders: [["Load", "checkpoint"]] },
    "m/vae": { file: "vae", presence: "loader", loaders: [["Load", "vae"]] },
    "m/lite": { file: "lite", folder: "m", presence: "list", sizeBytes: 123 },
  },
};
const nodes = { Load: { input: { required: { checkpoint: [[]], vae: [["vae"]] } } } };
const inspect = (size: number) => inspectFiles("paint", graph, index, { nodes, folders: new Map([["m", new Map([["lite", size]])]]) });

describe("workflow setup report", () => {
  it("selects a complete alternate pack only when the size is right", () => {
    expect(inspect(123)).toMatchObject({ variant: "light", missingFiles: [], unknownFiles: [] });
    expect(inspect(124)).toMatchObject({ variant: null, missingFiles: ["m/full"] });
    expect(inspectFiles("paint", graph, index, { nodes, folders: new Map() }).variant).toBeNull();
  });
  it("names setup gaps without mistaking a readable menu for an executed job", () => {
    const value = { ...inspect(123), graphErrors: [], unknownPorts: [], firstRun: [], packs: [], title: "<bad>", id: "paint", completed: 0, accepted: "Rejected", state: "No visible gaps" };
    expect(support(value)).toBe("No visible gaps");
    expect(support({ ...value, unknownPorts: ["Paint"] })).toBe("Manual check");
    expect(support({ ...value, firstRun: ["Extra file"] })).toBe("First run download");
    expect(support({ ...value, missingNodes: ["Load"], missingFiles: ["model"] })).toBe("Missing nodes");
    expect(support({ ...value, graphErrors: ["loop"] })).toBe("Invalid graph");
    const html = report([value]);
    expect(html).toContain("0 completed");
    expect(html).toContain("Rejected");
    expect(html).toContain("&lt;bad&gt;");
    expect(html).not.toContain("<bad>");
  });
});
