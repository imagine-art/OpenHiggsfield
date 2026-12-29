import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { request } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, expect, test } from "vitest";
import { createApi, loadModules } from "./app.ts";

const server = createApi([{ id: "echo", routes: [{ method: "POST", path: "/api/echo", handler: (r) => ({ body: { got: r.body.toString() } }) }] }]);
let base = "";
beforeAll(async () => {
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => void server.close());

test("routes a request to a module", async () => {
  const response = await fetch(`${base}/api/echo`, { method: "POST", body: "hi" });
  expect(await response.json()).toEqual({ got: "hi" });
});

test("refuses other origins and other host names", async () => {
  const response = await fetch(`${base}/api/health`, { headers: { origin: "https://example.com" } });
  expect(response.status).toBe(403);
  const status = await new Promise((done) => request(`${base}/api/health`, { headers: { host: "example.com" } }, (r) => done(r.statusCode)).end());
  expect(status).toBe(403);
});

test("finds modules by folder and tolerates a missing directory", async () => {
  const dir = mkdtempSync(join(tmpdir(), "modules-"));
  mkdirSync(join(dir, "one"));
  writeFileSync(join(dir, "one", "index.ts"), 'export default { id: "one", routes: [] };');
  expect((await loadModules(dir)).map((m) => m.id)).toEqual(["one"]);
  expect(await loadModules(join(dir, "none"))).toEqual([]);
});
