import { afterEach, describe, expect, it, vi } from "vitest";
import type { Generation } from "@/lib/catalog/types";
import { planStoryboard } from "@/lib/catalog/storyboard";
import { tempDir } from "./helpers/temp-dir";

process.env.FUOBE_DATA_DIR = tempDir("retake-proof-");
process.env.COMFYUI_URL = "http://127.0.0.1:9";
process.env.OLLAMA_URL = "http://127.0.0.1:9";

const route = await import("@/app/api/storyboards/[id]/retakes/route");
const tool = await import("@/server/account-tool-run");
const gens = await import("@/server/generations");
const paid = await import("@/server/paid-review");
const { planRetake } = await import("@/server/storyboard");
const { runAsTenant } = await import("@/server/tenant");

function post() {
  return route.POST(new Request("http://localhost/api/storyboards/harbor/retakes", {
    method: "POST",
    body: JSON.stringify({ frameId: "scene", requestId: "retake-proof" }),
  }), { params: Promise.resolve({ id: "harbor" }) });
}
afterEach(() => vi.restoreAllMocks());

describe("Storyboard retake boundaries", () => {
  it("rejects a guest before planning or dispatch", async () => {
    vi.spyOn(tool, "toolViewer").mockReturnValue({ kind: "guest" });
    const read = vi.spyOn(gens, "listGenerations").mockReturnValue([]);
    expect((await post()).status).toBe(401);
    expect(read).not.toHaveBeenCalled();
  });

  it("looks up a board only in the current tenant and rejects a different account's frame", () => {
    const [request] = planStoryboard({ engine: "open", scenes: ["A red umbrella"] });
    const frame = { id: "scene", batchId: "harbor", status: "canceled", request } as Generation;
    const read = vi.spyOn(gens, "listGenerations").mockImplementation((o) => o?.account === "a" ? [frame] : []);
    const plan = () => planRetake("harbor", { frameId: "scene" });
    expect(runAsTenant({ kind: "account", id: "a" }, plan).request.frame).toEqual(request.frame);
    expect(() => runAsTenant({ kind: "account", id: "b" }, plan)).toThrow(/find that storyboard/);
    expect(read).toHaveBeenLastCalledWith(expect.objectContaining({ account: "b", batchId: "harbor", feature: "storyboard" }));
    expect(() => plan()).toThrow(/find that storyboard/);
    expect(read.mock.calls.at(-1)?.[0]?.account).toBeUndefined();
  });

  it("honors a refusal from the shared owner review guard without submitting a generation", async () => {
    vi.spyOn(tool, "toolViewer").mockReturnValue({ kind: "owner" });
    const start = vi.spyOn(gens, "createGenerations").mockImplementation(() => { throw Error("Unexpected dispatch"); });
    const review = vi.spyOn(paid, "reviewedRun").mockImplementation(() => { throw Error("Review declined"); });
    const res = await post();
    expect(res.status).toBe(422);
    expect(await res.json()).toEqual({ error: "Review declined" });
    expect(review).toHaveBeenCalledWith(expect.any(Request), expect.objectContaining({ batchId: "harbor", frameId: "scene" }), expect.any(Function));
    expect(start).not.toHaveBeenCalled();
  });
});
