import { APP_DESTINATIONS } from "./app-destinations";
import { ASSIST_PROMPT_MAX, SKILL_NAME_RE, type SkillSummary } from "./assist";

export const markets = ["apps", "games", "skills"] as const;
export type AgentMarket = typeof markets[number];
export type AgentEntry = { name: string; detail: string; group: string; href: string; secondary?: string };

export function agentEntries(section: AgentMarket, skills: SkillSummary[] = []): AgentEntry[] {
  if (section === "apps") return APP_DESTINATIONS.map(app => ({
    name: app.title, detail: app.intro, group: app.input, href: "/apps/" + app.slug,
  }));
  if (section === "games") return [
    { name: "Find the pairs", detail: "Place a photo on the back of a matching game and choose a palette.", group: "Memory", href: "/playable?game=pairs" },
    { name: "Catch the light", detail: "Race the clock to catch the moving target. Give it your own look.", group: "Arcade", href: "/playable?game=catch" },
  ];
  return skills.filter(s => s.enabled && SKILL_NAME_RE.test(s.name)).map(s => ({
    name: s.title, group: s.recipe ? "Recipe" : "Skill", detail: s.description,
    href: "/chat/skills?skill=" + s.name,
    secondary: s.recipe ? "/chat/skills?run=" + s.name : "/chat/make?skill=" + s.name,
  }));
}

export function matchesAgentEntry(item: AgentEntry, query: string): boolean {
  const haystack = [item.group, item.name, item.detail].join(" ").toLocaleLowerCase();
  return query.trim().toLocaleLowerCase().split(/\s+/).every(term => haystack.includes(term));
}

export function agentDraftUrl(text: string) {
  const prompt = text.trim().slice(0, ASSIST_PROMPT_MAX);
  return prompt ? "/chat/make?" + new URLSearchParams({ prompt }) : "/chat/make";
}

export type InstalledTool = { name: string; title: string; reads: boolean };
export function installedTools(value: unknown): InstalledTool[] {
  if (!Array.isArray(value) || !value.length) throw new Error("No tools were returned");
  return value.map(row => {
    if (!row || typeof row.name !== "string" || !/^[\w-]+$/.test(row.name)) throw new Error("Invalid tool");
    return { name: row.name, title: typeof row.title === "string" ? row.title : row.name, reads: row.annotations?.readOnlyHint === true };
  });
}
