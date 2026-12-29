import { expect, it } from "vitest";
import { entriesFor } from "@/lib/nav-model";
import { navSearchEntries, searchNav } from "@/lib/nav-search";
import { profileProjects, projectEntries, recentProjects } from "@/lib/profile-projects";

it("includes profile search for the owner and signed-in accounts only", () => {
  for (const kind of ["owner", "account"] as const) {
    const hits = searchNav("profile", navSearchEntries(entriesFor(kind)));
    expect(hits.best[0]?.href).toBe("/profile");
    expect(hits.best[0]?.kind).toBe("page");
  }
  for (const kind of [undefined, "guest"] as const) expect(entriesFor(kind).some(entry => entry.href === "/profile")).toBe(false);
});

it("finds private projects by title and orders the profile by most recent update across studios", () => {
  const item = { id: "private_1", name: "Salt beach", updatedAt: 4, brief: "private note", prompt: "private words" };
  const boards = profileProjects("canvas", { items: [item] });
  const films = profileProjects("cinema", { items: [{ ...item, name: "Night market", updatedAt: 8 }] });
  const combined = recentProjects(boards, films);
  expect(combined.map(p => p.href)).toEqual(["/cinema/private_1", "/canvas/private_1"]);
  const entries = projectEntries(combined);
  expect(new Set(entries.map(row => row.key)).size).toBe(2);
  expect(JSON.stringify(entries)).not.toMatch(/private note|private words/);
  expect(searchNav("Night market", entries).best[0]?.href).toBe("/cinema/private_1");
  expect(searchNav("Salt beach", entries).best[0]?.href).toBe("/canvas/private_1");
});

it("never trusts a project path, remote address or malformed name from a list", () => {
  const invalid = [null, "http://example.invalid", "../../bad", "bad?x", "test#go", "a".repeat(161), ""];
  expect(profileProjects("canvas", { items: invalid.map(id => ({ id, name: "Work", updatedAt: 1 })) })).toEqual([]);
  expect(profileProjects("cinema", { items: [{ id: "safe", name: {}, updatedAt: 1 }] })).toEqual([]);
  expect(() => profileProjects("cinema", { error: true })).toThrow("Project list");
});
