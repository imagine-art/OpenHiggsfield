import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { tempDir } from "./helpers/temp-dir";

process.env.FUOBE_DATA_DIR = tempDir("chat-reply-review-");
process.env.COMFYUI_URL = "http://127.0.0.1:9";
process.env.FUOBE_ENGINE_MODE = "open";
vi.mock("next/server", async original => ({ ...(await original<typeof import("next/server")>()), connection: async () => {}, after: vi.fn() }));
const store = await import("@/server/chat/store");
const backend = await import("@/server/chat/backend");
const { answerThread } = await import("@/server/chat/answer");
const { POST } = await import("@/app/api/chat/threads/[id]/reply/route");
const prefs = { engine: "key" as const, mature: false, key: { model: "example/text", last4: "••••" } };
const noNetwork = vi.fn(async () => { throw new Error("Network is disabled"); });
const answer = (id: string, draft: object, receipt?: string) => POST(new Request("http://localhost/api/chat/threads/" + id + "/reply", {
  method: "POST", body: JSON.stringify(draft),
  headers: { host: "localhost", origin: "http://localhost", ...(receipt && { "x-fuobe-chat-review": receipt }) },
}), { params: Promise.resolve({ id }) });
const thread = () => store.createThread("owner", { kind: "chat", mature: false }).id;

beforeEach(() => {
  vi.stubGlobal("fetch", noNetwork);
  vi.spyOn(store, "getPrefs").mockReturnValue(prefs);
  vi.spyOn(store, "chatKey").mockReturnValue(null);
  vi.spyOn(backend, "chatReply").mockResolvedValue({ text: "Local test reply", dropped: 0 });
});
afterEach(() => {
  expect(noNetwork).not.toHaveBeenCalled();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it("makes an explicit decision for a reply, then accepts the reviewed draft exactly once", async () => {
  const id = thread();
  const draft = { text: "How would you arrange a shot list?" };
  const response = await answer(id, draft);
  expect(response.status).toBe(409);
  expect(response.headers.get("x-fuobe-chat-review")).toBe("required");
  const quote = await response.json();
  expect(quote).toMatchObject({ code: "chat-review", model: prefs.key.model });
  expect(JSON.stringify(quote)).not.toContain(draft.text);
  expect((await answer(id, { text: "Different" }, quote.id)).status).toBe(409);
  expect((await answer(thread(), draft, quote.id)).status).toBe(409);
  expect(store.getThread("owner", id)?.messages).toEqual([]);
  expect(store.chatKey).not.toHaveBeenCalled();
  expect(backend.chatReply).not.toHaveBeenCalled();
  const released = await answer(id, draft, quote.id);
  expect(released.status).toBe(200);
  expect(await released.text()).toContain("Local test reply");
  expect((await answer(id, draft, quote.id)).status).toBe(409);
  expect(backend.chatReply).toHaveBeenCalledOnce();
});

it("never lets a free retry, changed preferences, or reloaded user message start a hosted reply", async () => {
  const id = thread();
  store.addMessage("owner", id, "user", "Give me three titles.");
  const receipt = await (await answer(id, {})).json();
  expect(receipt.code).toBe("chat-review");
  expect(await answerThread("owner", id)).toMatchObject({ error: "failed" });
  vi.spyOn(store, "prefsVersion").mockReturnValue(10);
  expect((await answer(id, {}, receipt.id)).status).toBe(409);
  expect(store.chatKey).not.toHaveBeenCalled();
  expect(backend.chatReply).not.toHaveBeenCalled();
});

it("plans a first message from Chat home locally without invoking a text generator", async () => {
  vi.mocked(store.getPrefs).mockReturnValue({ engine: "site", key: null, mature: false });
  const id = thread();
  store.addMessage("owner", id, "user", "Make a poster of a green field");
  const response = await answer(id, {});
  expect(response.status).toBe(200);
  expect(await response.text()).toContain('"status":"ready"');
  expect(store.getThread("owner", id)?.messages.at(-1)?.plan?.requests[0].modelId).toMatch(/^oss-/);
  expect(backend.chatReply).not.toHaveBeenCalled();
});
