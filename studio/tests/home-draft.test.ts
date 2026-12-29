import { expect, it } from "vitest";
import { HOME_DRAFT, parseHomeDraft, resetHomeDraft } from "@/lib/home-draft";
import { PERSON_SESSION_PREFIXES } from "@/lib/viewer-storage";
import { filesKey } from "@/lib/studio-memory";

it.each(["image", "video", "edit", "live"])("keeps %s writing without a request, URL, files or approval", mode => {
  const draft = { mode, prompt: "Soft rain over a lake" };
  expect(parseHomeDraft({ ...draft, prefer: "fal", paidApproval: "unused", upload: "x", href: "https://example.invalid" })).toEqual(draft);
});

it("rejects malformed or stale modes and preserves an empty video prompt", () => {
  for (const value of [null, [], { mode: "video", prompt: 1 }, { mode: 3, prompt: "" }, { mode: "admin", prompt: "" }, { mode: "edit", prompt: "a".repeat(100001) }]) {
    expect(parseHomeDraft(value)).toBeNull();
  }
  expect(parseHomeDraft({ mode: "video", prompt: "" })).toEqual({ mode: "video", prompt: "" });
});

it("new creation removes only the home draft and attachments. A change of viewer clears all of these keys", () => {
  const removed = new Set<string>();
  resetHomeDraft(key => removed.add(key));
  expect(removed.has(HOME_DRAFT)).toBe(true);
  expect(removed.has("fuobe:draft:/")).toBe(true);
  for (const feature of ["image", "video", "edit"]) {
    expect(removed.has(filesKey("/", feature))).toBe(true);
    expect(removed.has(filesKey("/" + feature, feature))).toBe(false);
    expect(removed.has("fuobe:draft:/" + feature)).toBe(false);
  }
  for (const key of removed) expect(PERSON_SESSION_PREFIXES.some(prefix => key.startsWith(prefix))).toBe(true);
});
