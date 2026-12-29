import { expect, it } from "vitest";
import { readBatch, readMultiplier } from "@/components/ads/ad-draft";

it("restores counts and unique choices only for products the current brand still owns", () => {
  const draft = { picks: ["one", "two", "one"], counts: { one: 4, two: 17 }, drawn: true };
  expect(readBatch(draft, [{ id: "one" }])).toEqual({ picks: ["one"], counts: { one: 4 }, drawn: true });
  expect(readBatch({ ...draft, counts: { one: 900 } }, [{ id: "one" }])).toBeNull();
  expect(readBatch({ ...draft, picks: [] }, [{ id: "one" }])?.picks).toEqual([]);
});

const clip = {
  reference: "/api/files/uploads/2026-12-29/clip.mp4", range: { start: 1, end: 7 }, images: ["/api/files/outputs/2026-12-29/frame.png"],
  prompt: "Intro", hookOn: true, hook: "Opening", ctaOn: false, cta: "Close", quality: "720p", versions: 3,
};

it("restores the reference, chosen segment and both writing modes", () => {
  expect(readMultiplier(clip)).toEqual(clip);
  expect(readMultiplier({ ...clip, range: { start: -1, end: 7 } })?.range).toBeNull();
  expect(readMultiplier({ ...clip, range: { start: 0, end: 40 } })?.range).toBeNull();
  expect(readMultiplier({ ...clip, versions: 9 })).toBeNull();
  expect(readMultiplier({ ...clip, quality: "bogus" })).toBeNull();
});

it.each(["blob:temporary", "https://example.org/file.webm", "/api/files/uploads/../file.mp4", "/api/private/clip.mov"])(
  "keeps the text but rejects an unsupported reference %s and discards its cut", (reference) => {
    const draft = readMultiplier({ ...clip, reference, images: ["data:image/png,123"] });
    expect(draft).toEqual({ ...clip, reference: null, range: null, images: [] });
  },
);
