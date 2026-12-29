import { describe, expect, it } from "vitest";
import { entryLimit, pairError, playable, rankings, readEntries, readMatches, review, roundLimit, type Entry, type Match } from "@/components/arena/records";
import { PERSON_SESSION_PREFIXES } from "@/lib/viewer-storage";
import { contestKey, leaderboardKey } from "@/components/arena/records";

const file = "/api/files/uploads/2026-12-29/sky.png";
const second = "/api/files/outputs/clip-2.jpeg";
const a = "/api/files/uploads/2026-12-29/night.mp4";
const b = "/api/files/outputs/noon.webm";
const winner: Match = { type: "image", first: "Copper", second: "Teal", method: "Text", winner: "first", note: "Cleaner type" };
const tied: Match = { ...winner, first: "copper", winner: "tie", method: "Reference" };
const film: Entry = { title: "The cove", story: "A lost bird flies again.", seconds: 5, source: a, status: "Unseen", review: "" };

describe("private comparisons", () => {
  it("uses viewer-specific, cleared session keys", () => {
    for (const key of [leaderboardKey, contestKey]) expect(PERSON_SESSION_PREFIXES.some(prefix => key.startsWith(prefix))).toBe(true);
  });
  it("plays only the right media type from local uploads and outputs", () => {
    expect(pairError("A", "B", file, second, "image")).toBe("");
    expect(pairError("A", "B", a, b, "video")).toBe("");
    for (const path of [file, "", "blob:video.mp4", "//host/file.mp4", "/api/files/uploads/../x.mp4", a + "?token=x", "/api/files/notlocal/a.mp4"]) {
      expect(playable(path, "video")).toBe(false);
    }
    for (const path of [a, "", "/api/files/uploads/../x.jpg", "https://example.org/scene.jpg"]) expect(playable(path, "image")).toBe(false);
  });
  it("does not compare a source or file to itself", () => {
    expect(pairError(" A ", "a", file, second, "image")).toMatch(/different source/);
    expect(pairError("A", "B", file, file, "image")).toMatch(/different files/);
    expect(pairError("A", "B", file, a, "image")).toMatch(/from this studio/);
    expect(pairError("A", "", file, second, "image")).toMatch(/Name both/);
  });
  it("awards both sides symmetrically and recalculates after removing the most recent vote", () => {
    const ratings = rankings([winner], "image");
    expect(ratings.map(item => [item.name, item.score, item.winRate])).toEqual([["Copper", 1016, 100], ["Teal", 984, 0]]);
    const reversed = rankings([{ ...winner, first: "Teal", second: "Copper", winner: "second" }], "image");
    expect(reversed).toEqual(ratings);
    const rows = [winner, tied];
    expect(rankings(rows, "image")[0]).toMatchObject({ rounds: 2, winRate: 50, ties: 1 });
    expect(rankings(rows, "image", "Text")).toEqual(ratings);
    expect(rankings(rows, "video")).toEqual([]);
    expect(rankings(rows.slice(0, -1), "image")).toEqual(ratings);
  });
  it("keeps video and coded animation separate and handles ordinary source names safely", () => {
    const rows: Match[] = [{ ...winner, first: "constructor", second: "__proto__", type: "motion" }];
    expect(rankings(rows, "motion").map(item => item.score)).toEqual([1016, 984]);
    expect(rankings(rows, "video")).toEqual([]);
  });
  it("rejects corrupt or excessive result logs", () => {
    expect(readMatches([winner, tied])).toEqual([winner, tied]);
    for (const bad of [null, {}, [{ ...winner, second: "copper" }], [{ ...winner, winner: "other" }], Array(roundLimit + 1).fill(winner)]) {
      expect(readMatches(bad)).toBeNull();
    }
  });
});
describe("private film challenge", () => {
  it("rejects duplicate, missing, wrong-kind, incomplete and overlong entries", () => {
    expect(readEntries([film])).toEqual([film]);
    for (const bad of [[film, film], [{ ...film, seconds: 181 }], [{ ...film, seconds: .2 }], [{ ...film, source: file }],
      [{ ...film, title: "  " }], [{ ...film, source: "https://example.org/x.mp4" }], Array(entryLimit + 1).fill(film)]) {
      expect(readEntries(bad)).toBeNull();
    }
  });
  it("preserves notes and returns a former winner to the shortlist", () => {
    const rows: Entry[] = [film, { ...film, title: "Frost", source: b, review: "Chilly!" }];
    const first = review(rows, b, "Winner");
    const second = review(first, a, "Winner");
    expect(second.map(item => item.status)).toEqual(["Winner", "Shortlist"]);
    expect(second[1]?.review).toBe("Chilly!");
    expect(review(first, file, "Winner")).toEqual(first);
    expect(rows[0]?.status).toBe("Unseen");
    expect(readEntries(rows.map(row => ({ ...row, status: "Winner" })))).toBeNull();
  });
});
