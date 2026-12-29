import { describe, expect, it } from "vitest";
import { BRIEF_LENGTH, briefPath, readBrief } from "@/components/marketing/brief";
const brief = { created: 995, template: "ps-sunlit-plinth", photo: "/api/files/uploads/2026-12-29/23.png", prompt: "A morning lamp" };
const parse = (raw: unknown, own = true, now = 1000) => readBrief(raw, brief.template, "995", own, now);

describe("marketing template handoff", () => {
  it("uses a public template id and a tab marker, with the words and photo outside the URL", () => {
    expect(briefPath(brief)).toBe("/marketing?template=ps-sunlit-plinth&brief=995");
    expect(briefPath({ ...brief, photo: "", prompt: "" })).toBe("/marketing?template=ps-sunlit-plinth");
    expect(parse(brief)).toEqual(brief);
    expect(parse({ ...brief, extra: "bad" })).toEqual(brief);
  });
  it("requires an owner, recent timestamp, same marker and the original template", () => {
    expect(parse(brief, false)).toBeNull();
    expect(parse(brief, true, 400)).toBeNull();
    expect(parse(brief, true, 1_900_000)).toBeNull();
    expect(parse({ ...brief, created: 994 })).toBeNull();
    expect(parse({ ...brief, template: "mh-orbit-hero" })).toBeNull();
    expect(readBrief({ ...brief, template: "gone" }, "gone", "995", true, 1000)).toBeNull();
  });
  it("refuses unsupported files, excessive text, and missing or broken records", () => {
    for (const photo of ["https://example.com/img.png", "/api/files/outputs/../x.png", "/api/files/uploads/thing.mp4", "data:image/png,abc", 14]) {
      expect(parse({ ...brief, photo })).toBeNull();
    }
    expect(parse({ ...brief, prompt: "a".repeat(BRIEF_LENGTH + 1) })).toBeNull();
    expect(parse({})).toBeNull();
    expect(parse(null)).toBeNull();
  });
});
