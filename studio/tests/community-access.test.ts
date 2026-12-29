import sharp from "sharp";
import { afterEach, describe, expect, it, vi } from "vitest";
import { accountMayChange, accountOwnRead, guestRead, ownerOnly } from "@/lib/guest-access";
import { mediaPath, remixLink, type CommunityFeed } from "@/lib/community";
import type { RequestViewer } from "@/server/auth";
import { tempDir } from "./helpers/temp-dir";

vi.mock("next/server", async (load) => ({ ...(await load<typeof import("next/server")>()), connection: async () => {} }));
process.env.FUOBE_DATA_DIR = tempDir("fuobe-community-");
process.env.COMFYUI_URL = "http://127.0.0.1:9";

const { saveFile } = await import("@/server/storage");
const { db } = await import("@/server/db");
const { addProject, removeProject, communityFeed, communityMedia } = await import("@/server/community");
const { recordLocalGeneration } = await import("@/server/generations");
const { createShare } = await import("@/server/shares");
const { trashGenerations } = await import("@/server/library");
const routes = await import("@/app/api/community/route");
const media = await import("@/app/api/community/media/[id]/route");

const owner: RequestViewer = { kind: "owner" };
const member: RequestViewer = { kind: "account", account: { id: "member", email: "member@example.invalid", hash: "", createdAt: 0 } };
const guest: RequestViewer = { kind: "guest" };
const listing = { title: "Inlet", creator: "Finches", genre: "Design", description: "Small waves", permission: "view", rights: true, audience: "studio-members" };
const data = await sharp({ create: { width: 12, height: 10, channels: 3, background: "#0088ff" } }).withXmp("<xmp>Secret-words</xmp>").jpeg().toBuffer();
function picture(options: Partial<Omit<Parameters<typeof saveFile>[0], "data">> = {}) {
  return saveFile({ source: "upload", name: "private.jpg", contentType: "image/jpeg", data, ...options });
}
function generation() {
  const asset = picture({ source: "generation" });
  const gen = recordLocalGeneration({
    feature: "grade", modelId: "local-color-grade", op: "grade", prompt: "Original private instruction",
    inputs: { images: [] }, output: { url: asset.url, kind: "image", contentType: "image/jpeg" },
  });
  db().prepare("UPDATE assets SET generation_id=? WHERE id=?").run(gen.id, asset.id);
  return { asset, gen };
}
const req = (range?: string) => new Request("http://localhost/api/community", { headers: range ? { range } : {} });
const feed = async (viewer: RequestViewer): Promise<CommunityFeed> => communityFeed(viewer).json();
async function add(assetId: string, options: Record<string, unknown> = {}) {
  const res = await addProject(owner, { ...listing, assetId, ...options });
  expect(res.status).toBe(201);
  return (await res.json()).id as string;
}

describe("Community access", () => {
  afterEach(async () => {
    const mine = await feed(owner);
    for (const { id } of [...mine.projects, ...mine.unavailable ?? []]) removeProject(owner, { id });
  });
  it("keeps guest reads closed and only opens member reads on two exact routes", () => {
    const file = mediaPath("vz3s92bxCL495w-_");
    for (const p of ["/api/community", file]) {
      expect(guestRead(p)).toEqual({ kind: "closed" });
      expect(accountOwnRead(p)).toBe(true);
      expect(ownerOnly("GET", p)).toBe(false);
    }
    for (const method of ["POST", "DELETE"]) {
      expect(accountMayChange(method, "/api/community", "")).toBe(false);
      expect(ownerOnly(method, "/api/community")).toBe(true);
    }
    for (const p of [file + "/file", file + "x", file.slice(0, -1), "/api/community/assets", "/api/community/media/../private"]) {
      expect(accountOwnRead(p)).toBe(false);
    }
  });

  it("does not list any existing files, generations, or token-only shares", async () => {
    picture();
    const { gen } = generation();
    createShare({ kind: "result", targetId: gen.id, showPrompts: true });
    expect(await feed(owner)).toEqual({ projects: [] });
    expect(await feed(member)).toEqual({ projects: [] });
    expect(communityFeed(guest).status).toBe(404);
  });

  it("requires the owner, the exact audience and explicit rights at submission", async () => {
    const assetId = picture().id;
    for (const viewer of [member, guest]) {
      expect((await addProject(viewer, { ...listing, assetId })).status).toBe(403);
      expect(removeProject(viewer, { id: "x".repeat(16) }).status).toBe(403);
    }
    for (const change of [{ rights: undefined }, { rights: false }, { title: " " }, { creator: "credit/path" }, { audience: "anyone" }, { permission: "prompt" }, { prompt: "secret" }, { asset: "other" }]) {
      expect((await addProject(owner, { ...listing, assetId, ...change })).status).toBe(400);
    }
  });

  it("rejects other accounts, tool scratch files, unknown files and active formats", async () => {
    for (const assetId of [picture({ accountId: "member" }).id, picture({ source: "derived" }).id, picture({ contentType: "image/svg+xml" }).id, "absent"]) {
      expect((await addProject(owner, { ...listing, assetId })).status).toBe(400);
    }
  });

  it("serves only the approved file with metadata removed and byte ranges preserved", async () => {
    const { asset, gen } = generation();
    const id = await add(asset.id);
    const item = (await feed(member)).projects.find((p) => p.id === id)!;
    expect(item).toEqual({ id, createdAt: expect.any(Number), title: "Inlet", creator: "Finches", description: "Small waves", permission: "view", genre: "Design", kind: "image" });
    expect(remixLink({ ...item, prompt: "cannot override" })).toBeNull();
    for (const hidden of [asset.id, gen.id, "private.jpg", "Original private instruction"]) expect(JSON.stringify(item)).not.toContain(hidden);
    expect((await communityMedia(guest, req(), id)).status).toBe(404);
    expect((await communityMedia(member, req(), asset.id)).status).toBe(404);
    const res = await communityMedia(member, req(), id);
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toContain("no-store");
    expect(res.headers.get("cross-origin-resource-policy")).toBe("same-origin");
    const file = Buffer.from(await res.arrayBuffer());
    expect(data.includes("Secret-words")).toBe(true);
    expect(file.includes("Secret-words")).toBe(false);
    expect((await sharp(file).metadata()).width).toBe(12);
    const part = await communityMedia(member, req("bytes=1-12"), id);
    expect(part.status).toBe(206);
    expect(Buffer.from(await part.arrayBuffer())).toEqual(file.subarray(1, 13));
    expect((await addProject(owner, { ...listing, assetId: asset.id })).status).toBe(409);
    expect(removeProject(member, { id }).status).toBe(403);
    expect(removeProject(owner, { id }).ok).toBe(true);
    expect((await communityMedia(member, req(), id)).status).toBe(404);
    expect((await feed(member)).projects).toEqual([]);
  });

  it("remixes only separately supplied words and withdraws files on hold, replacement or trash", async () => {
    for (const state of ["held", "replaced", "trash", "transferred"]) {
      const { asset, gen } = generation();
      const id = await add(asset.id, { permission: "prompt", prompt: " Bright & blue " });
      const item = (await feed(member)).projects.find((p) => p.id === id)!;
      expect(remixLink(item)).toBe("/image?prompt=Bright+%26+blue");
      expect(remixLink({ ...item, kind: "video" })).toBe("/video?prompt=Bright+%26+blue");
      if (state === "held") db().prepare("UPDATE assets SET held=1 WHERE id=?").run(asset.id);
      if (state === "transferred") db().prepare("UPDATE assets SET account_id='someone' WHERE id=?").run(asset.id);
      if (state === "replaced") db().prepare("UPDATE community_projects SET modified=0 WHERE id=?").run(id);
      if (state === "trash") trashGenerations([gen.id]);
      expect((await communityMedia(member, req(), id)).status).toBe(404);
      expect(await feed(member)).toEqual({ projects: [] });
      expect((await feed(owner)).unavailable).toContainEqual({ title: "Inlet", id });
      expect(removeProject(owner, { id }).ok).toBe(true);
    }
  });

  it("uses real upload, read and removal routes on a private local install", async () => {
    const assetId = picture().id;
    const send = (method: string, body: unknown) => new Request(req(), { method, body: JSON.stringify(body) });
    const added = await routes.POST(send("POST", { ...listing, assetId }));
    expect(added.status).toBe(201);
    const { id } = await added.json();
    expect((await (await routes.GET(req())).json()).projects[0].id).toBe(id);
    const file = await media.GET(req(), { params: Promise.resolve({ id }) });
    expect(file.status).toBe(200);
    await file.arrayBuffer();
    expect((await routes.DELETE(send("DELETE", { id }))).ok).toBe(true);
    expect((await media.GET(req(), { params: Promise.resolve({ id }) })).status).toBe(404);
  });
});
