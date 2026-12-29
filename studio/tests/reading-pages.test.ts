import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import Privacy from "@/app/(studio)/privacy/page";
import Terms from "@/app/(studio)/terms/page";

vi.mock("@/components/phone-bar", () => ({ PhoneBar: () => null }));

for (const [title, Page, other] of [["Privacy", Privacy, "terms"], ["Terms", Terms, "privacy"]] as const) {
  it(title + " offers a complete phone and desktop contents list linked to the same sections", () => {
    const html = renderToStaticMarkup(createElement(Page));
    expect(html).toMatch(new RegExp("<h1[^>]*>" + title + "</h1>"));
    const sections = Array.from(html.matchAll(/<section id="([^"]+)"/g), match => match[1]);
    expect(sections.length).toBeGreaterThanOrEqual(5);
    expect(new Set(sections).size).toBe(sections.length);
    for (const id of sections) {
      expect(id).toMatch(/^[a-z0-9-]+$/);
      expect(html.split('href="#' + id + '"')).toHaveLength(3);
    }
    expect(html).toContain('href="/' + other + '"');
    expect(html).toContain('href="/settings/licences"');
  });
}
