import { afterEach, describe, expect, it, vi } from "vitest";
import { example, listModels, modelPath } from "@/components/studio-api/catalog";

describe("read-only model queries", () => {
  afterEach(() => vi.unstubAllGlobals());
  it("keeps search text separate in each example", () => {
    const t = "a/b & c";
    expect(modelPath("video", "  " + t + "  ")).toBe("/api/models?kind=video&q=a%2Fb+%26+c");
    expect(example("video", t, "HTTP")).toContain("GET " + modelPath("video", t));
    expect(example("video", t, "JavaScript")).toContain(JSON.stringify(modelPath("video", t)));
    expect(example("video", "artist's", "CLI")).toContain("--search='artist'\\''s'");
    expect(example("video", "", "CLI")).not.toContain("--search");
  });
  it("uses only GET and passes a cancellation signal", async () => {
    const items = [{ id: "sun", name: "Sun", runs: "refused", opIds: ["t2i"] }];
    const fetch = vi.fn().mockResolvedValue(Response.json({ items }));
    vi.stubGlobal("fetch", fetch);
    const signal = new AbortController().signal;
    expect(await listModels("image", "", signal)).toEqual(items);
    expect(fetch).toHaveBeenCalledWith("/api/models?kind=image", { cache: "no-store", method: "GET", redirect: "error", signal });
  });
  it("keeps errors and unsupported output out of the catalog", async () => {
    const fetch = vi.fn().mockResolvedValueOnce(new Response("private", { status: 403 }))
      .mockResolvedValueOnce(Response.json({ items: [{ id: 1, name: "bad" }] }));
    vi.stubGlobal("fetch", fetch);
    const signal = new AbortController().signal;
    await expect(listModels("audio", "a", signal)).rejects.toThrow(/limits catalog access/);
    await expect(listModels("audio", "a", signal)).rejects.toThrow(/unexpected response/);
  });
});
