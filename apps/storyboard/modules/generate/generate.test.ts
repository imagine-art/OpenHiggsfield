import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, expect, test } from "vitest";
import { createApi } from "../../server/app.ts";
import { createGenerate } from "./index.ts";

// A stand-in for the real API. These tests do not prove the real service accepts the requests.
const calls: { url: string; init: RequestInit }[] = [];
const fake = (async (url: string, init: RequestInit = {}) => {
  calls.push({ url, init });
  const data = (value: unknown) => new Response(JSON.stringify({ status: "success", data: value }));
  if (url.endsWith("/uploads")) return data({ id: "f1", upload_url: "https://storage.test/put" });
  if (url === "https://storage.test/put") return new Response("");
  if (url.endsWith("/files/f1/status")) return data({ id: "f1", status: "completed" });
  if (url.endsWith("/video/generate")) return data({ id: "job1", status: "pending" });
  if (url.endsWith("/generations/job1/status")) return data({ id: "job1", status: "completed", videos: [{ url: "https://cdn.test/v.mp4" }] });
  if (url === "https://cdn.test/v.mp4") return new Response("mp4bytes");
  return new Response(JSON.stringify({ message: "Invalid key" }), { status: 401 });
}) as typeof fetch;

const server = createApi([createGenerate(fake, 0)]);
let base = "";
const key = { "x-api-key": "test-key-123" };
beforeAll(async () => {
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/generate`;
});
afterAll(() => void server.close());

const start = (input: object, headers: Record<string, string> = key) => fetch(`${base}/start`, { method: "POST", headers, body: JSON.stringify(input) });
const good = { model: "kling-4.0", prompt: "A dish at dusk", duration: 5, resolution: "720p" };

test("uploads, starts, polls and downloads", async () => {
  const upload = await fetch(`${base}/upload`, { method: "POST", headers: { ...key, "content-type": "image/png" }, body: "png" });
  const { url } = (await upload.json()) as { url: string };
  expect(url).toBe("https://asset.imagine.art/processed/f1");
  expect(calls.find((c) => c.url === "https://storage.test/put")!.init.headers).not.toHaveProperty("authorization");
  expect(await (await start({ ...good, model: "kling-4.0-frames", image_url: url })).json()).toEqual({ id: "job1" });
  expect(JSON.parse(calls.at(-1)!.init.body as string).input).toMatchObject({ duration: "5", image_url: url });
  expect(await (await fetch(`${base}/status?id=job1`, { headers: key })).json()).toEqual({ status: "completed" });
  expect(await (await fetch(`${base}/video?id=job1`, { headers: key })).text()).toBe("mp4bytes");
});

test("never calls the API without a key or with bad input", async () => {
  const before = calls.length;
  expect((await start(good, {})).status).toBe(401);
  expect((await start({ ...good, duration: 2 })).status).toBe(400);
  expect((await start({ ...good, model: "kling-4.0-frames", image_url: "https://evil.test/a.png" })).status).toBe(400);
  expect((await fetch(`${base}/status?id=../x`, { headers: key })).status).toBe(400);
  expect(calls.length).toBe(before);
});

test("passes on the service's error", async () => {
  const response = await fetch(`${base}/status?id=unknown`, { headers: key });
  expect(response.status).toBe(401);
  expect(await response.json()).toEqual({ error: "ImagineArt: Invalid key" });
});
