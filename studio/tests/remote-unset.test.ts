import fs from "node:fs";
import path from "node:path";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { tempDir } from "./helpers/temp-dir";

vi.mock("next/server", async (importOriginal) => ({ ...(await importOriginal<typeof import("next/server")>()), connection: async () => {} }));
vi.setConfig({ testTimeout: 60_000 });

const dir = tempDir("fuobe-remote-unset-");
process.env.FUOBE_DATA_DIR = dir;
process.env.FUOBE_PUBLIC_SIGNUP = "1";
process.env.COMFYUI_URL = "http://127.0.0.1:9";
for (const k of ["FUOBE_REMOTE_URL", "FUOBE_PASSWORD", "FUOBE_HOSTED_RUNS", "FUOBE_HOSTED_FREE", "FUOBE_ACCOUNT_APPS", "FUOBE_BILLING_URL", "FUOBE_TRUST_PROXY", "FUOBE_ALLOWED_ORIGINS", "PORT"]) delete process.env[k];

const auth = await import("@/server/auth");
const { db } = await import("@/server/db");
const { resetRates } = await import("@/server/rate");
const route = await import("@/app/api/link/route");
const callback = await import("@/app/api/link/callback/route");
const status = await import("@/app/api/status/route");

const SITE = "http://localhost:3000";
const THERE = "https://other.example";
let ownerCookie = "";
let accountCookie = "";

interface Asked {
  method: string;
  path: string;
  headers: Record<string, string>;
}
/** Every call this server made to an address that isn't this computer's. */
const asked: Asked[] = [];

beforeAll(() => {
  auth.setPassword("install password");
  const here = auth.createAccount("here@example.com", "long enough").id;
  ownerCookie = `${auth.SESSION_COOKIE}=${auth.createSession().value}`;
  accountCookie = `${auth.SESSION_COOKIE}=${auth.createSession(here).value}`;
  const real = globalThis.fetch;
  vi.stubGlobal("fetch", (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input instanceof Request ? input.url : input));
    if (url.hostname === "127.0.0.1" || url.hostname === "localhost") return real(input, init);
    const headers: Record<string, string> = {};
    for (const [k, v] of Object.entries((init?.headers ?? {}) as Record<string, string>)) headers[k.toLowerCase()] = k.toLowerCase() === "authorization" ? "Bearer …" : v;
    asked.push({ method: init?.method ?? "GET", path: `${url.origin}${url.pathname}`, headers });
    // The other Fuobe, as far as a sign-in reads it.
    if (url.origin !== THERE) return Promise.resolve(Response.json({ error: "Not found" }, { status: 404 }));
    if (url.pathname === "/api/v1/link/token") return Promise.resolve(Response.json({ access_token: `fuobe_app_${"a".repeat(40)}`, refresh_token: `fuobe_apr_${"b".repeat(40)}`, expires_in: 3600, refresh_expires_in: 86_400, grant_id: "grant-1" }));
    if (url.pathname === "/api/v1/account") return Promise.resolve(Response.json({ name: "Ana", accountUrl: `${THERE}/settings` }));
    if (url.pathname === "/api/v1/site") return Promise.resolve(Response.json({ placeName: "The other studio", linking: true }));
    return Promise.resolve(Response.json({ error: "Not found" }, { status: 404 }));
  });
});
afterAll(() => {
  vi.unstubAllGlobals();
  process.env.FUOBE_REMOTE_URL = "";
});
beforeEach(() => {
  // An install that runs for use, as `next start` runs it.
  vi.stubEnv("NODE_ENV", "production");
  resetRates();
});
afterEach(() => vi.unstubAllEnvs());

const ask = (route_: string, cookie: string, init: RequestInit = {}) => new Request(`${SITE}${route_}`, { ...init, headers: { host: "localhost:3000", cookie, ...(init.headers as Record<string, string> | undefined) } });
const post = (body: unknown, cookie: string) => {
  const text = JSON.stringify(body);
  return route.POST(ask("/api/link", cookie, { method: "POST", headers: { origin: SITE, "content-type": "application/json", "content-length": String(Buffer.byteLength(text)) }, body: text }));
};
const remoteOf = async (cookie: string) => ((await (await status.GET(ask("/api/status", cookie))).json()) as { remote?: Record<string, unknown> }).remote;
const tables = () => db().prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name LIKE 'remote_%'").pluck().all() as string[];
const idFile = () => fs.existsSync(path.join(dir, "install.id"));
const settle = () => new Promise((r) => setTimeout(r, 80));

describe("FUOBE_REMOTE_URL unset", () => {
  it("no remote is shown and nothing is sent, made or kept", async () => {
    expect(process.env.FUOBE_REMOTE_URL).toBeUndefined();
    for (const cookie of [ownerCookie, accountCookie]) {
      expect(await remoteOf(cookie)).toBeUndefined();
      expect((await route.GET(ask("/api/link", cookie))).status).toBe(404);
      expect((await route.GET(ask("/api/link?balance=1&fresh=1", cookie))).status).toBe(404);
      // What a page may send before a sign-in keeps nothing either.
      for (const body of [{ action: "pick", pick: "linked" }, { action: "pick", pick: "own" }, { action: "auto", auto: "on" }, { action: "poll" }, { action: "cancel-code" }, { action: "sign-out" }]) {
        expect((await post(body, cookie)).status).toBe(404);
      }
      expect((await post({ action: "button", key: "linked:any" }, cookie)).status).toBe(404);
      expect((await callback.GET(ask("/api/link/callback?state=made-up&code=x", cookie))).status).toBe(404);
    }
    await settle();
    expect(asked).toEqual([]);
    expect(tables()).toEqual([]);
    expect(idFile()).toBe(false);
    expect(globalThis.__fuobeRemoteRunner).toBeUndefined();
  });

  it("what is shown for it asks nothing of it: a run's check, a run that names it, and a failed run's move, before Sign in", async () => {
    const generations = await import("@/app/api/generations/route");
    const { moveFailedRun } = await import("@/server/remote-runs");
    const run = (body: Record<string, unknown>, cookie: string, preview = false) => {
      const text = JSON.stringify({ feature: "image", modelId: "oss-z-image-turbo", prompt: "a lighthouse", ...body });
      return generations.POST(ask(`/api/generations${preview ? "?preview=1" : ""}`, cookie, { method: "POST", headers: { origin: SITE, "content-type": "application/json", "content-length": String(Buffer.byteLength(text)) }, body: text }));
    };
    for (const cookie of [ownerCookie, accountCookie]) {
      // The check beside Run, for the person's own place and for the linked one.
      expect((await run({}, cookie, true)).status).toBeLessThan(500);
      expect((await run({ place: "pool" }, cookie, true)).status).toBeLessThan(500);
    }
    expect(await moveFailedRun("any-run", undefined)).toBe(false);
    await settle();
    expect(asked).toEqual([]);
    expect(tables()).toEqual([]);
    expect(idFile()).toBe(false);
    expect(globalThis.__fuobeRemoteRunner).toBeUndefined();
  });

  it("a press of Sign in is where it starts: the browser goes there, and the answer is traded for the link", async () => {
    process.env.FUOBE_REMOTE_URL = THERE;
    const started = await post({ action: "start", way: "browser", back: "/settings" }, ownerCookie);
    expect(started.status).toBe(200);
    const url = new URL(((await started.json()) as { url: string }).url);
    expect(`${url.origin}${url.pathname}`).toBe(`${THERE}/link/allow`);
    // The browser carries this app's name, its version and the install's id; this server itself has sent nothing yet.
    expect(url.searchParams.get("install_id")).toMatch(/^[A-Za-z0-9_-]{16,64}$/);
    expect(idFile()).toBe(true);
    expect(tables().length).toBeGreaterThan(0);
    await settle();
    expect(asked.map((a) => a.path)).toEqual([`${THERE}/api/v1/site`]);
    expect(asked[0].headers).not.toHaveProperty("x-fuobe-install");
    asked.length = 0;

    const back = await callback.GET(ask(`/api/link/callback?state=${encodeURIComponent(url.searchParams.get("state")!)}&code=allowed`, ownerCookie));
    expect(back.headers.get("location")).toBe(`${SITE}/settings?link=ok`);
    expect(asked.map((a) => `${a.method} ${a.path}`)).toEqual([`POST ${THERE}/api/v1/link/token`, `GET ${THERE}/api/v1/account`]);
    // The install's id goes with the call as the signed-in person, not before.
    expect(asked[0].headers).not.toHaveProperty("x-fuobe-install");
    expect(asked[1].headers["x-fuobe-install"]).toBe(url.searchParams.get("install_id"));
  });

  it("signed in, the place's name is read for that person; a configured site can refresh its name for another account", async () => {
    asked.length = 0;
    db().prepare("UPDATE remote_sites SET at = 0").run();
    expect(await remoteOf(ownerCookie)).toMatchObject({ state: "linked", name: "Ana", runs: true });
    await vi.waitFor(() => expect(asked.map((a) => `${a.method} ${a.path}`)).toEqual([`GET ${THERE}/api/v1/site`]));
    // The read says this app's version and nothing of this install.
    expect(asked[0].headers).not.toHaveProperty("x-fuobe-install");
    expect(asked[0].headers).not.toHaveProperty("authorization");
    expect(asked[0].headers["x-fuobe-app-version"]).toBeTruthy();
    await vi.waitFor(async () => expect((await remoteOf(ownerCookie))?.placeName).toBe("The other studio"));
    asked.length = 0;
    db().prepare("UPDATE remote_sites SET at = 0").run();
    expect(await remoteOf(accountCookie)).toMatchObject({ state: "none" });
    await vi.waitFor(() => expect(asked.map((a) => `${a.method} ${a.path}`)).toEqual([`GET ${THERE}/api/v1/site`]));
  });

  it("on an install that is being worked on, links to nothing at all", async () => {
    asked.length = 0;
    db().prepare("UPDATE remote_sites SET at = 0").run();
    delete process.env.FUOBE_REMOTE_URL;
    for (const env of ["production", "development", "test"]) {
      vi.stubEnv("NODE_ENV", env);
      for (const cookie of [ownerCookie, accountCookie]) {
        expect(await remoteOf(cookie), env).toBeUndefined();
        expect((await route.GET(ask("/api/link", cookie))).status, env).toBe(404);
        expect((await post({ action: "start", way: "browser" }, cookie)).status, env).toBe(404);
        expect((await callback.GET(ask("/api/link/callback?state=x&code=y", cookie))).status, env).toBe(404);
      }
    }
    await settle();
    expect(asked).toEqual([]);
  });

  it("the self-hosting table says it in one row: what is sent, and when", () => {
    const rows = fs.readFileSync(path.join(__dirname, "..", "docs", "SELF-HOSTING.md"), "utf8").split(/\r?\n/).filter((l) => l.startsWith("| `FUOBE_REMOTE_URL` |"));
    expect(rows).toHaveLength(1);
    const row = rows[0];
    expect(row).toContain("**What is sent, and when.**");
    expect(row).toContain("No remote studio by default");
    expect(row).toContain("`FUOBE_HOSTED_RUNS=1` or `FUOBE_ACCOUNT_APPS=1`");
    // It names no path of the other Fuobe.
    expect(row).not.toMatch(/\/api\//);
  });
});
