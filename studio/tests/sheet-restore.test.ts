import { describe, expect, it } from "vitest";
import { parseCharacterSheetDraft } from "@/lib/character-sheet-draft";
import { SHEET_MAX_REFS } from "@/lib/catalog/packs";

describe("Character Sheet references", () => {
  it("restores only unique local file references in the original order", () => {
    const urls = Array.from({length: 7}, (_, i) => "/api/files/uploads/sheet-" + i + ".png");
    const refs = [null, "https://example.org/remote.png", "blob:local", 33, "/api/files/a?b", "/api/files/../notes", urls[0], ...urls];
    expect(parseCharacterSheetDraft({mode:"reference",refs}, [], {})?.refs).toEqual(urls.slice(0, SHEET_MAX_REFS));
    expect(parseCharacterSheetDraft({refs:["blob:gone"]}, [], {})).toBeNull();
  });
  it("recovers the description independently from a malformed file list", () => {
    expect(parseCharacterSheetDraft({mode:"describe",brief:"Rainy day",refs:"invalid"}, [], {})).toMatchObject({brief:"Rainy day",refs:[]});
  });
});
