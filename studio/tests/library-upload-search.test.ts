import { beforeAll, describe, expect, it, vi } from "vitest";
import { tempDir } from "./helpers/temp-dir";

vi.mock("next/server", async (original) => ({ ...(await original<typeof import("next/server")>()), connection: async () => {} }));

process.env.FUOBE_DATA_DIR = tempDir("fuobe-upload-search-");
const { db } = await import("@/server/db");
const { saveFile, listAssets } = await import("@/server/storage");
const { GET } = await import("@/app/api/assets/route");
const upload = (name: string, accountId?: string) => saveFile({
  name, accountId, data: Buffer.from(name), contentType: "text/plain", source: "upload",
});
const oldest = upload("Étoile_50%.txt");
const other = upload("Étoile_50%.txt", "second-library");
const records = async (filters: Record<string, string>) => {
  const response = await GET(new Request("http://localhost/api/assets?" + new URLSearchParams({ source: "upload", ...filters })));
  expect(response.status).toBe(200);
  return (await response.json() as { items: { id: string }[] }).items.map((a) => a.id);
};

beforeAll(() => {
  for (let i = 0; i < 105; i++) upload("lamp" + i + ".txt");
  db().prepare("UPDATE assets SET created_at = CASE WHEN id = ? THEN 10 ELSE 20 END").run(oldest.id);
});

describe("Library upload search", () => {
  it("finds an upload older than a full page, including composed and decomposed names", async () => {
    const first = await records({ limit: "100" });
    expect(first).toHaveLength(100);
    expect(first).not.toContain(oldest.id);
    for (const q of ["ÉTOILE", "e\u0301toile", " 50% ", "%", "_"]) {
      expect(await records({ q, limit: "1" })).toEqual([oldest.id]);
    }
    expect(await records({ q: "_50_", limit: "2" })).toEqual([]);
  });
  it("looks up an upload by exact id only within its own library", async () => {
    expect(await records({ id: oldest.id })).toEqual([oldest.id]);
    expect(await records({ id: other.id })).toEqual([]);
    expect(await records({ id: "", limit: "1" })).toEqual([]);
    expect(await records({ id: oldest.id, q: "lamp" })).toEqual([]);
    expect(await records({ id: oldest.id, kind: "image" })).toEqual([]);
    expect(listAssets({ source: "upload", nameQuery: "ÉTOILE", accountId: "second-library" }).map((a) => a.id)).toEqual([other.id]);
    expect(listAssets({ source: "upload", id: oldest.id, accountId: "second-library" })).toEqual([]);
  });
  it("combines literal search with cursor paging on uploads sharing a timestamp", async () => {
    const first = await records({ q: "LAmp", limit: "100" });
    const next = await records({ q: "LAmp", limit: "100", before: "20:" + first.at(-1) });
    expect(first).toHaveLength(100);
    expect(next).toHaveLength(5);
    expect(new Set([...first, ...next]).size).toBe(105);
  });
});
