import { afterEach, expect, it, vi } from "vitest";
import { quoteRun } from "@/lib/run-review";

const req = { feature: "image", modelId: "example", prompt: "a bridge" };
const signal = new AbortController().signal;
const planned = { providerId: "fal", route: { provider: "fal" }, modelId: "example", modelName: "Example", costUsd: 0.02, outputs: 1 };
afterEach(() => { vi.unstubAllGlobals(); });

it("only asks for a preview and pins the chosen provider", async () => {
  const fetcher = vi.fn().mockResolvedValue(Response.json(planned));
  vi.stubGlobal("fetch", fetcher);
  expect(await quoteRun(req, "fal", signal)).toMatchObject({ provider: "fal", usd: 0.02, outputs: 1 });
  expect(fetcher).toHaveBeenCalledExactlyOnceWith("/api/generations?preview=1", expect.objectContaining({
    body: JSON.stringify({ ...req, prefer: "fal" }), signal, redirect: "error",
  }));
});

it.each([{ demo: true }, { providerId: "replicate" }, { route: { provider: "imagineart" } }, { modelId: "substitute" }])("rejects a mismatched preview %o", async change => {
  vi.stubGlobal("fetch", async () => Response.json({ ...planned, ...change }));
  await expect(quoteRun(req, "fal", signal)).rejects.toThrow("changed");
});

it("keeps an unavailable estimate unknown", async () => {
  vi.stubGlobal("fetch", async () => Response.json({ ...planned, costUsd: null }));
  expect((await quoteRun(req, "fal", signal)).usd).toBeNull();
});

it("tells the viewer which service makes references public before the job is approved", async () => {
  const review = { id: "00000000-0000-0000-0000-000000000000", lines: [
    { provider: "replicate", model: "Reference video", jobs: 1, usd: 0.2, publicReferences: true },
  ] };
  vi.stubGlobal("fetch", async () => Response.json({ ...planned, providerId: "replicate", route: { provider: "replicate" }, review }));
  expect((await quoteRun(req, "replicate", signal)).notes).toEqual([expect.stringMatching(/public links.*fal\.ai/)]);
});

it.each([{ outputs: -1 }, { outputs: 1.2 }, { modelName: {} }, { notes: "not a list" }, { notes: [7] }, { review: { lines: [] } }])(
  "withholds confirmation when preview data is malformed %o", async change => {
    vi.stubGlobal("fetch", async () => Response.json({ ...planned, ...change }));
    await expect(quoteRun(req, "fal", signal)).rejects.toThrow();
  },
);

it("refuses a hidden second provider in a composer quote", async () => {
  const review = { id: "00000000-0000-0000-0000-000000000000", lines: [
    { provider: "fal", model: "Main", jobs: 1, usd: 0.05 },
    { provider: "replicate", model: "Finish", jobs: 1, usd: 0.04 },
  ] };
  vi.stubGlobal("fetch", async () => Response.json({ ...planned, review }));
  await expect(quoteRun(req, "fal", signal)).rejects.toThrow(/provider changed/);
});
