import { describe, expect, it } from "vitest";
import { defaultGame, gameDocument, gameUrl, mechanics, projectError, projectLabel, readGame, safeDestination, startGame } from "@/lib/av/playable";

describe("Playable editor", () => {
  it.each(mechanics)("retains a %s project, bounds the link and excludes private values", game => {
    const project = { ...defaultGame(game), title: "Coral & surf", palette: "Plum" as const };
    const url = new URL(gameUrl({ ...project, end: "Custom", destination: "https://example.org" }), "http://localhost");
    expect(url.pathname).toBe("/playable");
    expect(url.searchParams.has("destination")).toBe(false);
    expect(startGame(url.searchParams)).toEqual(project);
    expect(startGame(new URLSearchParams("game=other"))).toBeNull();
    expect(startGame(new URLSearchParams("game=catch&palette=constructor"))?.palette).toBe("Plum");
    expect(projectLabel(project)).toBe("coral-surf");
    expect(readGame(JSON.stringify(project))).toEqual(project);
    expect(gameDocument(project, "browser")).toContain('"game":"' + game + '"');
  });
  it("exports a single script, no remote assets and no executable title or end text", () => {
    const draft = { ...defaultGame(), title: "</script><script>bad()</script>", end: "<img src=bad>", destination: "https://example.org" };
    const output = gameDocument(draft, "browser");
    expect(output.match(/<script>/g)).toHaveLength(1);
    expect(output.match(/<\/script>/g)).toHaveLength(1);
    expect(output).not.toContain(draft.title);
    expect(output).not.toContain(draft.end);
    expect(output).not.toMatch(/<(?:img|script) [^>]*src=/);
    expect(output).toContain("default-src 'none'");
    expect(output).toContain('"destination":"https://example.org"');
    expect(gameDocument(draft, "preview")).not.toContain(draft.destination);
    expect(gameDocument(draft, "host")).toContain('"target":"host"');
  });
  it("keeps invalid drafts editable but stops bad exports", () => {
    const draft = defaultGame();
    expect(projectError(draft, "browser")).toBeUndefined();
    expect(projectError(draft, "host")).toMatch(/destination/);
    expect(projectError({ ...draft, title: " " }, "browser")).toMatch(/name/);
    expect(projectError({ ...draft, end: "", destination: "https://example.org" }, "browser")).toMatch(/button/);
    expect(() => gameDocument({ ...draft, destination: "http://example.org" }, "browser")).toThrow();
    expect(() => gameDocument(draft, "host")).toThrow();
  });
  it.each(["data:text/plain,bad", "javascript:void(0)", "file:///foo", "//example.org", "http://example.org", "https:foo", "https://guest@example.org"])("refuses an unsafe destination %s", url => {
    expect(safeDestination(url)).toBe(false);
  });
  it.each([
    { game: "other" }, { title: "q".repeat(65) }, { picture: "https://example.org" }, { picture: "data:image/jpeg;base64,SGVsbG8=" },
    { palette: "__proto__" }, { palette: "red" }, { duration: 600 }, { duration: -1 }, { end: {} },
  ])("blocks a malformed project", change => {
    expect(() => readGame(JSON.stringify({ ...defaultGame(), ...change }))).toThrow();
  });
});
