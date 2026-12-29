import { describe, expect, it } from "vitest";
import { agentDraftUrl, agentEntries, installedTools, matchesAgentEntry } from "@/lib/agent-directory";
import { ASSIST_PROMPT_MAX, assistDraft, type SkillSummary } from "@/lib/assist";
import { tempDir } from "./helpers/temp-dir";

process.env.FUOBE_DATA_DIR = tempDir("agent-discovery-");
const { POST } = await import("@/app/api/mcp/route");

function discover(extra: Record<string, string>, url = "http://localhost:3435/api/mcp") {
  return POST(new Request(url, { method: "POST", headers: { "Content-Type": "application/json", ...extra },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }) }));
}

describe("Agent destinations", () => {
  it("opens a bounded draft, preserving punctuation and never adding submission parameters", () => {
    const brief = "画 & review? #story + clips 😄 " + "x".repeat(2400);
    const url = new URL(agentDraftUrl(brief), "http://localhost");
    expect(url.pathname).toBe("/chat/make");
    expect([...url.searchParams.keys()]).toEqual(["prompt"]);
    expect(assistDraft(null, url.searchParams.get("prompt"))).toBe(brief.slice(0, ASSIST_PROMPT_MAX));
    expect(agentDraftUrl("  ")).toBe("/chat/make");
  });
  it("routes enabled skills to explicit editable forms or read-only instructions", () => {
    const items = [
      { name: "plan", title: "Plan shots", enabled: true, description: "For stills" },
      { name: "cut", title: "Edit", enabled: true, recipe: true },
      { name: "old", title: "Removed", enabled: false },
      { name: "../bad", title: "Invalid", enabled: true },
    ] as SkillSummary[];
    const available = agentEntries("skills", items);
    expect(available.map(x => x.secondary)).toEqual(["/chat/make?skill=plan", "/chat/skills?run=cut"]);
    expect(available.filter(x => matchesAgentEntry(x, "STILLS  plan")).map(x => x.href)).toEqual(["/chat/skills?skill=plan"]);
    expect(agentEntries("apps").every(x => x.href.startsWith("/apps/"))).toBe(true);
    expect(agentEntries("games").map(x => x.href)).toEqual(["/playable?game=pairs", "/playable?game=catch"]);
  });
  it("discovers tools using the actual loopback Host even when Next normalizes the URL", async () => {
    const result = await discover({ origin: "http://127.0.0.1:3435", host: "127.0.0.1:3435", "sec-fetch-site": "same-origin" });
    expect(result.status).toBe(200);
    const tools = installedTools((await result.json()).result.tools);
    expect(tools.find(x => x.name === "estimate_cost")?.reads).toBe(true);
    expect(tools.find(x => x.name === "generate")?.reads).toBe(false);
    expect((await discover({})).status).toBe(200);
    expect((await discover({ origin: "http://localhost:3435" })).status).toBe(200);
    expect(() => installedTools([{}])).toThrow();
    expect(() => installedTools([])).toThrow();
  });
  it.each(["http://localhost:3435", "http://127.0.0.1:3436", "null", "bad", "", "http://127.0.0.1:3435/path", "https://127.0.0.1:3435"])("refuses an unrelated or malformed origin %j", async origin => {
    const response = await discover({ origin, host: "127.0.0.1:3435" });
    expect(response.status).toBe(403);
  });
  it("rejects cross-site requests before discovery", async () => {
    expect((await discover({ "sec-fetch-site": "cross-site" })).status).toBe(403);
  });
});
