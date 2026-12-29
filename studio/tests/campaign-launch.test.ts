import { describe, expect, it } from "vitest";
import { approaches, campaignHref, campaignTemplate, galleryItems, posters, reels, stories } from "@/components/launch/film-campaign-data";
import { briefPath, readBrief } from "@/components/marketing/brief";
import { FORMATS, TEMPLATE_INDEX } from "@/lib/catalog/marketing";

describe("Campaign introductions", () => {
  it.each([...posters, ...reels])("opens %s without passing a run instruction", id => {
    const link = new URL(campaignHref(id), "https://studio.invalid");
    expect(link.pathname).toBe("/marketing");
    expect([...link.searchParams.entries()]).toEqual([["template", id]]);
    expect(TEMPLATE_INDEX.get(id)).toBe(campaignTemplate(id));
  });
  it("rejects unknown and malformed template identifiers", () => {
    for (const id of ["", "//example.invalid", "mh-orbit-hero&go=1", "unknown"]) expect(() => campaignHref(id)).toThrow();
  });
  it.each(stories)("transfers text from $title to an editable Marketing brief", ({ template, beats }) => {
    const brief = { template, created: 100, photo: "", prompt: beats.join(" ") };
    const link = new URL(briefPath(brief), "https://studio.invalid");
    expect(link.searchParams.get("brief")).toBe("100");
    expect(link.searchParams.has("prompt")).toBe(false);
    expect(link.searchParams.has("go")).toBe(false);
    expect(readBrief(brief, template, "100", true, 100)).toEqual(brief);
    expect(readBrief(brief, template, "100", false, 100)).toBeNull();
    expect(readBrief(brief, template, "100", true, 1800101)).toBeNull();
    expect(FORMATS[campaignTemplate(template).format].kind).toBe("video");
  });
  it.each(approaches)("has real video templates for $title", ({ id }) => {
    const items = galleryItems(id, "", false);
    expect(items.length).toBeGreaterThan(0);
    for (const item of items) {
      expect(item.ownerOnly).toBeFalsy();
      expect(FORMATS[item.format].kind).toBe("video");
      if (id !== "all") expect(item.format).toBe(id);
    }
  });
  it("filters a commercial style by name and handles a missing result", () => {
    expect(galleryItems("all", " Orbit HERO ", false).map(t => t.id)).toEqual(["mh-orbit-hero"]);
    expect(galleryItems("all", "xyz-nomatch-190910", true)).toEqual([]);
  });
});
