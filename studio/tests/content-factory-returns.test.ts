import { describe, expect, it } from "vitest";
import { sectionOf } from "@/components/empty-state";

describe("returning from a missing series, brand or starter", () => {
  it.each([
    ["/content-factory/missing", "/content-factory", "Back to Content Factory"],
    ["/content-factory/start/unknown", "/content-factory", "Back to Content Factory"],
    ["/ads/expired", "/ads", "Back to Ads"],
    ["/marketing/click-to-ad/start/missing", "/marketing", "Back to Marketing"],
  ])("offers the workspace for %s", (url, href, label) => {
    expect(sectionOf(url)).toMatchObject({ href, label });
  });

  it("does not treat public marketing and campaign pages as missing private records", () => {
    for (const url of ["/marketing-studio", "/ads-studio-intro", "/content-factory-guide"]) {
      expect(sectionOf(url)).toBeUndefined();
    }
  });
});
