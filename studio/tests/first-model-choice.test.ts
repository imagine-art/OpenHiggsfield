import { describe, expect, it } from "vitest";
import { bestFirstModel, canChooseLocalModel, modelOptions, showFirstModel } from "@/components/gpu/first-model-choice";
import type { ReadinessView } from "@/hooks/use-gpu";
import type { StatusInfo } from "@/lib/api";
import { firstModelOf, starterPlanRef } from "@/lib/ai-setup/first-picture";
import type { BadgeMap, FixStep, InventorySummary } from "@/lib/gpu/types";

const local: StatusInfo = {
  engineMode: "both", demoMode: "off", cloudProvider: "auto", onboarded: true,
  providers: { comfyui: { label: "ComfyUI", configured: true } },
};

describe("Home’s first local image", () => {
  it("shows on an empty local install before and after automatic ComfyUI detection", () => {
    expect(showFirstModel({ ...local, providers: {}, onboarded: false }, "here", true, 0)).toBe(true);
    expect(showFirstModel(local, "here", true, 0)).toBe(true);
    expect(showFirstModel({ ...local, providers: {} }, "here", true, 0)).toBe(false);
  });

  it("waits for owner, location and history, and leaves existing projects alone", () => {
    expect(showFirstModel(local, "here", false, 0)).toBe(false);
    expect(showFirstModel(local, null, true, 0)).toBe(false);
    expect(showFirstModel(local, "network", true, 0)).toBe(false);
    expect(showFirstModel(local, "hosted", true, 0)).toBe(false);
    expect(showFirstModel(local, "here", true)).toBe(false);
    expect(showFirstModel(local, "here", true, 1)).toBe(false);
    expect(canChooseLocalModel(local, "here", true)).toBe(true);
    expect(canChooseLocalModel(local, "network", true)).toBe(false);
    expect(canChooseLocalModel(local, "here", false)).toBe(false);
  });

  it("never offers local installation on a remote, cloud, demo or visitor session", () => {
    const other: Partial<StatusInfo>[] = [
      { engineMode: "cloud" }, { demoMode: "on" }, { ownerPlace: "Server" },
      { ownerGpu: { mode: "computer", online: true } },
      { viewer: { kind: "guest", gpu: { connected: false } } },
      { providers: { ...local.providers, fal: { configured: true, label: "fal" } } },
      { remote: { state: "linked", hostName: "test.invalid", origin: "https://test.invalid", placeName: "Server", runs: true, own: false } },
    ];
    for (const changes of other) expect(showFirstModel({ ...local, ...changes }, "here", true, 0)).toBe(false);
    for (const changes of other) expect(canChooseLocalModel({ ...local, ...changes }, "here", true)).toBe(false);
  });
});

function view(hardware: Partial<InventorySummary> = { vramGb: 12 }): ReadinessView {
  return {
    target: "install", connected: true, checkedAt: 42,
    report: {
      checkedAt: 42, indexHash: "a", studios: [], warnings: [],
      summary: { manager: "", files: { have: 0, of: 3, bytes: 0 }, packs: { have: 0, of: 0 }, ...hardware },
    },
  };
}

const turbo = "oss-z-image-turbo";
const flux = "oss-flux1-schnell";
const badges: BadgeMap = {
  connected: true, checkedAt: 42, presets: {},
  models: {
    [turbo + "#t2i"]: ["a", 1, 207, 0],
    "oss-krea2-turbo#t2i": ["r", 0, 0, 0],
    "oss-sdxl#t2i": ["r", 0, 0, 0],
    [flux + "#edit"]: ["r", 0, 0, 0],
  },
};

describe("the automatic recommendation", () => {
  it("prefers an installed Apache image model to a download and ignores unrelated routes", () => {
    expect(bestFirstModel(modelOptions(view(), badges)!)).toMatchObject({ model: turbo, action: "install", gbTenths: 207 });
    const installed: BadgeMap = { ...badges, models: { ...badges.models, [flux + "#t2i"]: ["r", 0, 0, 0] } };
    expect(bestFirstModel(modelOptions(view({ vramGb: 24 }), installed)!)).toMatchObject({ model: flux, action: "open" });
  });

  it("keeps restricted models manual, and disabled or cloud-only models out of the list", () => {
    for (const access of [{ off: [turbo] }, { off: [], engines: { [turbo]: ["cloud" as const] } }]) {
      const choices = modelOptions(view(), badges, access)!;
      expect(choices.map(({ model }) => model)).toEqual(["oss-krea2-turbo", "oss-sdxl"]);
      expect(bestFirstModel(choices)).toBeUndefined();
    }
  });

  it("uses shared memory only on Apple devices and never guesses a missing memory size", () => {
    for (const gpu of ["Apple M4 Pro", "mps"]) {
      expect(bestFirstModel(modelOptions(view({ gpu, ramGb: 24 }), badges)!)?.action).toBe("install");
    }
    for (const hardware of [{}, { gpu: "RTX", vramGb: 8, ramGb: 64 }, { gpu: "CPU", ramGb: 32 }]) {
      expect(bestFirstModel(modelOptions(view(hardware), badges)!)).toBeUndefined();
    }
  });

  it("will not auto-install from unknown download sizes, bad fits or unconfirmed first-run downloads", () => {
    for (const badge of [["a", 1, 0, 0], ["g", 1, 200, 0], ["u", 1, 200, 0], ["r", 0, 0, 2]] as const) {
      expect(bestFirstModel(modelOptions(view(), { ...badges, models: { [turbo + "#t2i"]: [...badge] } })!)).toBeUndefined();
    }
  });

  it("refuses stale reports and badges from another check, connection or user", () => {
    const failed: Partial<ReadinessView>[] = [
      { target: "account" }, { target: "computer" }, { connected: false }, { stale: true }, { report: undefined }, { problem: "unreachable" },
    ];
    for (const changes of failed) expect(modelOptions({ ...view(), ...changes }, badges)).toBeUndefined();
    for (const changes of [{ connected: false }, { off: true }, { checkedAt: 41 }]) {
      expect(modelOptions(view(), { ...badges, ...changes })).toBeUndefined();
    }
  });
});

describe("the live setup guide", () => {
  it("publishes only Apache starter downloads from the workflow manifest", async () => {
    const { guideModels } = await import("@/server/ai-setup-guide");
    const guide = guideModels();
    expect(guide.map((model) => model.name)).toEqual(["Z-Image Turbo", "FLUX.1 schnell"]);
    for (const model of guide) {
      expect(model.files.length).toBeGreaterThan(0);
      expect(model.files.every((file) => file.url.startsWith("https://") && file.sizeGb > 0)).toBe(true);
    }
  });
});

describe("a clean install with multiple missing model files", () => {
  const current: BadgeMap = {
    connected: true, checkedAt: 42, presets: {}, vramGb: 24,
    models: { "oss-z-image-turbo#t2i": ["s", 3, 207, 0] },
  };
  const steps: FixStep[] = ["weights", "encoder", "decoder"].map((file) => ({
    id: file, label: file, key: "file:" + file, kind: "model", via: "manual", detail: "",
    commands: { bash: "", powershell: "" }, download: { file, folder: "models", url: "https://test.invalid/" + file },
  }));
  const plan = { ref: "model:oss-z-image-turbo#t2i" as const, steps, downloadBytes: 20_690_000_000 };

  it("offers the verified installer on Home, and asks for the exact plan in the AI guide", () => {
    expect(bestFirstModel(modelOptions(view(), current)!)).toMatchObject({ model: turbo, action: "install" });
    expect(starterPlanRef(current)).toBe(plan.ref);
    expect(starterPlanRef(current, { off: [turbo] })).toBeNull();
    expect(firstModelOf(current, undefined, plan)).toEqual({ state: "download", model: turbo, gbTenths: 207 });
  });

  it("requires matching files and size without extra nodes, licences or manual steps", () => {
    const blocked = { state: "none", why: "setup" };
    expect(firstModelOf(current)).toEqual(blocked);
    expect(firstModelOf(current, undefined, { ...plan, downloadBytes: 1000 })).toEqual(blocked);
    expect(firstModelOf(current, undefined, { ...plan, steps: steps.slice(1) })).toEqual(blocked);
    for (const kind of ["pack-install", "hf-licence", "restart", "model-replace"] as const) {
      expect(firstModelOf(current, undefined, { ...plan, steps: [{ ...steps[0], kind }, ...steps.slice(1)] })).toEqual(blocked);
    }
  });
});
