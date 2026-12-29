import { afterEach, describe, expect, it, vi } from "vitest";
import { libraryItem } from "@/components/library/recovery";

const signal = new AbortController().signal;
const id = "out-of-page";
const result = { id, status: "succeeded", outputs: [{ kind: "image" }] };
const asset = { id, source: "upload" };

afterEach(() => { vi.unstubAllGlobals(); });

function reply(response: Response) {
  const read = vi.fn().mockResolvedValue(response);
  vi.stubGlobal("fetch", read);
  return read;
}

describe("Library direct links outside the loaded page", () => {
  it("uses the existing scoped list for uploads and requires the exact id and source", async () => {
    const read = reply(Response.json({ items: [{ ...asset, id: "other" }, { ...asset, source: "generation" }, asset] }));
    expect(await libraryItem(id, true, signal)).toEqual({ asset });
    expect(read).toHaveBeenCalledWith("/api/assets?source=upload&id=out-of-page&limit=1", { signal, cache: "no-store" });
    reply(Response.json({ items: [{ ...asset, source: "generation" }] }));
    expect(await libraryItem(id, true, signal)).toBeNull();
  });
  it("only opens the addressed completed generation with an output", async () => {
    const read = reply(Response.json({ items: [{ ...result, id: "other" }, result] }));
    expect(await libraryItem(id, false, signal)).toEqual({ result });
    expect(read).toHaveBeenCalledWith("/api/generations?q=out-of-page&steps=1&limit=5", { signal, cache: "no-store" });
    reply(Response.json({ items: [{ ...result, id: "other" }, { ...result, status: "failed" }, { ...result, outputs: [] }] }));
    expect(await libraryItem(id, false, signal)).toBeNull();
  });
  it("distinguishes an unavailable item from an interrupted or malformed response", async () => {
    for (const uploads of [false, true]) {
      reply(Response.json({ items: [] }));
      expect(await libraryItem(id, uploads, signal)).toBeNull();
      reply(Response.json({ error: "unavailable" }, { status: 503 }));
      await expect(libraryItem(id, uploads, signal)).rejects.toThrow("Library unavailable");
      reply(Response.json({ items: null }));
      await expect(libraryItem(id, uploads, signal)).rejects.toThrow("Incomplete Library response");
    }
  });
});
