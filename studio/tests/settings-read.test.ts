import { beforeEach, describe, expect, it, vi } from "vitest";

// GET /api/settings answers only the studio's owner, so the hooks that read it ask only once the page knows the
// owner is looking: a guest's or an account's page (Home's guide, the connect dialog) never asks and never logs a 401.

const state = vi.hoisted(() => ({ viewer: undefined as undefined | { owner: boolean; signedIn: boolean; publicSignup: boolean }, asked: [] as { enabled?: boolean; queryFn?: (options: {signal: AbortSignal}) => Promise<unknown> }[] }));

vi.mock("@tanstack/react-query", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@tanstack/react-query")>()),
  useQuery: (o: { enabled?: boolean }) => {
    state.asked.push(o);
    return { data: undefined };
  },
}));
vi.mock("@/lib/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api")>()),
  useViewer: () => ({ data: state.viewer }),
}));

const { useAllowPrivate, useSettings } = await import("@/components/connect-field");

const enabled = (hook: () => unknown) => {
  state.asked.length = 0;
  hook();
  return state.asked.map((o) => o.enabled);
};

describe("the settings hooks", () => {
  beforeEach(() => {
    state.viewer = undefined;
  });

  it("wait while the page doesn't yet know who is looking", () => {
    expect(enabled(() => useSettings())).toEqual([false]);
    expect(enabled(() => useAllowPrivate())).toEqual([false]);
  });

  it("never ask for a guest or an account", () => {
    for (const viewer of [
      { owner: false, signedIn: false, publicSignup: true },
      { owner: false, signedIn: true, publicSignup: true },
    ]) {
      state.viewer = viewer;
      expect(enabled(() => useSettings())).toEqual([false]);
      expect(enabled(() => useAllowPrivate())).toEqual([false]);
    }
  });

  it("ask for the owner, unless the caller waits", () => {
    state.viewer = { owner: true, signedIn: true, publicSignup: true };
    expect(enabled(() => useSettings())).toEqual([true]);
    expect(enabled(() => useAllowPrivate())).toEqual([true]);
    expect(enabled(() => useSettings(false))).toEqual([false]);
    expect(enabled(() => useAllowPrivate(false))).toEqual([false]);
  });

  it("treats failed, truncated or malformed replies as errors, then reads saved data on retry", async () => {
    state.viewer = { owner: true, signedIn: true, publicSignup: false };
    expect(enabled(() => useSettings())).toEqual([true]);
    const ask = () => state.asked[0].queryFn!({ signal: new AbortController().signal });
    const body = { settings: [{ name: "engineMode", value: "open", secret: false, fromEnv: false, isSet: true }] };
    const read = vi.fn().mockResolvedValueOnce(Response.json(body, { status: 503 }))
      .mockResolvedValueOnce(new Response("incomplete"))
      .mockResolvedValueOnce(Response.json({ settings: [null] }))
      .mockResolvedValueOnce(Response.json({ settings: [] }))
      .mockResolvedValueOnce(Response.json(body));
    vi.stubGlobal("fetch", read);
    try {
      await expect(ask()).rejects.toMatchObject({ status: 503 });
      for (let i = 0; i < 3; i++) await expect(ask()).rejects.toThrow("load your settings");
      await expect(ask()).resolves.toEqual(body);
      expect(read).toHaveBeenCalledTimes(5);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
