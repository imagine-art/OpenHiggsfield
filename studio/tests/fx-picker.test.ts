import { describe, expect, it, vi } from "vitest";
import { fxChoices, fxMatches } from "@/lib/fx-picker";

vi.mock("next/cache", () => ({ cacheLife: () => {} }));
const { fxShowcase } = await import("@/lib/area-showcase");

describe("FX search and saved tools", () => {
  it("indexes every visible destination once, including tools stored as apps", async () => {
    const { sections, count } = await fxShowcase();
    const choices = fxChoices(sections);
    const visible = choices.filter(tool => !tool.owner);
    expect(visible).toHaveLength(count);
    expect(new Set(visible.map(tool => tool.id))).toHaveLength(count);
    for (const tool of visible) {
      expect(fxMatches(choices, tool.label, [], false).map(item => item.href)).toContain(tool.href);
      expect(tool.href).toMatch(/^\/(?!\/)/);
    }
    expect(fxMatches(choices, "motion control", [], false)[0]?.href).toBe("/motion-control");
    expect(fxMatches(choices, "face swap", [], false).some(item => item.href.startsWith("/apps/"))).toBe(true);
    expect(fxMatches(choices, "NO-MATCH".repeat(25), [], true)).toHaveLength(0);
  });

  it("keeps owner-only entries out of signed-out shortcuts, including restored saved ids", async () => {
    const { sections } = await fxShowcase();
    const secret = { id: "only-owner", href: "/some-owner-action", label: "Private tool", icon: "Lock" };
    const choices = fxChoices([{ ...sections[0], ownerPills: [secret] }]);
    expect(fxMatches(choices, "private", [], false)).toEqual([]);
    expect(fxMatches(choices, "private", [], true)).toMatchObject([secret].map(({ id }) => ({ id })));
    const saved = ["retired", secret.id, "motion-control", "motion-control"];
    expect(fxMatches(choices, "  ", saved, false).map(tool => tool.id)).toEqual(["motion-control"]);
    expect(fxMatches(choices, "", saved, true).map(tool => tool.id)).toEqual([secret.id, "motion-control"]);
  });
});
