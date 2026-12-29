import { describe, expect, it } from "vitest";
import { blankEpisode, boardSnapshot, episodeBoard, previousBoardKey, readEpisode, replaceBoard, scriptText, stories } from "@/components/series-guide/series";
import { STORYBOARD_DRAFT_KEY } from "@/lib/storyboard-draft";

function tab() {
  const items = new Map<string, string>();
  return {
    getItem(key: string) { return items.get(key) ?? null; },
    setItem(key: string, raw: string) { items.set(key, raw); },
    removeItem(key: string) { items.delete(key); },
  };
}
describe("Series story import", () => {
  it.each(stories)("accepts a complete $slug episode and keeps manual scene order", episode => {
    const normalized = readEpisode(episode)!;
    expect(episodeBoard(normalized)).toMatchObject({ mode: "manual", scenes: episode.scenes, aspect: episode.aspect, count: episode.scenes.length });
    expect(scriptText(normalized)).toContain("Scene 2\n" + episode.scenes[1]);
  });
  it("requires at least two valid scenes and a title", () => {
    expect(episodeBoard(blankEpisode())).toBeNull();
    expect(readEpisode({ ...blankEpisode(), scenes: ["one"] })).toBeNull();
    expect(readEpisode({ ...blankEpisode(), scenes: [null, null] })).toBeNull();
    expect(readEpisode({ ...blankEpisode(), aspect: "other" })).toBeNull();
    expect(readEpisode({ ...blankEpisode(), title: "x".repeat(5000) })).toBeNull();
  });
  it("preserves a draft on replacement and can swap it back", () => {
    const area = tab();
    const first = episodeBoard(stories[0]);
    const second = episodeBoard(stories[1]);
    const snapshot = boardSnapshot(area);
    replaceBoard(area, snapshot, first);
    expect(() => replaceBoard(area, snapshot, second)).toThrow(/changed/);
    expect(area.getItem(STORYBOARD_DRAFT_KEY)).toBe(JSON.stringify(first));
    replaceBoard(area, boardSnapshot(area), second);
    expect(area.getItem(previousBoardKey)).toBe(JSON.stringify(first));
    replaceBoard(area, boardSnapshot(area), null);
    expect(area.getItem(previousBoardKey)).toBe(JSON.stringify(second));
    expect(area.getItem(STORYBOARD_DRAFT_KEY)).toBe(JSON.stringify(first));
  });
  it("rejects an unavailable restore, a storage failure and an unreadable existing draft", () => {
    const area = tab();
    expect(() => replaceBoard(area, boardSnapshot(area), null)).toThrow();
    const old = JSON.stringify(episodeBoard(stories[0]));
    area.setItem(STORYBOARD_DRAFT_KEY, old);
    const full = { ...area, setItem(key: string, value: string) {
      if (key === STORYBOARD_DRAFT_KEY) throw new Error("full");
      area.setItem(key, value);
    } };
    expect(() => replaceBoard(full, boardSnapshot(full), episodeBoard(stories[1]))).toThrow("full");
    expect(area.getItem(STORYBOARD_DRAFT_KEY)).toBe(old);
    expect(area.getItem(previousBoardKey)).toBeNull();
    area.setItem(STORYBOARD_DRAFT_KEY, "broken");
    expect(() => boardSnapshot(area)).toThrow();
  });
});
