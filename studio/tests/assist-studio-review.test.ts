import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { AssistItem, PlannedJob } from "@/lib/assist";
import type { ModelCall, ModelReply } from "@/server/assist/agent";
import { tempDir } from "./helpers/temp-dir";

vi.mock("next/server", async original => ({ ...(await original<typeof import("next/server")>()), connection: async () => {}, after: vi.fn() }));
process.env.FUOBE_DATA_DIR = tempDir("assist-review-");
process.env.COMFYUI_URL = "http://127.0.0.1:9";
process.env.OLLAMA_URL = "http://127.0.0.1:9";
const timer = setInterval(() => {}, 60_000);
clearInterval(timer);
globalThis.__fuobeScheduleRunner = { tick: () => {}, timer };

const agent = await import("@/server/assist/agent");
const { db } = await import("@/server/db");
const { setSetting } = await import("@/server/settings");
const { createProject } = await import("@/server/assist/projects");
const { createSchedule, startSchedule, sweepSchedules } = await import("@/server/assist/schedules");
const { createConnector, deleteConnector } = await import("@/server/assist/connectors");
const { needsStudioReview, reviewTurn } = await import("@/server/assist/review");
const { POST: decide } = await import("@/app/api/assist/[id]/approval/route");

type Card = Extract<AssistItem, { role: "approval" }>;
const last = (id: string) => {
  const t = agent.getThread(id)!.thread;
  expect(t.status).toBe("waiting");
  const card = t.items.findLast(i => i.role === "approval") as Card;
  expect(card.status).toBe("pending");
  return card;
};
const reply = (name?: string, input?: unknown): ModelReply => ({
  stop_reason: name ? "tool_use" : "end_turn",
  content: name ? [{ type: "tool_use", id: "step_1", name, input }] : [{ type: "text", text: "Continued." }],
}) as ModelReply;
const script = (...replies: ModelReply[]) => vi.fn<ModelCall>(async () => replies.shift() ?? reply());
const ask = (id: string, decision: unknown) => decide(new Request("http://localhost/api/assist/" + id + "/approval", {
  method: "POST", body: JSON.stringify(decision),
}), { params: Promise.resolve({ id }) });

beforeAll(() => {
  setSetting("demoMode", "auto");
  setSetting("enhanceProvider", "none");
});
afterEach(() => {
  vi.unstubAllGlobals();
  db().prepare("DELETE FROM assist_schedules").run();
  db().prepare("DELETE FROM assist_memory").run();
});

describe("review each browser decision", () => {
  it("pauses before the first remote model call, reveals connector scope and sends only the approved reply", async () => {
    const outgoing = vi.fn(async () => { throw new Error("No network"); });
    vi.stubGlobal("fetch", outgoing);
    const connector = createConnector({ name: "Studio guide", url: "https://workspace.example.org/mcp", tools: ["lookup"] });
    try {
      const { id } = agent.createThread({ engine: "cloud", agent: "claude", autoApprove: true });
      agent.addMessage(id, "Research a location");
      const model = script(reply("list_models", { kind: "image" }), reply());
      await agent.runStudio(id, model);
      const first = last(id);
      expect(first.external).toMatchObject({ provider: "Anthropic", connectors: [{ name: "Studio guide", origin: "https://workspace.example.org", tools: ["lookup"] }] });
      expect(model).not.toHaveBeenCalled();
      expect((await ask(id, { approve: true })).status).toBe(400);
      expect((await ask(id, { approve: true, cardId: "old" })).status).toBe(409);
      expect(model).not.toHaveBeenCalled();
      await (await agent.answerStudioApproval(id, first.id, true, model)).done;
      expect(model).toHaveBeenCalledTimes(1);
      const next = last(id);
      expect(next.id).not.toBe(first.id);
      expect((await ask(id, { cardId: first.id, approve: true })).status).toBe(409);
      expect((await ask(id, { cardId: next.id, approve: false })).status).toBe(200);
      expect(agent.getThread(id)!.thread.status).toBe("idle");
      expect(model).toHaveBeenCalledTimes(1);
      expect(outgoing).not.toHaveBeenCalled();
    } finally {
      deleteConnector(connector.id);
    }
  });

  it("won’t apply consent to a different connector list or changed project", async () => {
    const { id } = agent.createThread({ engine: "open", agent: "claude" });
    const model = script();
    agent.addMessage(id, "Ask for ideas");
    await agent.runStudio(id, model);
    const card = last(id);
    const c = createConnector({ name: "Another app", url: "https://other.example.org/mcp" });
    try {
      await expect(agent.answerStudioApproval(id, card.id, true, model)).rejects.toThrow("changed");
    } finally {
      deleteConnector(c.id);
    }
    const p = createProject({ name: "Window" });
    await agent.updateThread(id, { projectId: p.id });
    await expect(agent.answerStudioApproval(id, card.id, true, model)).rejects.toThrow("changed");
    expect(model).not.toHaveBeenCalled();
    await agent.answerStudioApproval(id, card.id, false, model);
    expect(agent.getThread(id)!.thread.status).toBe("idle");
  });

  it("makes a separate decision before reading a supplied web input, even in automatic mode", async () => {
    const { id } = agent.createThread({ engine: "cloud", agent: "offline", autoApprove: true });
    const link = "https://media.example.org/window.png";
    const model = script(reply("generate", { summary: "Glass", jobs: [{ model_id: "nano-banana-pro", prompt: "Add rain", images: [link] }] }));
    agent.addMessage(id, "Add rain " + link);
    await agent.runStudio(id, model);
    const card = last(id);
    expect(card.links).toEqual([link]);
    await agent.runStudio(id, model);
    expect(model).toHaveBeenCalledTimes(1);
    await expect(agent.answerApproval(id, true)).rejects.toThrow("current approval");
    await agent.answerStudioApproval(id, card.id, false, model);
    expect(agent.getThread(id)!.generations).toHaveLength(0);
  });

  it("applies an exact decision once, resumes with the tool result and refreshes the project", async () => {
    const project = createProject({ name: "Clocktower" });
    const { id } = agent.createThread({ engine: "open", agent: "offline", projectId: project.id });
    const model = script(reply("remember", { text: "Prefer rainy evenings", scope: "project" }), reply());
    agent.addMessage(id, "Remember this project style.");
    await agent.runStudio(id, model);
    const card = last(id);
    const approvals = await Promise.allSettled([agent.answerStudioApproval(id, card.id, true, model), agent.answerStudioApproval(id, card.id, true, model)]);
    expect(approvals.map(a => a.status).sort()).toEqual(["fulfilled", "rejected"]);
    for (const answer of approvals) if (answer.status === "fulfilled") await answer.value.done;
    expect(agent.getThread(id)!.thread).toMatchObject({ status: "idle", projectId: project.id });
    expect(agent.getThread(id)!.thread.items.find(item => item.role === "tool")).toMatchObject({ href: "/chat/projects/" + project.id + "?tab=memory" });
    expect(agent.getThread(id)!.thread.items.at(-1)).toMatchObject({ role: "assistant", text: "Continued." });
    expect(db().prepare("SELECT text FROM assist_memory").all()).toEqual([{ text: "Prefer rainy evenings" }]);
    expect(JSON.stringify(model.mock.calls.at(-1)?.[0].messages)).toContain("tool_result");
  });

  it("does not approve an older plan when the request was superseded", async () => {
    const { id } = agent.createThread({ engine: "open", agent: "offline" });
    const model = script(reply("remember", { text: "Use blue paper" }), reply("remember", { text: "Use yellow paper" }));
    agent.addMessage(id, "First");
    await agent.runStudio(id, model);
    const first = last(id);
    agent.addMessage(id, "Change that");
    await agent.runStudio(id, model);
    expect((await ask(id, { approve: true, cardId: first.id })).status).toBe(409);
    expect(last(id).id).not.toBe(first.id);
    expect(db().prepare("SELECT text FROM assist_memory").all()).toEqual([]);
  });
});

describe("automatic work", () => {
  it("only skips a review for positive evidence of local, free execution", () => {
    const target = "http://127.0.0.1:8188";
    const job = { provider: "comfyui", modelId: "oss-z-image-turbo", costUsd: 0, op: "t2i", demo: false } as PlannedJob;
    expect(needsStudioReview({}, [job], target)).toBe(false);
    for (const patch of [{ provider: "fal" }, { costUsd: null }, { costUsd: 0.01 }, { estimate: true }, { error: "Unavailable" }]) {
      expect(needsStudioReview({}, [{ ...job, ...patch }], target)).toBe(true);
    }
    expect(needsStudioReview({ files: ["https://studio.example.org/a"] }, [job], target)).toBe(true);
    expect(needsStudioReview({}, [job], "http://192.168.1.4:8188")).toBe(true);
    const local = agent.createThread({ engine: "open", agent: "local" });
    expect(reviewTurn(local, [], [target])).toBeNull();
    expect(reviewTurn(local, [], ["https://server.example.org/v1"])?.turn.endpoints).toEqual(["https://server.example.org"]);
  });

  it("holds scheduled web work on both the timer and the manual launch path", async () => {
    const url = "https://media.example.org/frame.png";
    const start = Date.parse("2026-10-27T08:00Z");
    const task = createSchedule({ title: "Review", prompt: "Edit " + url, approval: "auto", capUsd: 1, engine: "cloud", tz: "UTC", rule: { kind: "daily", time: "09:00" } }, start);
    const make = () => script(reply("generate", { summary: "Test", jobs: [{ model_id: "nano-banana-pro", prompt: "Rain", images: [url] }] }));
    const [id] = await sweepSchedules(start + 3600000, { model: make(), studio: true });
    const first = last(id);
    expect(first.links).toEqual([url]);
    await agent.answerStudioApproval(id, first.id, false);
    const second = await startSchedule(task.id, { manual: true, model: make(), studio: true });
    await second.done;
    expect(last(second.threadId!).links).toEqual([url]);
    expect(db().prepare("SELECT id FROM generations").all()).toEqual([]);
  });
});
