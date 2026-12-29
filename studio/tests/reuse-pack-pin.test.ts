import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { nodePack } from "@/lib/licences";

// The sparse checkout uses upstream Fuobe. Our history starts at an independent snapshot.
// All 12 local files were compared byte for byte with upstream at this pin.
const snapshot = "8614d155e50dab62837af0ed0a56675544279eb0";
const upstream = "8cc0417b5cb8a603f06502d97d5c6d8c6035ea0d";
const tree = "bdd913f066530a824ccd64bae6b2e4a22e3b5a13";
const root = path.resolve(__dirname, "..");
const read = (p: string) => fs.readFileSync(path.join(root, p), "utf8");
const pin = JSON.parse(read("workflows/comfyui/packs.json"))["ComfyUI-RE-USE"].commit as string;
const git = (...args: string[]) => execFileSync("git", ["-C", root, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
const inGit = (() => {
  try {
    return git("rev-parse", "--is-inside-work-tree").trim() === "true";
  } catch {
    return false;
  }
})();
const shallow = inGit && git("rev-parse", "--is-shallow-repository").trim() === "true";

describe("the ComfyUI-RE-USE pin", () => {
  it("is the same commit everywhere it is written", () => {
    expect(pin).toBe(upstream);
    expect(pin).toMatch(/^[0-9a-f]{40}$/);
    expect(JSON.parse(read("workflows/comfyui/requirements.json")).packs["ComfyUI-RE-USE"].commit).toBe(pin);
    expect(read("scripts/comfy/library.spec.mjs")).toContain(`/tree/${pin}/comfy-nodes/ComfyUI-RE-USE`);
    expect(nodePack("ComfyUI-RE-USE")?.repo).toContain(`/tree/${pin}/`);
  });

  it.skipIf(!inGit || shallow)("has a verified local snapshot that is an ancestor of HEAD, and the pack there is the pack here", () => {
    expect(git("rev-parse", snapshot + ":comfy-nodes/ComfyUI-RE-USE").trim()).toBe(tree);
    expect(() => git("merge-base", "--is-ancestor", snapshot, "HEAD")).not.toThrow();
    expect(() => git("diff", "--quiet", snapshot, "HEAD", "--", "comfy-nodes/ComfyUI-RE-USE")).not.toThrow();
  });
});
