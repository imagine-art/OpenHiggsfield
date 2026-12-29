import { expect, it, vi } from "vitest";
import { addClip, newEdit, setTransition, type Edit } from "@/components/editor/edit";
import { accountProjectRoute } from "@/lib/guest-access";
import { tempDir } from "./helpers/temp-dir";

process.env.FUOBE_DATA_DIR = tempDir("editor-storage-");
vi.mock("next/server", async (original) => ({ ...(await original<typeof import("next/server")>()), connection: async () => {} }));
vi.mock("@/server/auth", async (original) => ({
  ...(await original<typeof import("@/server/auth")>()),
  requestViewer(req: Request) {
    const id = req.headers.get("test-viewer");
    return id === "guest" || id === "owner" ? { kind: id } : { kind: "account", account: { id } };
  },
}));
const collection = await import("@/app/api/edits/route");
const item = await import("@/app/api/edits/[id]/route");
const { saveFile, deleteAsset } = await import("@/server/storage");
const { assetInUse } = await import("@/server/generations");
const { ACCOUNT_PROJECT_LIMITS } = await import("@/server/account-projects");
const { purgeAccount } = await import("@/server/account-sweep");

const request = (viewer: string, body?: unknown) =>
  new Request("http://localhost/api/edits", { headers: { "test-viewer": viewer }, method: body ? "POST" : "GET", body: JSON.stringify(body) });
const context = (id: string) => ({ params: Promise.resolve({ id }) });
const create = (viewer: string, doc: Edit) => collection.POST(request(viewer, { doc }));
const list = async (viewer: string) => (await (await collection.GET(request(viewer))).json()).items;
const upload = (accountId?: string) => saveFile({ data: Buffer.from("test"), contentType: "image/png", source: "upload", accountId });
const picture = (assetId: string) => ({ assetId, name: "Photo", kind: "image" as const, full: 60, length: 3 });

it("round trips the timeline, lists cards, duplicates and undoes deletion without deleting files", async () => {
  const file = upload();
  const clip = picture(file.url);
  const doc = setTransition(addClip(addClip(newEdit("Cut"), clip), clip), 0, "fade");
  doc.captions = [{ id: "a", text: "Line", start: 1, length: 2 }];
  doc.captionStyle = "yellow";
  const res = await create("owner", doc);
  expect(res.status).toBe(201);
  const card = await res.json();
  expect(card).toMatchObject({ cover: file.url, name: "Cut", revision: 1, updatedAt: expect.any(Number) });
  expect(await list("owner")).toEqual([card]);
  expect(card).not.toHaveProperty("doc");
  expect(assetInUse(file.id)).toBe(true);
  const ctx = context(card.id);
  expect(await (await item.GET(request("owner"), ctx)).json()).toEqual({ ...card, doc });
  const copy = await collection.POST(request("owner", { duplicate: card.id }));
  expect((await copy.json()).id).not.toBe(card.id);
  const deleted = await item.DELETE(request("owner", card), ctx);
  expect((await item.GET(request("owner"), ctx)).status).toBe(404);
  const { revision } = await deleted.json();
  expect((await item.PATCH(request("b", { revision, restore: true }), ctx)).status).toBe(404);
  expect((await item.PATCH(request("owner", { revision, restore: true }), ctx)).status).toBe(200);
  expect(await (await item.GET(request("owner"), ctx)).json()).toMatchObject({ id: card.id, doc, revision: 3 });
  expect((await item.PATCH(request("owner", { revision: 1, name: "Stale" }), ctx)).status).toBe(409);
  expect(await list("owner")).toHaveLength(2);
});

it("isolates lists, reads, changes, deletes and Library references by viewer", async () => {
  const file = upload("a");
  const doc = addClip(newEdit(), picture(file.url));
  const card = await (await create("a", doc)).json();
  expect(assetInUse(file.id)).toBe(true);
  expect(accountProjectRoute("/api/edits")).toBe(true);
  expect(accountProjectRoute("/api/edits/" + card.id)).toBe(true);
  const ctx = context(card.id);
  for (const viewer of ["b", "owner"]) {
    expect((await list(viewer)).some((e: { id: string }) => e.id === card.id)).toBe(false);
    expect((await item.GET(request(viewer), ctx)).status).toBe(404);
    expect((await item.PATCH(request(viewer, { revision: 1, name: "Other" }), ctx)).status).toBe(404);
    expect((await item.DELETE(request(viewer, card), ctx)).status).toBe(404);
    expect((await create(viewer, doc)).status).toBe(422);
    expect((await collection.POST(request(viewer, { duplicate: card.id }))).status).toBe(404);
  }
  expect((await create("guest", doc)).status).toBe(401);
  expect((await collection.GET(request("guest"))).status).toBe(401);
  expect((await create("a", addClip(newEdit(), picture(upload().url)))).status).toBe(422);
  deleteAsset(file.id);
  const reopened = await item.GET(request("a"), ctx);
  expect(await reopened.json()).toMatchObject({ doc, missing: [file.url] });
  expect((await item.PATCH(request("a", { revision: 1, doc: { ...doc, aspect: "1:1" } }), ctx)).status).toBe(200);
  await purgeAccount("a");
  expect(await list("a")).toEqual([]);
});

it("rejects stale saves, renames and deletes even within one millisecond", async () => {
  const time = vi.spyOn(Date, "now").mockReturnValue(123456789);
  try {
    const first = await (await create("tabs", newEdit())).json();
    const ctx = context(first.id);
    const save = (body: object) => item.PATCH(request("tabs", body), ctx);
    const changed = await save({ revision: 1, doc: newEdit("First tab") });
    expect(await changed.json()).toMatchObject({ revision: 2 });
    expect((await save({ revision: 1, name: "Second tab" })).status).toBe(409);
    expect((await save({ revision: 1, doc: newEdit() })).status).toBe(409);
    expect((await item.DELETE(request("tabs", first), ctx)).status).toBe(409);
    expect((await save({ doc: newEdit() })).status).toBe(400);
    expect((await list("tabs"))[0].name).toBe("First tab");
    expect((await save({ revision: 2, name: "Renamed" })).status).toBe(200);
    expect((await (await item.GET(request("tabs"), ctx)).json()).doc.name).toBe("Renamed");
  } finally {
    time.mockRestore();
  }
});

it("keeps only the last deletion for ten minutes and releases its Library files", async () => {
  const clock = vi.spyOn(Date, "now").mockReturnValue(10000);
  try {
    const file = upload("undo");
    const doc = addClip(newEdit(), picture(file.url));
    const first = await (await create("undo", doc)).json();
    const second = await (await create("undo", newEdit())).json();
    await item.DELETE(request("undo", first), context(first.id));
    expect(assetInUse(file.id)).toBe(false);
    await item.DELETE(request("undo", second), context(second.id));
    const restore = (id: string) => item.PATCH(request("undo", { revision: 2, restore: true }), context(id));
    expect((await restore(first.id)).status).toBe(404);
    expect((await (await collection.GET(request("undo"))).json()).removed.id).toBe(second.id);
    clock.mockReturnValue(610001);
    expect((await restore(second.id)).status).toBe(404);
  } finally {
    clock.mockRestore();
  }
});

it("bounds edits and rejects temporary or external URLs", async () => {
  for (const url of ["blob:temporary", "https://example.com/a", "/api/files/../status"]) {
    expect((await create("limits", addClip(newEdit(), picture(url)))).status).toBe(400);
  }
  expect((await create("limits", newEdit("x".repeat(ACCOUNT_PROJECT_LIMITS.bytes)))).status).toBe(413);
  for (let i = 0; i < ACCOUNT_PROJECT_LIMITS.projects; i++) expect((await create("limits", newEdit())).status).toBe(201);
  expect((await create("limits", newEdit())).status).toBe(409);
});
