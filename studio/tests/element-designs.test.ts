import { describe, expect, it } from "vitest";
import { ELEMENT_DESIGNS, designLink, elementDesign } from "@/lib/element-designs";
import { elementBlocker } from "@/lib/element-list";
import { unknownStarterPage } from "@/lib/record-pages";
import { coverArt } from "@/lib/cover-art";

describe("description designs", () => {
  it("prepares a real, editable draft for each visual type without external files", () => {
    expect(new Set(ELEMENT_DESIGNS.map(d => d.kind))).toEqual(new Set(["character","prop","style","location"]));
    for (const d of ELEMENT_DESIGNS) {
      const address = new URL(designLink(d), "http://localhost/");
      expect(address.pathname).toBe("/elements");
      expect(unknownStarterPage("/elements/start/"+d.id)).toBe(false);
      expect(unknownStarterPage("/cinema/start/"+d.id)).toBe(true);
      expect(elementDesign(address.searchParams.get("design"))).toBe(d);
      expect(address.searchParams.get("kind")).toBe(d.kind);
      expect(address.searchParams.get("new")).toBe("1");
      expect(d.name.length).toBeLessThanOrEqual(60);
      expect(d.description.length).toBeLessThanOrEqual(500);
      expect(elementBlocker({ name: d.name, refs: 0, description: d.description, uploading: false })).toBeNull();
      expect(coverArt(d.art + ".svg")).toContain("<svg");
    }
  });
  it("only recognizes defined designs", () => {
    for (const id of [undefined, null, "constructor", "Night courier", "../../secrets", "elements.amara"]) {
      expect(elementDesign(id)).toBeUndefined();
    }
  });
});
