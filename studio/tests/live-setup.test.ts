import { afterEach, expect, it, vi } from "vitest";
import { checkLiveSetup, LIVE_FILES } from "@/lib/body-double/hmr";

afterEach(() => vi.unstubAllGlobals());

it("identifies missing weights before asking for a camera or opening a clip", async () => {
  const fetch = vi.fn(async (file: string) => new Response(null, { status: file === LIVE_FILES.body ? 404 : 200 }));
  vi.stubGlobal("fetch", fetch);
  const signal = new AbortController().signal;
  await expect(checkLiveSetup(signal)).rejects.toThrow("mhr-body.onnx");
  expect(fetch).toHaveBeenCalledWith(LIVE_FILES.network, { method: "HEAD", cache: "no-store", signal });
  expect(fetch).toHaveBeenCalledTimes(3);
});

it("can use cached weights and checks the browser runtime separately", async () => {
  const fetch = vi.fn(async () => new Response(null, { status: 200 }));
  vi.stubGlobal("fetch", fetch);
  vi.stubGlobal("caches", { match: vi.fn(async () => new Response()) });
  await checkLiveSetup(new AbortController().signal);
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(fetch).toHaveBeenCalledWith(expect.stringContaining("/runtime/onnx/"), expect.objectContaining({ method: "HEAD" }));
});
