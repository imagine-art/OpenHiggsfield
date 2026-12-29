import { describe, expect, it } from "vitest";
import sharp from "sharp";
import { BOARD_DRAFT_KEY, moveReference, parseBoardDraft } from "@/components/moodboards/board-draft";
import { PERSON_SESSION_PREFIXES } from "@/lib/viewer-storage";
import { tempDir } from "./helpers/temp-dir";

process.env.FUOBE_DATA_DIR = tempDir("studio-references-");
process.env.COMFYUI_URL = "http://127.0.0.1:9";
process.env.FUOBE_DEMO_MODE = "off";
const { saveFile } = await import("@/server/storage");
const { getMoodboard, deleteMoodboard, renameMoodboard } = await import("@/server/moodboards");
const { POST } = await import("@/app/api/moodboards/route");
const { db } = await import("@/server/db");

const png = (width = 320) => sharp({ create: { width, height: 320, channels: 3, background: "#4488bb" } }).png().toBuffer();
const store = (data: Buffer, accountId?: string) => saveFile({ data, contentType: "image/png", source: "upload", accountId }).url;
const save = (images: string[], collages: string[] = [], engine = "open") => POST(new Request("http://localhost/api/moodboards", {
  method: "POST", headers: { "content-type": "application/json" },
  body: JSON.stringify({ name: "A winter sky", images, collages, referencesOnly: true, engine }),
}));
const jobs = () => db().prepare("SELECT COUNT(*) AS n FROM generations").get();

describe("reference boards", () => {
  it("keeps a draft per person and accepts only distinct local Library URLs", () => {
    expect(PERSON_SESSION_PREFIXES.some((prefix) => BOARD_DRAFT_KEY.startsWith(prefix))).toBe(true);
    const urls = ["/api/files/uploads/2026-12-29/ab_CD-12.png", "/api/files/outputs/2026-12-28/abc7.jpeg"];
    expect(parseBoardDraft({ name: "Night", ordered: true, images: [...urls, urls[0], "/api/files/uploads/../secrets", "https://localhost/test", 8, "blob:work"], engine: "cloud" })).toEqual({ name: "Night", images: urls, ordered: true });
    expect(parseBoardDraft({ name: "", images: ["blob:work"] })).toBeNull();
    expect(parseBoardDraft({ name: "a".repeat(101), ordered: "yes" })).toEqual({ name: "a".repeat(100), ordered: false, images: [] });
  });

  it("moves one reference and keeps all others in order", () => {
    const before = ["a", "b", "c", "d"];
    expect(moveReference(before, 2, 0)).toEqual(["c", "a", "b", "d"]);
    expect(moveReference(before, 0, 3)).toEqual(["b", "c", "d", "a"]);
    expect(moveReference(before, 0, 4)).toBe(before);
    expect(moveReference(before, -1, 2)).toBe(before);
    expect(before).toEqual(["a", "b", "c", "d"]);
  });

  it.each(["open", "cloud"])("saves and reopens %s references without a model, style ID or training", async (engine) => {
    const data = await png();
    const images = Array.from({ length: 6 }, () => store(data));
    const collages = [store(data), store(data)];
    const before = jobs();
    const response = await save(images, collages, engine);
    expect(response.status).toBe(201);
    const m = await response.json();
    expect(m).toMatchObject({ images, collages, status: "complete", cover: images[0], refs: images, generationId: null, lora: null, styleId: null });
    expect(getMoodboard(m.id)).toEqual(m);
    expect(renameMoodboard(m.id, "Blue hour").name).toBe("Blue hour");
    expect(deleteMoodboard(m.id)).toBe(true);
    expect(getMoodboard(m.id)).toBeNull();
    expect(jobs()).toEqual(before);
  });

  it("rejects missing files, undersized images, duplicate-only groups and another account's images or collages", async () => {
    const data = await png();
    const images = Array.from({ length: 5 }, () => store(data));
    const other = store(data, "someone-else");
    const before = jobs();
    for (const refs of [images.slice(0, 4), Array(5).fill(images[0]), [...images, other], [...images, store(await png(255))], [...images, "/api/files/uploads/missing.png"], [...images, "https://localhost/unsafe"]]) {
      expect((await save(refs)).status).toBe(400);
    }
    expect((await save(images, [other])).status).toBe(400);
    expect(jobs()).toEqual(before);
  });
});
