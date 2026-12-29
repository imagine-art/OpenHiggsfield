import "server-only";
import { createHash, randomUUID } from "node:crypto";
import type { GenerationRequest } from "@/lib/catalog/types";
import { getModel } from "@/lib/catalog";
import { isCloudProvider } from "@/lib/cloud-providers";
import { PAID_REVIEW_HEADER, type PaidLine, type PaidReview } from "@/lib/paid-review";
import { db } from "./db";
import { approvedSteps, ReviewChanged, unrestricted, type PaidScope, type PaidStep } from "./paid-scope";
import { captureRun, previewChained } from "./generations";

/** Browser requests always require approval. Script/CLI callers using the programmatic API keep their existing contract. */
export const browserRun = (request: Request) => request.headers.has("origin") || request.headers.has("sec-fetch-site") || request.headers.has(PAID_REVIEW_HEADER);

const TTL = 10 * 60 * 1000;

function reviews() {
  const d = db();
  // A persisted single-use receipt works across server processes. No prompt, input, price or key is stored here.
  d.exec(`CREATE TABLE IF NOT EXISTS paid_reviews (id TEXT PRIMARY KEY, fingerprint TEXT NOT NULL, expires INTEGER NOT NULL);
          CREATE INDEX IF NOT EXISTS paid_reviews_expires ON paid_reviews(expires)`);
  return d;
}

/** Thrown inside the capture transaction. The one-use receipt is issued only after the rollback. */
class NeedsReview extends Error {
  constructor(private fingerprint: string, private lines: PaidLine[]) {
    super("Review this paid run before sending it to your provider.");
  }
  issue(): PaidReview {
    const d = reviews();
    const now = Date.now();
    const id = randomUUID();
    d.prepare("DELETE FROM paid_reviews WHERE expires <= ?").run(now);
    d.prepare("INSERT INTO paid_reviews (id, fingerprint, expires) VALUES (?, ?, ?)").run(id, this.fingerprint, now + TTL);
    return { id, lines: this.lines };
  }
}
export function paidRefusal(error: unknown): Response | null {
  const headers = { "Cache-Control": "no-store" };
  if (error instanceof NeedsReview) {
    return Response.json({ error: error.message, review: error.issue() }, { status: 409, headers: { ...headers, [PAID_REVIEW_HEADER]: "required" } });
  }
  if (error instanceof ReviewChanged) return Response.json({ error: error.message }, { status: 409, headers });
  return null;
}

export function reviewPlan(request: Request, account: string | undefined, draft: unknown, steps: PaidStep[]): PaidScope {
  if (!browserRun(request)) return unrestricted;
  const paid = steps.filter(s => isCloudProvider(s.provider));
  const byModel = new Map<string, PaidLine>();
  for (const { provider, model, op, jobs, usd } of paid) {
    if (!isCloudProvider(provider)) continue;
    const key = provider + "/" + model;
    const definition = getModel(model);
    const line: PaidLine = byModel.get(key) ?? { provider, model: definition?.name ?? model, jobs: 0, usd: 0 };
    if (provider === "replicate" && definition?.routes.some(r => r.provider === provider && r.op === op && r.map?.publicLinks)) {
      line.publicReferences = true;
    }
    line.jobs += jobs;
    line.usd = line.usd === null || usd === null || !Number.isFinite(usd) || usd < 0 ? null : line.usd + usd;
    byModel.set(key, line);
  }
  confirmLines(request, account, draft, steps, [...byModel.values()]);
  return approvedSteps(steps);
}

function confirmLines(request: Request, account: string | undefined, draft: unknown, steps: unknown, lines: PaidLine[]) {
  const supplied = request.headers.get(PAID_REVIEW_HEADER);
  if (!lines.length && !supplied) return;
  if (!lines.length) throw new ReviewChanged();
  const who = account ? ["account", account] : ["owner"];
  const fingerprint = createHash("sha256").update(JSON.stringify([who, new URL(request.url).pathname, draft, steps])).digest("hex");
  if (!supplied || supplied === "quote") throw new NeedsReview(fingerprint, lines);
  const used = reviews().prepare("DELETE FROM paid_reviews WHERE id = ? AND fingerprint = ? AND expires > ?").run(supplied, fingerprint, Date.now());
  if (used.changes !== 1) throw new ReviewChanged();
}

/** A single decision about several calls to the studio. The child receipts stay on the server.
 * Each call must still redeem its own fresh receipt against the captured generation rows. */
export function reviewBundle(request: Request, account: string | undefined, draft: unknown, quotes: (PaidReview | null)[]) {
  const steps = quotes.map(quote => quote?.lines ?? []);
  confirmLines(request, account, draft, steps, steps.flat());
}

/** Check every row, including secondary steps, before any part of the capture can be released. */
export function checkCaptured(request: Request, account: string | undefined, draft: unknown, run: { ids: string[]; settle: () => void }) {
  if (!browserRun(request)) return;
  try {
    const read = db().prepare("SELECT model_id AS model, provider, op, cost_usd AS usd, 1 AS jobs FROM generations WHERE id = ?");
    reviewPlan(request, account, draft, run.ids.map(id => read.get(id) as PaidStep));
  } catch (e) {
    run.settle();
    throw e;
  }
}

/** Synchronous generation starts only. A refusal rolls back project writes as well as the generation queue. */
export function reviewedRun<T>(request: Request | undefined, draft: unknown, start: () => T, account?: string): T {
  if (!request || !browserRun(request)) return start();
  const run = db().transaction(() => {
    const captured = captureRun(start);
    if (captured.value instanceof Promise) {
      captured.settle();
      throw new Error("This tool must finish planning before review.");
    }
    checkCaptured(request, account, draft, captured);
    return captured;
  })();
  run.start();
  return run.value;
}

export function quoteCaptured(request: Request, account: string | undefined, draft: unknown, start: () => unknown): PaidReview {
  if (request.headers.get(PAID_REVIEW_HEADER) !== "quote") throw new ReviewChanged();
  try {
    db().transaction(() => {
      checkCaptured(request, account, draft, captureRun(start));
      throw new ReviewChanged();
    })();
  } catch (e) {
    if (e instanceof NeedsReview) return e.issue();
    throw e;
  }
  throw new ReviewChanged();
}

/** Finish asynchronous planning before entering the short synchronous review transaction. */
export async function reviewedPlan<P, T>(request: Request, draft: unknown, plan: P | Promise<P>, start: (value: P) => T): Promise<T> {
  const value = await plan;
  return reviewedRun(request, draft, () => start(value));
}

/** Long-running tools plan their inputs before starting work in the background. */
export function reviewSteps(request: Request | undefined, draft: unknown, steps: { request: GenerationRequest; deps?: number }[]) {
  if (!request || !browserRun(request)) return unrestricted;
  return reviewPlan(request, undefined, draft, steps.map(step => {
    const p = previewChained(step.request, step.deps ?? 0);
    return { provider: p.providerId, model: p.model.id, op: p.op, usd: p.costUsd, jobs: p.jobs };
  }));
}
