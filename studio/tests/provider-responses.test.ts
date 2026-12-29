import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { MODELS, getModel, getPreset } from "@/lib/catalog";
import { IMAGINEART_SPECS } from "@/lib/catalog/imagineart.generated";
import { planGeneration } from "@/lib/catalog/plan";
import { operationOutput, type MediaKind, type ModelRoute } from "@/lib/catalog/types";
import { tempDir } from "./helpers/temp-dir";
import { documentedAnswer, SCHEMA_INDEX } from "./helpers/provider-schemas";

process.env.FUOBE_DATA_DIR = tempDir("fuobe-provider-responses-");
const keys = await import("@/server/provider-keys");
const http = await import("@/server/remote-fetch");
const { falProvider: fal, testFalKey } = await import("@/server/providers/fal");
const { replicateProvider: replicate, testReplicateKey } = await import("@/server/providers/replicate");
const { imagineartProvider: imagine } = await import("@/server/providers/imagineart");
const { zip } = await import("@/server/zip");

const marker = "offline-redaction-marker";
const image = "https://media.example.invalid/test.png";
const video = "https://media.example.invalid/test.mp4";
const audio = "https://media.example.invalid/test.mp3";
const mesh = "https://media.example.invalid/test.glb";
const url = "https://queue.fal.run/example/image/requests/job";
const meta = { statusUrl: url + "/status", responseUrl: url, cancelUrl: url + "/cancel" };
const model = getModel("nano-banana-pro")!;
const poll = (route: ModelRoute) => ({ model, route, externalId: "job", meta, createdAt: 1 });

beforeEach(() => {
  vi.spyOn(keys, "cloudKey").mockReturnValue(marker);
  vi.stubGlobal("fetch", vi.fn(() => { throw new Error("Unexpected network request"); }));
  vi.spyOn(http, "fetchPublic").mockRejectedValue(new Error("Unexpected public request"));
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

// Use the full saved output schema where present. Other snapshots describe inputs only.
// Exercise their provider envelopes and special result types with local examples.
function answer(provider: "fal" | "replicate", route: ModelRoute, kind: MediaKind): unknown {
  const endpoint = route.endpoint.split(":")[0];
  if (SCHEMA_INDEX[provider].includes(endpoint)) return documentedAnswer(provider, endpoint);
  if (route.op === "song-stems") return { zip_url: "https://media.example.invalid/stems.zip" };
  if (kind === "text") return { text: "Example" };
  const file = { image, audio, video, model3d: mesh }[kind];
  if (provider === "replicate") return kind === "image" ? [file] : file;
  if (route.op === "face-mosaic") return { masks: [{ url: file }] };
  if (route.op === "separate-audio") return { vocals: { url: file } };
  if (route.op === "layers") return { layers: [{ name: "Foreground", image: { url: file } }] };
  if (route.op === "text-layers") return { image: { url: file }, text_containers: [{ text: "Example" }] };
  if (kind === "image") return { images: [{ url: file }] };
  return { [kind === "model3d" ? "model_glb" : kind]: { url: file } };
}

for (const entry of MODELS) {
  for (const route of entry.routes) {
    const provider = route.provider;
    if (route.chained || (provider !== "fal" && provider !== "replicate")) continue;
    it(provider + " collects " + entry.id + " " + route.op + " from " + route.endpoint, async () => {
      const kind = operationOutput(route.op, entry.kind);
      const result = answer(provider, route, kind);
      const wire = vi.fn(async (path: string, init?: RequestInit) => {
        if (route.op === "song-stems" && path === (result as { zip_url: string }).zip_url) {
          expect(new Headers(init?.headers).has("authorization")).toBe(false);
          return new Response(new Uint8Array(zip([{ name: "vocals.mp3", data: Buffer.from("ID3fixture") }])));
        }
        expect(init?.redirect).toBe("error");
        if (provider === "replicate") {
          expect(path).toBe("https://api.replicate.com/v1/predictions/job");
          return Response.json({ status: "succeeded", output: result });
        }
        if (path === meta.statusUrl + "?logs=1") return Response.json({ status: "COMPLETED" });
        expect(path).toBe(meta.responseUrl);
        return Response.json(result);
      });
      vi.stubGlobal("fetch", wire);
      const state = await (provider === "replicate" ? replicate : fal).poll({ ...poll(route), model: entry });
      if (state.state !== "succeeded") throw new Error(JSON.stringify(state));
      expect(state.outputs.length).toBeGreaterThan(0);
      for (const output of state.outputs) {
        expect(output.kind).toBe(kind);
        expect(output.url.length).toBeGreaterThan(0);
      }
      expect(wire).toHaveBeenCalledTimes(provider === "replicate" ? 1 : route.op === "song-stems" ? 3 : 2);
    });
  }
}

it("submits every saved ImagineArt schema, checks the actual wire body, then collects that job by ID", async () => {
  const visited = new Set<string>();
  for (const entry of MODELS) for (const route of entry.routes) {
    if (route.provider !== "imagineart") continue;
    const spec = IMAGINEART_SPECS.find(item => item.id === route.endpoint)!;
    const f = spec.fields;
    const inputs = {
      images: f.image_url || f.image_urls || f.reference_image_urls ? [image] : [],
      endImage: route.op === "flf2v" ? image : undefined,
      audio: f.audio_url && audio, video: f.video_url && video,
      videos: f.reference_video_urls && [video], audios: f.reference_audio_urls && [audio],
    };
    const params = {
      aspectRatio: f.aspect_ratio?.values?.[0], resolution: f.resolution?.values?.[0],
      duration: f.duration?.min ?? Number(f.duration?.values?.[0] ?? 5),
      generateAudio: true, draftId: "test_draft", extra: { scale: "16", style: "mist" },
    };
    const prompt = f.prompt ? "A garden scene" : "";
    const plan = planGeneration({ modelId: entry.id, feature: entry.kind, op: route.op, inputs, prompt, params, prefer: "imagineart" }, getModel, getPreset);
    const input = { ...plan.params, ...inputs, prompt: plan.prompt };
    const file = spec.type === "video" ? video : image;
    const wire = vi.mocked(http.fetchPublic);
    wire.mockClear().mockResolvedValueOnce(Response.json({ data: { id: "test_job" } }))
      .mockResolvedValueOnce(Response.json({ data: { status: "completed", [spec.type + "s"]: [{ url: file }] } }));
    const job = await imagine.submit({ route, model: entry, generationId: "sample", input });
    const [path, init] = wire.mock.calls[0];
    expect(path).toBe("https://api.imagine.art/v1/" + spec.type + "/generate");
    expect(init?.method).toBe("POST");
    const body = JSON.parse(String(init?.body));
    expect(body).toEqual(job.payload);
    expect(body.model).toBe(route.endpoint);
    for (const [name, field] of Object.entries(f)) {
      if (field.required) expect(body.input, route.endpoint).toHaveProperty(name);
    }
    expect(Object.keys(body.input).every(name => Object.hasOwn(f, name))).toBe(true);
    expect(job).toMatchObject({ externalId: "test_job", meta: { kind: spec.type } });
    const state = await imagine.poll({ model: entry, route, externalId: job.externalId, meta: job.meta!, createdAt: 1 });
    expect(state).toMatchObject({ state: "succeeded", outputs: [{ kind: spec.type, url: file }] });
    expect(wire.mock.calls[1][0]).toBe("https://api.imagine.art/v1/generations/test_job/status");
    expect(wire).toHaveBeenCalledTimes(2);
    visited.add(route.endpoint);
  }
  expect(visited).toEqual(new Set(IMAGINEART_SPECS.map(s => s.id)));
});

it.each([fal, replicate, imagine])("$label rejects missing or invalid IDs and submits only once", async adapter => {
  const route = model.routes.find(r => r.provider === adapter.id && r.op === "t2i")!;
  const wire = vi.fn().mockResolvedValue(Response.json({ id: "../wrong", data: {} }));
  vi.stubGlobal("fetch", wire);
  vi.mocked(http.fetchPublic).mockImplementation(wire);
  await expect(adapter.submit({ generationId: "sample", model, route, input: { prompt: "Test" } })).rejects.toThrow(/receipt|invalid/);
  expect(wire).toHaveBeenCalledTimes(1);
});

it.each([fal, replicate, imagine])("$label withholds progress and failure text containing credentials", async adapter => {
  const route = model.routes.find(r => r.provider === adapter.id && r.op === "t2i")!;
  const message = marker + " 47%";
  const wire = vi.fn();
  vi.stubGlobal("fetch", wire);
  vi.mocked(http.fetchPublic).mockImplementation(wire);
  wire.mockResolvedValueOnce(Response.json({ status: adapter === fal ? "IN_PROGRESS" : "processing", logs: adapter === fal ? [{ message }] : message, data: { status: "processing" } }))
    .mockResolvedValueOnce(Response.json({ status: adapter === fal ? "COMPLETED" : "failed", error: marker, data: { status: "failed", error: { message } } }))
    .mockResolvedValueOnce(Response.json({}));
  const progress = await adapter.poll(poll(route));
  expect(progress).toMatchObject({ state: "running", ...(adapter !== imagine && { progress: 0.47 }) });
  const failure = await adapter.poll(poll(route));
  expect(failure).toMatchObject({ state: "failed" });
  expect(JSON.stringify([progress, failure])).not.toContain(marker);
  if (adapter !== fal) wire.mockReset().mockResolvedValueOnce(Response.json({}));
  else wire.mockResolvedValueOnce(Response.json({}));
  expect(await adapter.poll(poll(route))).toMatchObject({ state: "failed" });
});

it("does not accept a video in place of an ImagineArt still", async () => {
  const route = model.routes.find(r => r.provider === "imagineart" && r.op === "t2i")!;
  vi.mocked(http.fetchPublic).mockResolvedValueOnce(Response.json({ data: { status: "completed", videos: [{ url: video }] } }));
  expect(await imagine.poll(poll(route))).toMatchObject({ state: "failed", error: expect.stringContaining("no image") });
});

it("rejects malformed Replicate accounts and requests no redirects during key checks", async () => {
  const wire = vi.fn().mockResolvedValueOnce(Response.json({})).mockResolvedValueOnce(Response.json({}, { status: 404 }));
  vi.stubGlobal("fetch", wire);
  expect(await testReplicateKey(marker)).toMatchObject({ ok: false, reason: "odd" });
  expect(await testFalKey(marker)).toMatchObject({ ok: true });
  expect(wire.mock.calls.map(([, init]) => init.redirect)).toEqual(["error", "error"]);
});
