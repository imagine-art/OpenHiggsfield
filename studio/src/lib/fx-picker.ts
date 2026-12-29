import type { AreaShowcaseSection } from "@/lib/area-showcase";

export interface FxChoice {
  id: string;
  label: string;
  href: string;
  group: string;
  keywords: string;
  owner: boolean;
}

/** Build the search index from the same resolved destinations as the sections, including app shortcuts. */
export function fxChoices(sections: AreaShowcaseSection[]): FxChoice[] {
  const choices = new Map<string, FxChoice>();
  for (const section of sections) {
    for (const tool of [...section.cards, ...section.pills, ...section.ownerPills]) {
      const owner = section.ownerPills.some(item => item === tool);
      const previous = choices.get(tool.href);
      const line = "line" in tool ? tool.line : "";
      const keywords = [tool.label, section.title, line, tool.id.replaceAll("-", " ")].join(" ").toLowerCase();
      if (!previous || (previous.owner && !owner)) {
        choices.set(tool.href, { id: tool.id, label: tool.label, href: tool.href, group: section.title, keywords, owner });
      } else if (previous.owner === owner) {
        previous.keywords += " " + keywords;
      }
    }
  }
  return [...choices.values()];
}

/** Keep pinned destinations in the order chosen. Hidden or retired destinations never create links. */
export function fxMatches(choices: FxChoice[], raw: string, pinned: string[], owner: boolean): FxChoice[] {
  const visible = choices.filter(tool => !tool.owner || owner);
  const text = raw.trim().toLowerCase();
  if (!text) {
    const index = new Map(visible.map(tool => [tool.id, tool]));
    return [...new Set(pinned)].flatMap(id => index.get(id) ?? []);
  }
  const terms = text.split(/\s+/);
  const score = (label: string) => label === text ? 2 : label.startsWith(text) ? 1 : 0;
  return visible.filter(tool => terms.every(word => tool.keywords.includes(word)))
    .sort((a, b) => score(b.label.toLowerCase()) - score(a.label.toLowerCase()));
}
