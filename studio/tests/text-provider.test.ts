import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { fakeLlm } from "./helpers/fake-llm";
import { tempDir } from "./helpers/temp-dir";

process.env.FUOBE_DATA_DIR = tempDir("studio-writer-");
process.env.OLLAMA_URL = process.env.COMFYUI_URL = "http://127.0.0.1:9";
const { setSetting, validateSetting } = await import("@/server/settings");
const { runAsTenant } = await import("@/server/tenant");
const { llmText, llmTextBackend } = await import("@/server/enhance");
const { llmBackends, llmUsesApi } = await import("@/server/providers/llm");
const { selectedWriter } = await import("@/server/llm/writer");
const server = fakeLlm("deepseek");
beforeAll(async () => {
  await server.start();
  process.env.FUOBE_LLM_TEST_BASE = "deepseek=" + server.url + "/v1";
  setSetting("deepseekKey", server.key);
  setSetting("helperModel", "deepseek|deepseek-v4-pro");
  setSetting("enhanceProvider", "hosted");
});
afterAll(async () => { delete process.env.FUOBE_LLM_TEST_BASE; await server.close(); });

describe("Shared text provider", () => {
  it("reuses the owner's credential and chosen model for writing and translation", async () => {
    expect(llmTextBackend()).toBe("hosted");
    expect(llmBackends({ endpoint: "auto", op: "translate" })).toEqual(["hosted"]);
    expect(llmUsesApi({ endpoint: "auto" })).toBe(true);
    expect(await llmText("Write a prompt", "An evening walk")).toBe("OK");
    expect(server.seen.at(-1)?.body.model).toBe("deepseek-v4-pro");
    expect(server.seen.at(-1)?.auth).toBe("Bearer " + server.key);
  });
  it("never uses the key for visitors or open-only routes", () => {
    expect(runAsTenant({ kind: "guest" }, selectedWriter)).toBeNull();
    expect(runAsTenant({ kind: "account", id: "visitor" }, llmTextBackend)).toBeNull();
    expect(llmBackends({ endpoint: "ollama" })).not.toContain("hosted");
    setSetting("engineMode", "open");
    try {
      expect(selectedWriter()).toBeNull();
      expect(llmTextBackend()).toBe("ollama");
    } finally { setSetting("engineMode", "both"); }
  });
  it("rejects unlisted models and never silently switches accounts after key removal", () => {
    expect(() => validateSetting("helperModel", "deepseek|unknown")).toThrow();
    setSetting("deepseekKey", "");
    try {
      expect(llmTextBackend()).toBeNull();
      expect(llmBackends({ endpoint: "auto" })).toEqual([]);
    } finally { setSetting("deepseekKey", server.key); }
  });
});
