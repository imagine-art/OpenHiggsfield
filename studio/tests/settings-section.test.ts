import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { SettingsSection } from "@/components/settings-section";

it("explains an inactive group once and leaves the fields legible for setup", () => {
  const inactive = "Not used in Open source only mode";
  const common = { id: "cloud", title: "Cloud providers", description: "Set your preferred provider.", inactive, children: "Ready for setup" };
  for (const summary of [{ text: inactive }, { text: "Still disconnected" }]) {
    const html = renderToStaticMarkup(createElement(SettingsSection, { ...common, summary }));
    expect(html.split(inactive)).toHaveLength(2);
    expect(html).toContain("Ready for setup");
    expect(html).not.toContain("opacity-55");
  }
});
