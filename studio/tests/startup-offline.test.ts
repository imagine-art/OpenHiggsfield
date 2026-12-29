import net from "node:net";
import { expect, it, vi } from "vitest";
import { tempDir } from "./helpers/temp-dir";

it("starts a fresh production studio without contacting any server", async () => {
  vi.stubEnv("FUOBE_DATA_DIR", tempDir("fuobe-startup-"));
  vi.stubEnv("FUOBE_REMOTE_URL", undefined);
  vi.stubEnv("NEXT_RUNTIME", "nodejs");
  vi.stubEnv("NEXT_PHASE", undefined);
  vi.stubEnv("NEXT_MANUAL_SIG_HANDLE", "1");
  vi.stubEnv("NODE_ENV", "production");
  const calls: string[] = [];
  vi.stubGlobal("fetch", async (input: RequestInfo | URL) => {
    calls.push(String(input));
    throw new Error("Offline");
  });
  vi.spyOn(net.Socket.prototype, "connect").mockImplementation(() => {
    calls.push("socket");
    throw new Error("Offline");
  });
  vi.useFakeTimers();
  try {
    const { register } = await import("@/instrumentation");
    await register();
    expect(globalThis.__fuobeRunner?.timer).toBeDefined();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(calls).toEqual([]);
  } finally {
    const { drain } = await import("@/server/shutdown");
    drain();
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  }
}, 60_000);
