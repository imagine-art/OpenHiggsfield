import { expect, it, vi } from "vitest";
import { tempDir } from "./helpers/temp-dir";

process.env.FUOBE_DATA_DIR = tempDir("chat-share-private-");
process.env.COMFYUI_URL = "http://127.0.0.1:9";
vi.mock("next/server", async original => ({ ...(await original<typeof import("next/server")>()), connection: async () => {} }));
vi.mock("@/lib/illustrated", () => ({ ILLUSTRATED: true }));
const store = await import("@/server/chat/store");
const { POST: copy } = await import("@/app/api/chat/characters/route");
const { GET: portrait } = await import("@/app/c/[token]/portrait/route");

it("copies only the selected public character lines and excludes the title and private creator instructions", async () => {
  const who = "owner";
  const original = store.createCharacter(who, {
    name: "Harbor guide", tagline: "Keep the chart dry.", persona: "private personality", scenario: "private scene", greeting: "private greeting",
  });
  const { id } = store.createThread(who, { kind: "character", characterId: original.id, mature: false, title: "private title" });
  const chosen = store.addMessage(who, id, "assistant", "Welcome aboard.");
  store.addMessage(who, id, "user", "private follow-up");
  const { token, snapshot } = store.shareThread(who, id, { messageIds: [chosen.id] });
  expect(JSON.stringify(snapshot)).not.toContain("private");
  store.updateCharacter(who, original.id, { name: "Later name", scenario: "Later scene" });
  const response = await copy(new Request("http://localhost/api/chat/characters", {
    method: "POST", headers: { host: "localhost", origin: "http://localhost" }, body: JSON.stringify({ fromShare: token }),
  }));
  expect(response.status).toBe(201);
  const character = await response.json();
  expect(character).toMatchObject({ name: original.name, tagline: original.tagline, greeting: chosen.content });
  expect(JSON.stringify(character)).not.toMatch(/private|Later/);
  expect(() => store.shareThread(who, id, { messageIds: [chosen.id, "gone"] })).toThrow(/changed/);
  expect(() => store.shareThread(who, id, { messageIds: [] })).toThrow(/changed/);
  expect(store.findChatShare(token)?.snapshot).toEqual(snapshot);
});

it("serves built-in portraits from local illustrations and stops serving them after revocation", async () => {
  const id = store.createThread("owner", { kind: "character", characterId: "sienna-vale", mature: false }).id;
  const { token } = store.shareThread("owner", id);
  const read = () => portrait(new Request("http://localhost/c/" + token + "/portrait"), { params: Promise.resolve({ token }) });
  const response = await read();
  expect(response.headers.get("content-type")).toBe("image/svg+xml");
  expect(response.headers.get("cache-control")).toContain("no-store");
  expect(await response.text()).toContain("<svg");
  store.unshareThread("owner", id);
  expect((await read()).status).toBe(404);
});
