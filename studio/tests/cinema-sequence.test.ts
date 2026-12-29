import { strFromU8, unzipSync } from "fflate";
import { afterEach, expect, it, vi } from "vitest";
import { initialDraft } from "@/components/cinema/draft";
import { changedLink, detachTake, moveShot, readSequence, saveShot, sceneEdit, selectTake, sequenceKey, writeSequence } from "@/components/cinema/sequence";
import { exportSequence } from "@/components/cinema/sequence-export";
import type { DirectorSettings } from "@/lib/catalog/cinema";
import type { StudioElement } from "@/lib/catalog/elements";

const dunes = "/api/files/uploads/amber.png";
const sea = "/api/files/uploads/surf.webm";
const star: StudioElement = {
  kind: "character", id: "cast1", name: "Mica", handle: "mica", status: "ready", references: ["/api/files/uploads/actor.png"],
  createdAt: 1, loras: [], description: null,
};
const still = { kind: "image", url: dunes, label: "Sunrise" } as const;
const video = { kind: "video", url: sea, label: "Sea", generationId: "surf" } as const;
const shot = () => saveShot({ ...initialDraft(), prompt: "@mica holding a lantern" }, {}, "open", [star]);

afterEach(() => vi.unstubAllGlobals());

it("saves a deep snapshot, original references, motion and linked identities without ephemeral previews", () => {
  const d = initialDraft();
  d.moves.push("orbit");
  d.exact = { degrees: 210, direction: "ccw", tilt: 5, pulse: 0.25 };
  d.refs.push({ ref: dunes, preview: "blob:studio/volatile", kind: "image", id: "a" });
  d.multiShot = { mode: "manual", shots: [{ prompt: "@Mica crouches", duration: 4 }] };
  const settings: DirectorSettings = { camera: "modern", lighting: { kind: "preset", slug: "practicals" } };
  const saved = saveShot(d, settings, "open", [star]);
  d.refs.length = 0;
  d.exact.degrees = 80;
  settings.camera = "35mm-film";
  settings.lighting = null;
  expect(saved.links[0]).toEqual({ id: star.id, handle: "mica", references: star.references, kind: "character" });
  expect(saved.draft.refs[0].preview).toBe(dunes);
  expect(saved.draft.exact?.degrees).toBe(210);
  expect(saved.settings.camera).toBe("modern");
  expect(saved.settings.lighting).toEqual({ kind: "preset", slug: "practicals" });
  expect(changedLink(saved, [star])).toBeUndefined();
  expect(changedLink(saved, [])).toEqual(saved.links[0]);
  expect(changedLink(saved, [{ ...star, id: "impostor" }])).toEqual(saved.links[0]);
  expect(changedLink(saved, [{ ...star, references: [dunes] }])).toEqual(saved.links[0]);
});

it("keeps alternatives when updating one shot and never loses the original on detach", () => {
  const first = selectTake(shot(), still);
  const alternative = selectTake(first, video);
  const update = saveShot({ ...alternative.draft, prompt: "Sunset" }, { camera: "modern" }, "open", [], alternative);
  expect(update.takes).toEqual([still, video]);
  expect(update.selected).toBe(sea);
  expect(update.id).toBe(first.id);
  expect(first.settings.camera).toBeUndefined();
  expect(first.selected).toBe(dunes);
  expect(selectTake(update, still).takes).toEqual(update.takes);
  expect(detachTake(update)).toMatchObject({ takes: [still], selected: dunes });
  expect(detachTake(first)).toMatchObject({ takes: [], selected: null });
});

it("isolates scene folders and rejects stale writes, invalid data and failed persistence", () => {
  const store = new Map<string, string>();
  const storage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v) } as unknown as Storage;
  const key = sequenceKey("a", "b");
  const other = sequenceKey("a", null);
  const saved = writeSequence(storage, key, null, [shot()]);
  expect(readSequence(storage, key)).toEqual(saved);
  expect(readSequence(storage, other).shots).toEqual([]);
  expect(() => writeSequence(storage, key, null, [])).toThrow(/another tab/);
  store.set(other, "invalid");
  expect(() => readSequence(storage, other)).toThrow();
  storage.setItem = () => { throw Error("Full"); };
  expect(() => writeSequence(storage, key, saved.raw, [])).toThrow(/Make space/);
  expect(readSequence(storage, key)).toEqual(saved);
});

it("rejects incomplete uploads, invalid lighting, missing inputs, external URLs and traversal", () => {
  expect(() => saveShot(initialDraft(), {}, "open", [])).toThrow(/Describe/);
  expect(() => saveShot({ ...initialDraft(), refs: [{ id: "1", kind: "image", ref: "", preview: "blob:123", uploading: true }] }, {}, "open", [])).toThrow(/Wait for/);
  expect(() => saveShot(shot().draft, { lighting: { kind: "custom", lights: [] } }, "open", [])).toThrow(/light/);
  for (const url of ["https://invalid.test/test.png", "/api/files/../status", "/api/files/media?key=foo", "/api/status"])
    expect(() => selectTake(shot(), { ...still, url })).toThrow(/Library/);
});

it("packs clips in scene order using measured video lengths, with the first aspect ratio", async () => {
  const a = selectTake(shot(), still);
  const b = selectTake(shot(), video);
  b.draft.aspect.video = "9:16";
  const shots = [a, b];
  const ordered = moveShot(shots, 1, -1);
  expect(shots).toEqual([a, b]);
  expect(moveShot(ordered, 0, -1)).toEqual([b, a]);
  const doc = await sceneEdit("Episode", ordered, async () => 3.25);
  expect(doc.aspect).toBe("9:16");
  expect(doc.clips.map(({ start, length, assetId }) => [start, length, assetId])).toEqual([[0, 3.25, sea], [3.25, a.draft.duration, dunes]]);
  await expect(sceneEdit("Episode", [a, shot()], async () => 4)).rejects.toThrow(/shot 2/);
  await expect(sceneEdit("Episode", [b], async () => NaN)).rejects.toThrow(/Shot 1/);
});

it("puts original files in numbered ZIP entries and maps the alternative take and shared character", async () => {
  const a = selectTake(selectTake(shot(), video), still);
  const b = selectTake(shot(), { ...video, url: "/api/files/uploads/other.mp4" });
  vi.stubGlobal("fetch", async (url: string) => new Response("original " + url));
  const bytes = await exportSequence("Sunset", [b, a], new AbortController().signal);
  const result = unzipSync(new Uint8Array(await bytes.arrayBuffer()));
  const manifest = JSON.parse(strFromU8(result["scene.json"]));
  expect(manifest.shots.map((s: { path: string }) => s.path)).toEqual(["shots/001.mp4", "shots/002.png"]);
  for (const url of [star.references[0], sea, dunes, b.selected!]) expect(strFromU8(result[manifest.files[url]])).toBe("original " + url);
  expect(Object.keys(result)).toHaveLength(5);
});

it("never offers an incomplete or oversized archive", async () => {
  const list = [selectTake(shot(), still)];
  const signal = new AbortController().signal;
  vi.stubGlobal("fetch", async () => new Response("fake", { status: 404 }));
  await expect(exportSequence("Scene", list, signal)).rejects.toThrow(/Could not open/);
  vi.stubGlobal("fetch", async () => new Response("fake", { headers: { "Content-Length": String(256 * 1024 ** 2 + 1) } }));
  await expect(exportSequence("Scene", list, signal)).rejects.toThrow(/download limit/);
});
