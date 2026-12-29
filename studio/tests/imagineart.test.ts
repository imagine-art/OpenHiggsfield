import Database from "better-sqlite3";
import http from "node:http";
import { afterAll, beforeEach, expect, it, vi } from "vitest";
import { tempDir } from "./helpers/temp-dir";
import { TINY_PNG } from "./helpers/fake-comfy-runner";

process.env.FUOBE_DATA_DIR = tempDir("fuobe-imagineart-");
process.env.IMAGINEART_API_KEY = "owner-imagine-env";
process.env.FAL_KEY = "owner-fal-only";
process.env.REPLICATE_API_TOKEN = "owner-replicate-only";
process.env.FUOBE_DEMO_MODE = "off";
process.env.FUOBE_CLOUD_PROVIDER = "auto";
globalThis.__fuobeTestDiskFree = 1e13;
const previous = new Database(`${process.env.FUOBE_DATA_DIR}/fuobe.db`);
previous.exec(`CREATE TABLE account_run_on (account_id TEXT PRIMARY KEY, run_on TEXT NOT NULL,
  run_key TEXT CHECK (run_key IS NULL OR run_key IN ('fal', 'replicate')), updated_at INTEGER NOT NULL);
  INSERT INTO account_run_on VALUES ('old', 'key', 'replicate', 123);`);
previous.close();
const { GenerationRequestSchema } = await import("@/server/request-schema");
const { getModel } = await import("@/lib/catalog");
const { db } = await import("@/server/db");
const { cloudKey } = await import("@/server/provider-keys");
const { setSetting, publicSettings } = await import("@/server/settings");
const { POST } = await import("@/app/api/providers/test/route");
const { imagineartProvider: adapter } = await import("@/server/providers/imagineart");
const gens = await import("@/server/generations");
const image = getModel("imagineart-2.0")!;
const poll = () => adapter.poll({ model: image, route: image.routes[0], externalId: "job", meta: { kind: "image" }, createdAt: Date.now() });
const log: { path: string; method?: string; headers: http.IncomingHttpHeaders; bytes: Buffer }[] = [];
let upload: string;
let files: unknown[];
let status: number[];
let submission: "lost" | number;
let check: number;
let phase: string;
let filePolls: number;
const server = http.createServer(async (req, res) => {
  const chunks: Buffer[] = [];
  for await (const c of req) chunks.push(c);
  const path = req.url!;
  log.push({ path, method: req.method, headers: req.headers, bytes: Buffer.concat(chunks) });
  const send = (data: unknown, code = 200) => {
    res.writeHead(code, { "Content-Type": "application/json", ...(code === 429 && { "Retry-After": "7" }) });
    res.end(JSON.stringify({ data }));
  };
  if (path === "/v1/models") return send([{ id: image.id }]);
  if (path === "/v1/assets/files?limit=1") return send([], check);
  if (path === "/v1/assets/files/uploads") return send({ id: "file", upload_url: upload });
  if (path === "/signed") return send({});
  if (path === "/redirect") {
    res.writeHead(307, { Location: origin + "/leak" });
    return res.end();
  }
  if (path === "/v1/assets/files/file/status") return send({ status: "finished" }, ++filePolls === 1 ? 500 : 200);
  if (path.endsWith("/generate")) return submission === "lost" ? req.socket.destroy() : send({ id: "job" }, submission);
  if (path === "/v1/generations/job/status") return send({ status: phase, ...(files.some((f) => typeof f === "string" && f.endsWith(".mp4")) ? { videos: files } : { images: files }) }, status.shift() ?? 200);
  if (path.startsWith("/out/")) {
    res.writeHead(200, { "Content-Type": "image/png" });
    return res.end(TINY_PNG);
  }
  send({}, 404);
});
await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
const origin = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
globalThis.__fuobeTestImagineArtUrl = origin;

function stopRunner() {
  clearInterval(globalThis.__fuobeRunner?.timer);
  clearInterval(globalThis.__fuobeRunner?.fastTimer);
  globalThis.__fuobeRunner = undefined;
}
afterAll(async () => {
  stopRunner();
  globalThis.__fuobeTestImagineArtUrl = undefined;
  globalThis.__fuobeTestDiskFree = undefined;
  server.closeAllConnections();
  await new Promise<void>((resolve) => server.close(() => resolve()));
});
beforeEach(() => {
  log.length = 0;
  upload = origin + "/signed";
  files = [origin + "/out/a", { url: origin + "/out/b" }];
  status = [];
  submission = 202;
  check = 200;
  phase = "completed";
  filePolls = 0;
});
const start = () => gens.createGenerations({ feature: "image", engine: "cloud", modelId: image.id, prompt: "Paper boats" })[0].id;
const row = (id: string) => db().prepare("SELECT * FROM generations WHERE id = ?").get(id) as {
  status: string; external_id: string; external_meta_json: string; error: string; outputs_json: string; cost_usd: number | null;
};
const submits = () => log.filter((r) => r.path.endsWith("/generate"));

it("tests only the candidate on authenticated reads and seals the owner's saved key", async () => {
  expect(cloudKey("imagineart")).toBe("owner-imagine-env");
  const test = () => POST(new Request("http://localhost/api/providers/test", { method: "POST", body: JSON.stringify({
    provider: "imagineart", values: { imagineartKey: "typed-imagine-key", replicateToken: "other" },
  }) })).then((r) => r.json());
  check = 401;
  expect(await test()).toMatchObject({ ok: false, reason: "rejected" });
  check = 200;
  expect(await test()).toMatchObject({ ok: true });
  expect(log.map((r) => r.path)).toEqual(["/v1/models", "/v1/assets/files?limit=1", "/v1/models", "/v1/assets/files?limit=1"]);
  expect(log.every((r) => r.method === "GET" && r.headers.authorization === "Bearer typed-imagine-key")).toBe(true);
  setSetting("imagineartKey", "saved-imagine-key");
  expect(cloudKey("imagineart")).toBe("saved-imagine-key");
  expect(JSON.stringify(publicSettings())).not.toContain("saved-imagine-key");
  expect(db().prepare("SELECT value FROM settings WHERE key = 'imagineart.key'").pluck().get()).not.toContain("saved-imagine-key");
  setSetting("imagineartKey", "");
});

it("sends the exact upload bytes and type without a key, survives 500 and submits one edit URL", async () => {
  const url = await adapter.prepareFile(TINY_PNG, "image/png", "pic.png");
  expect(JSON.parse(log[0].bytes.toString())).toEqual({ content_type: "image/png", content_length: TINY_PNG.length });
  expect(log[1]).toMatchObject({ method: "PUT", path: "/signed", headers: { "content-length": String(TINY_PNG.length), "content-type": "image/png" } });
  expect(log[1].bytes).toEqual(TINY_PNG);
  expect(log[1].headers.authorization).toBeUndefined();
  expect(filePolls).toBe(2);
  expect(url).toBe("https://asset.imagine.art/processed/file");
  const model = getModel("imagineart-2.0-edit")!;
  await adapter.submit({ model, route: model.routes[0], generationId: "edit", input: { prompt: "Snow", images: [url], extra: { model: "other" } } });
  expect(JSON.parse(submits()[0].bytes.toString())).toEqual({ model: model.id, input: { prompt: "Snow", image_urls: [url] } });
  expect(log.filter((r) => r.path.startsWith("/v1")).every((r) => r.headers.authorization === "Bearer owner-imagine-env")).toBe(true);
}, 10_000);

it("uses the video endpoint with a portrait, voice and the required resolution", async () => {
  const model = getModel("imagineart-frame-1.0")!;
  const input = { prompt: "", images: ["https://example.org/a"], audio: "https://example.org/b", resolution: "720p" };
  const job = await adapter.submit({ model, route: model.routes[0], generationId: "talk", input });
  expect(job.meta?.kind).toBe("video");
  expect(submits()[0].path).toBe("/v1/video/generate");
  expect(JSON.parse(submits()[0].bytes.toString())).toEqual({ model: model.id, input: { image_url: input.images[0], audio_url: input.audio, resolution: "720p" } });
});

it.each(["lost", 500, 429, 401] as const)("never repeats a paid POST after %s", async (response) => {
  submission = response;
  const id = start();
  await vi.waitFor(() => expect(row(id).status).toBe("failed"));
  await globalThis.__fuobeRunner!.tick();
  expect(row(id).error).toMatch(response === 401 ? /key/ : response === 429 ? /busy/ : /history/);
  expect(gens.getGeneration(id)?.notBilled).toBe(response === 401 || response === 429 ? true : undefined);
  expect(submits()).toHaveLength(1);
});

it("restarts from the saved ID and kind, backs off on 429 and 500, saves both results without sending a key", async () => {
  status = [429, 500];
  const id = start();
  await vi.waitFor(() => expect(row(id).external_id).toBe("job"));
  expect(row(id).cost_usd).toBe(0.045);
  expect(JSON.parse(row(id).external_meta_json)).toMatchObject({ kind: "image" });
  stopRunner();
  gens.ensureRunner();
  await globalThis.__fuobeRunner!.tick();
  expect(log.some((r) => r.path.endsWith("/status"))).toBe(false);
  const allowPoll = () => db().prepare("UPDATE generations SET external_meta_json = json_remove(external_meta_json, '$.pollNext') WHERE id = ?").run(id);
  allowPoll();
  for (const misses of [1, 2]) {
    const before = Date.now();
    await globalThis.__fuobeRunner!.tick();
    const meta = JSON.parse(row(id).external_meta_json);
    expect(meta.pollMisses).toBe(misses);
    expect(meta.pollNext - before).toBeGreaterThanOrEqual(misses === 1 ? 7000 : 12000);
    await globalThis.__fuobeRunner!.tick();
    expect(log.filter((r) => r.path.endsWith("/status"))).toHaveLength(misses);
    allowPoll();
  }
  await globalThis.__fuobeRunner!.tick();
  expect(row(id).status).toBe("succeeded");
  const saved = JSON.parse(row(id).outputs_json);
  expect(saved).toHaveLength(2);
  for (const file of saved) expect(file.url).toMatch(/^\/api\/files\//);
  expect(submits()).toHaveLength(1);
  expect(log.filter((r) => r.path.startsWith("/out/")).map((r) => r.headers.authorization)).toEqual([undefined, undefined]);
});

it.each(["file:///secret", "https://127.1/a", "http://localhost/a", "https://u:p@example.org/a", "broken", "https://[::1]/x"])("refuses malformed or private media addresses (%s)", async (bad) => {
  upload = bad;
  await expect(adapter.prepareFile(TINY_PNG, "image/png", "pic.png")).rejects.toThrow();
  files = [bad];
  expect(await poll()).toMatchObject({ state: "failed" });
  expect(log).toHaveLength(2);
});

it("does not follow signed upload redirects or silently swap paid routes", async () => {
  upload = origin + "/redirect";
  await expect(adapter.prepareFile(TINY_PNG, "image/png", "pic.png")).rejects.toThrow(/307/);
  expect(log.some((r) => r.path === "/leak")).toBe(false);
  expect(() => gens.chooseRoute(image.routes, 0, [], undefined, false, "fal")).toThrow(/does not run/);
  expect(() => gens.chooseRoute(image.routes, 0, [{ file: "test.safetensors" }])).toThrow(/LoRA/);
});

it("preserves the old account choice when expanding the provider constraint", async () => {
  const { getRunOn, setRunOn } = await import("@/server/run-on");
  expect(getRunOn("old")).toEqual({ runOn: "key", runKey: "replicate" });
  setRunOn("old", { runOn: "key", runKey: "imagineart" });
  expect(getRunOn("old")).toEqual({ runOn: "key", runKey: "imagineart" });
});

it("maps queued, processing and failed jobs and rejects empty results", async () => {
  for (const [state, expected] of [["pending", "queued"], ["queued", "queued"], ["processing", "running"], ["failed", "failed"]]) {
    phase = state;
    expect((await poll()).state).toBe(expected);
  }
  phase = "completed";
  files = [];
  expect(await poll()).toMatchObject({ state: "failed", error: expect.stringContaining("no files") });
});

it("plans the documented inputs and refuses missing files, unsupported LoRAs and long prompts", () => {
  const base = { modelId: image.id, feature: "image", prompt: "Paper boats", engine: "cloud" as const };
  expect(() => gens.previewGeneration({ ...base, prompt: "x".repeat(2001) })).toThrow();
  expect(() => gens.previewGeneration({ ...base, loras: [{ file: "test.safetensors" }] })).toThrow(/LoRA/);
  expect(() => gens.previewGeneration({ ...base, modelId: "imagineart-2.0-edit" })).toThrow();
  const talk = { ...base, feature: "video", modelId: "imagineart-frame-1.0", prompt: "", inputs: { images: ["portrait"], audio: "voice" } };
  expect(gens.previewGeneration(talk).route.provider).toBe("imagineart");
  expect(() => gens.previewGeneration({ ...talk, inputs: { images: ["portrait"] } })).toThrow();
  const upscale = { ...base, feature: "video", modelId: "imagineart-video-upscale", prompt: "", inputs: { video: "clip" } };
  expect(gens.previewGeneration(upscale).route.provider).toBe("imagineart");
});

it("accepts the full prompt and scale only on the models that list them", () => {
  const video = { feature: "video", modelId: "kling-4.5", prompt: "x".repeat(52_000) };
  const image = { feature: "image", modelId: "imagineart-image-enhance", params: { scale: 16 } };
  for (const req of [video, image]) {
    expect(GenerationRequestSchema.safeParse(req).success).toBe(true);
    expect(GenerationRequestSchema.safeParse({ ...req, modelId: "nano-banana-pro" }).success).toBe(false);
  }
});

it("keeps shared models on the named key and uses ImagineArt alone in Auto", () => {
  const req = { feature: "image", modelId: "nano-banana-pro", prompt: "Ferns", engine: "cloud" as const };
  expect(gens.previewGeneration(req).providerId).toBe("fal");
  expect(gens.previewGeneration({ ...req, prefer: "imagineart" }).providerId).toBe("imagineart");
  expect(gens.previewGeneration({ ...req, prefer: "replicate" }).providerId).toBe("replicate");
  vi.stubEnv("FAL_KEY", "");
  vi.stubEnv("REPLICATE_API_TOKEN", "");
  try {
    expect(gens.imagineArtOnly()).toBe(true);
    expect(gens.previewGeneration({ ...req, params: { numOutputs: 3 } })).toMatchObject({ providerId: "imagineart", jobs: 3 });
    expect(() => gens.previewGeneration({ ...req, prefer: "fal" })).toThrow(/fal/i);
    expect(() => gens.previewGeneration({ ...req, modelId: "seedance-2-5", op: "extend", inputs: { video: "clip" } })).toThrow();
    expect(gens.previewGeneration({ ...req, modelId: "minimax-h3", inputs: { images: ["start"], endImage: "end" } }).route).toEqual({ provider: "imagineart", endpoint: "minimax-h3-frames" });
    expect(gens.previewGeneration({ ...req, modelId: "seedance-2-5", inputs: { videos: ["clip"] } }).route.endpoint).toBe("seedance-2.5-references");
  } finally {
    vi.unstubAllEnvs();
  }
});

it("finishes a 480p Kling draft with only its generation id", async () => {
  const model = getModel("kling-4.5")!;
  const route = model.routes.find((r) => r.op === "t2v")!;
  const job = await adapter.submit({ route, model, generationId: "draft", input: { prompt: "Ice", resolution: "480p", duration: 6 } });
  files = [origin + "/take.mp4"];
  const result = await adapter.poll({ model, route, externalId: job.externalId, meta: job.meta!, createdAt: Date.now() });
  if (result.state !== "succeeded") throw new Error(result.state);
  const draftId = result.outputs[0].draftId;
  expect(draftId).toBe("job");
  const params = { draftId, duration: 6, resolution: "1080p" };
  const finish = gens.previewGeneration({ feature: "video", modelId: model.id, op: "finalize", params });
  expect(finish.route.endpoint).toBe("kling-4.5-final");
  await adapter.submit({ model, route: model.routes.find((r) => r.op === "finalize")!, generationId: "final", input: { ...params, prompt: "Ice" } });
  expect(JSON.parse(submits()[1].bytes.toString())).toEqual({ model: "kling-4.5-final", input: { draft_id: draftId } });
});
