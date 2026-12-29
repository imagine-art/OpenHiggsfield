import { afterAll, afterEach, beforeEach, expect, it, vi } from "vitest";
import { tempDir } from "./helpers/temp-dir";
import { CLOUD_PROVIDERS, type CloudProvider } from "@/lib/cloud-providers";
import { confirmToolRun, isPaidReview, listenForPaidReviews, PAID_REVIEW_HEADER } from "@/lib/paid-review";

process.env.FUOBE_DATA_DIR = tempDir("fuobe-paid-review-");
process.env.FUOBE_DEMO_MODE = "off";
process.env.FUOBE_CLOUD_PROVIDER = "auto";
process.env.FUOBE_ENGINE_MODE = "both";
process.env.COMFYUI_URL = "http://127.0.0.1:9";
const { db } = await import("@/server/db");
const { PROVIDERS } = await import("@/server/providers");
const { POST } = await import("@/app/api/generations/route");
const { POST: runCanvas } = await import("@/app/api/canvases/[id]/run/route");
const { createCanvas, getCanvas } = await import("@/server/canvas");
const { paidRefusal, reviewPlan } = await import("@/server/paid-review");
const { quoteRun } = await import("@/lib/run-review");

const base = "http://localhost:3000";
const path = "/api/generations";
const body = { modelId: "nano-banana-pro", feature: "image", engine: "cloud" as const, prompt: "Mountain lake at dawn" };
const sent: CloudProvider[] = [];
const configured = new Set<CloudProvider>();

for (const provider of CLOUD_PROVIDERS) {
  const adapter = PROVIDERS[provider];
  vi.spyOn(adapter, "isConfigured").mockImplementation(() => configured.has(provider));
  vi.spyOn(adapter, "prepareFile").mockImplementation(async () => { throw new Error("No uploads in this test"); });
  vi.spyOn(adapter, "submit").mockImplementation(async () => {
    sent.push(provider);
    return { externalId: "local-only", payload: {}, meta: {} };
  });
  vi.spyOn(adapter, "poll").mockResolvedValue({ state: "queued" });
}
const count = () => (db().prepare("SELECT COUNT(*) AS n FROM generations").get() as { n: number }).n;
const request = (target: string, data: unknown, review?: string) => new Request(base + target, {
  method: "POST",
  headers: { host: "localhost:3000", "content-type": "application/json", "sec-fetch-site": "same-origin", ...(review && { [PAID_REVIEW_HEADER]: review }) },
  body: JSON.stringify(data),
});

beforeEach(() => {
  sent.length = 0;
  for (const provider of CLOUD_PROVIDERS) configured.add(provider);
});

afterEach(() => {
  vi.unstubAllGlobals();
  for (const p of CLOUD_PROVIDERS) expect(PROVIDERS[p].prepareFile).not.toHaveBeenCalled();
});

afterAll(() => {
  clearInterval(globalThis.__fuobeRunner?.timer);
  clearInterval(globalThis.__fuobeRunner?.fastTimer);
  globalThis.__fuobeRunner = undefined;
  vi.restoreAllMocks();
});

it.each(CLOUD_PROVIDERS)("quotes and releases only the chosen %s job once", async provider => {
  const before = count();
  vi.stubGlobal("fetch", (url: string, init: RequestInit) => POST(new Request(base + url, init)));
  const quote = await quoteRun(body, provider, new AbortController().signal);
  expect(quote.approval).toBeTruthy();
  expect(quote.usd).toBeGreaterThan(0);
  expect(count()).toBe(before);
  expect(sent).toEqual([]);
  const draft = { ...body, prefer: provider, requestId: "composer-press" };
  const submit = (change = {}) => POST(request(path, { ...draft, ...change }, quote.approval));
  for (const change of [{ prompt: "A new prompt" }, { params: { numOutputs: 2 } }, { prefer: provider === "fal" ? "replicate" : "fal" }]) {
    const refused = await submit(change);
    expect(refused.status).toBe(409);
    expect(refused.headers.get(PAID_REVIEW_HEADER)).toBeNull();
    expect(count()).toBe(before);
  }
  const accepted = await submit();
  expect(accepted.status).toBe(201);
  expect((await accepted.json()).items[0].provider).toBe(provider);
  expect((await submit()).status).toBe(409);
  await vi.waitFor(() => expect(sent).toEqual([provider]));
  expect(count()).toBe(before + 1);
});

it("does not silently route a reviewed request to another connected provider", async () => {
  const before = count();
  const unconfirmed = await POST(request(path, body));
  expect(unconfirmed.status).toBe(409);
  const { review } = await unconfirmed.json();
  expect(isPaidReview(review)).toBe(true);
  expect(review.lines[0].provider).toBe("fal");
  expect(JSON.stringify(review)).not.toContain(body.prompt);
  configured.delete("fal");
  expect((await POST(request(path, body, review.id))).status).toBe(409);
  const missing = await POST(request(path, { ...body, prefer: "fal" }));
  expect(missing.ok).toBe(false);
  expect(count()).toBe(before);
  expect(sent).toEqual([]);
});

it("does not keep changes to a Canvas until the exact price and draft are approved", async () => {
  const before = count();
  const { id } = createCanvas();
  const url = "/api/canvases/" + id + "/run";
  const graph = { nodes: ["one", "two"].map((id, i) => ({
    id, type: "model", position: { x: 20 + i * 300, y: 0 }, data: { prompt: "Water", mediaKind: "image", modelId: "imagineart-2.0" },
  })), edges: [] };
  const submit = (review?: string, edited = false) => runCanvas(request(url, { graph, force: edited }, review), { params: Promise.resolve({ id }) });
  const first = await submit();
  const { review, error } = await first.json();
  expect(first.status, error).toBe(409);
  expect(review.lines).toMatchObject([{ provider: "imagineart", jobs: 2 }]);
  expect(review.lines[0].usd).toBeGreaterThan(0);
  expect((await submit(review.id, true)).status).toBe(409);
  expect(count()).toBe(before);
  expect(getCanvas(id)?.runs).toEqual({});
  expect(sent).toEqual([]);
  expect((await submit(review.id)).status).toBe(201);
  await vi.waitFor(() => expect(sent).toEqual(["imagineart", "imagineart"]));
  expect(Object.keys(getCanvas(id)!.runs)).toHaveLength(2);
});

it("binds an approval to one account, path, provider, price and ten-minute lifetime", async () => {
  const step = { model: body.modelId, provider: "fal", op: "t2i", jobs: 1, usd: 0.05 };
  const check = (id?: string, account = "viewer-A", target = path, change = {}) => reviewPlan(request(target, body, id), account, body, [{ ...step, ...change }]);
  const failure = await Promise.resolve().then(() => check()).catch(e => paidRefusal(e)?.json());
  const { id } = failure.review;
  expect(() => check(id, "viewer-B")).toThrow(/changed/);
  expect(() => check(id, "viewer-A", "/api/fly-around")).toThrow(/changed/);
  for (const change of [{ usd: 0.06 }, { usd: null }, { provider: "imagineart" }, { jobs: 2 }]) {
    expect(() => check(id, "viewer-A", path, change)).toThrow(/changed/);
  }
  db().prepare("UPDATE paid_reviews SET expires = 0 WHERE id = ?").run(id);
  expect(() => check(id)).toThrow(/expired/);
});

it("never resends on cancel, foreign origins, malformed details or an already reviewed run", async () => {
  vi.stubGlobal("window", { location: new URL(base + "/canvas") });
  const send = vi.fn().mockResolvedValue(new Response(null, { status: 201 }));
  const response = await POST(request(path, body));
  const init = { method: "POST", body: JSON.stringify(body) };
  const review = (url: string, res = response, change = {}) => confirmToolRun(res, url, { ...init, ...change }, send);
  const ask = vi.fn().mockResolvedValueOnce(false).mockResolvedValue(true);
  const stop = listenForPaidReviews(ask);
  try {
    expect((await review(path)).ok).toBe(false);
    await review("https://example.invalid/api/generations");
    await review(path, Response.json({ review: { id: "bad", lines: [] } }, { status: 409, headers: { [PAID_REVIEW_HEADER]: "required" } }));
    await review(path, response, { headers: { [PAID_REVIEW_HEADER]: "used" } });
    expect(ask).toHaveBeenCalledTimes(1);
    expect(send).not.toHaveBeenCalled();
    expect((await review(path)).ok).toBe(true);
    expect(send).toHaveBeenCalledExactlyOnceWith(base + path, expect.objectContaining({ ...init, redirect: "error" }));
    expect(send.mock.calls[0][1].headers.get(PAID_REVIEW_HEADER)).toBe((await response.json()).review.id);
    expect(sent).toEqual([]);
  } finally { stop(); }
});

it("protects Cinema takes, including a second press with the same review", async () => {
  const { createProject } = await import("@/server/cinema");
  const { POST: generate } = await import("@/app/api/cinema/projects/[id]/generate/route");
  const { id } = createProject({ name: "Rain glass" });
  const before = count();
  const input = { engine: "cloud", action: "generate", mode: "image", prompt: "An electric tram", settings: { camera: "modern", lens: "clean-sharp", focal: "50mm" }, batch: 1, aspectRatio: "16:9" };
  const make = (receipt?: string) => generate(request("/api/cinema/projects/" + id + "/generate", { input }, receipt), { params: Promise.resolve({ id }) });
  const first = await make();
  const { review, error } = await first.json();
  expect(first.status, error).toBe(409);
  expect(isPaidReview(review)).toBe(true);
  expect(sent).toEqual([]);
  expect(count()).toBe(before);
  expect((await make(review.id)).status).toBe(201);
  expect((await make(review.id)).status).toBe(409);
  await vi.waitFor(() => expect(sent).toEqual([review.lines[0].provider]));
  expect(count()).toBe(before + 1);
});

it("keeps concurrent background work inside each review after awaits, including the price ceiling", async () => {
  const { approvedSteps, checkPaidStep, outsidePaidReview } = await import("@/server/paid-scope");
  const step = { model: body.modelId, provider: "fal", op: "t2i", jobs: 1, usd: 0.07 };
  await Promise.all(CLOUD_PROVIDERS.map(provider => {
    const approved = { ...step, provider };
    return approvedSteps([approved])(async () => {
      await Promise.resolve();
      expect(() => checkPaidStep({ ...approved, provider: provider === "fal" ? "replicate" : "fal" })).toThrow(/changed/);
      expect(() => checkPaidStep({ ...approved, usd: 0.08 })).toThrow(/changed/);
      expect(() => checkPaidStep({ ...approved, usd: null })).toThrow(/changed/);
      expect(() => checkPaidStep({ ...approved, model: "switched-model" })).toThrow(/changed/);
      expect(() => checkPaidStep({ ...approved, jobs: 2 })).toThrow(/changed/);
      checkPaidStep(approved);
      expect(() => checkPaidStep(approved)).toThrow(/changed/);
      expect(() => outsidePaidReview(() => checkPaidStep(approved))).not.toThrow();
    });
  }));
});

it("keeps every training dataset and target in the review, with no archive or provider call", async () => {
  const { getTrainingTarget } = await import("@/lib/catalog/training");
  const { reviewTraining } = await import("@/server/training");
  const target = getTrainingTarget("fal-z-image")!;
  const ask = (approval?: string, files = ["a", "b"]) => reviewTraining(request("/api/elements/test/trainings", {}, approval), target, files, true);
  const denied = await Promise.resolve().then(() => ask()).catch(e => {
    const refusal = paidRefusal(e);
    if (!refusal) throw e;
    expect(refusal.status).toBe(409);
    return refusal.json();
  });
  expect(denied.review.lines[0]).toMatchObject({ provider: "fal", usd: target.costUsd });
  expect(() => ask(denied.review.id, ["a", "c"])).toThrow(/changed/);
  expect(() => ask(denied.review.id)).not.toThrow();
  expect(() => ask(denied.review.id)).toThrow(/changed/);
  expect(sent).toEqual([]);
});

it.each(["minimax-h3-lite", "minimax-h3-highspeed"])("discloses the fal.ai public upload for %s references before release", async model => {
  for (const op of ["ref2v", "t2v"]) {
    const step = { model, provider: "replicate", op, jobs: 1, usd: 0.07 };
    const refusal = await Promise.resolve().then(() => reviewPlan(request(path, {}), undefined, {}, [step])).catch(e => paidRefusal(e)?.json());
    expect(isPaidReview(refusal.review)).toBe(true);
    expect(!!refusal.review.lines[0].publicReferences).toBe(op === "ref2v");
  }
  expect(sent).toEqual([]);
});

it("holds every Chat plan step until one decision covers the fresh quotes and exact stored requests", async () => {
  const { addMessage, createThread, getMessage, setMessagePlan } = await import("@/server/chat/store");
  const { POST: answer } = await import("@/app/api/chat/threads/[id]/plans/[mid]/route");
  const { id } = createThread("owner", { kind: "chat", mature: false });
  const requests = (["fal", "replicate"] as const).map(prefer => ({ ...body, prefer, feature: "chat" }));
  const { id: mid } = addMessage("owner", id, "assistant", "Two takes", null, {
    summary: "Two takes", status: "ready", ids: [], errors: [], requests,
    jobs: requests.map(r => ({ modelId: r.modelId, modelName: r.modelId, prompt: r.prompt, kind: "image", count: 1, price: null })),
  });
  const current = () => getMessage("owner", id, mid)!.plan!;
  const first = current();
  const send = (receipt?: string) => answer(request("/api/chat/threads/" + id + "/plans/" + mid, { ok: true }, receipt),
    { params: Promise.resolve({ id, mid }) });
  const before = count();
  const held = await send();
  expect(held.status).toBe(409);
  expect(held.headers.get(PAID_REVIEW_HEADER)).toBe("required");
  const { review } = await held.json();
  expect(isPaidReview(review)).toBe(true);
  expect(review.lines.map((l: { provider: string }) => l.provider)).toEqual(["fal", "replicate"]);
  expect(current().status).toBe("ready");
  expect(count()).toBe(before);
  setMessagePlan("owner", id, mid, { ...first, requests: requests.map((r, i) => i ? { ...r, prompt: "A different picture" } : r) });
  expect((await send(review.id)).status).toBe(409);
  expect(count()).toBe(before);
  expect(sent).toEqual([]);
  setMessagePlan("owner", id, mid, first);
  expect((await send(review.id)).status).toBe(200);
  expect(current().errors).toEqual([]);
  expect(current().ids).toHaveLength(2);
  expect((await send(review.id)).status).toBe(409);
  expect(count()).toBe(before + 2);
  await vi.waitFor(() => expect(sent.toSorted()).toEqual(["fal", "replicate"]));
});

it("uses the open planner for local installs with no paid adapter", async () => {
  configured.clear();
  const { planMake } = await import("@/server/chat/make");
  const before = count();
  const result = await planMake(request("/api/chat/threads/example/reply", {}), "owner", "Make a poster for a tea shop", null);
  expect(result?.plan.requests[0]?.modelId).toMatch(/^oss-/);
  expect(count()).toBe(before);
  expect(sent).toEqual([]);
});
