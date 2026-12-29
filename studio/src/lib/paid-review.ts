import { isCloudProvider, type CloudProvider } from "./cloud-providers";

export const PAID_REVIEW_HEADER = "x-fuobe-paid-review";
export const PUBLIC_REFERENCE_NOTE = "This Replicate model requires public links. Your reference files will be uploaded to fal.ai using your fal.ai key. Anyone with a link can read that file.";
export interface PaidLine {
  provider: CloudProvider;
  model: string;
  jobs: number;
  usd: number | null;
  publicReferences?: true;
}
export interface PaidReview {
  id: string;
  lines: PaidLine[];
}

export function isPaidReview(value: unknown): value is PaidReview {
  const review = value as Partial<PaidReview> | null;
  return !!review && typeof review.id === "string" && /^[a-f0-9-]{36}$/.test(review.id)
    && Array.isArray(review.lines) && review.lines.length > 0
    && review.lines.every(line => line && isCloudProvider(line.provider)
      && typeof line.model === "string" && line.model.trim()
      && (line.publicReferences === undefined || (line.provider === "replicate" && line.publicReferences === true))
      && Number.isSafeInteger(line.jobs) && line.jobs > 0
      && (line.usd === null || (Number.isFinite(line.usd) && line.usd >= 0)));
}

export function paidTotal(lines: PaidLine[]) {
  return lines.some(line => line.usd === null) ? null : lines.reduce((total, line) => total + (line.usd ?? 0), 0);
}

type Prompt = (review: PaidReview) => Promise<boolean>;
let ask: Prompt | undefined;

export function listenForPaidReviews(prompt: Prompt) {
  ask = prompt;
  return () => { if (ask === prompt) ask = undefined; };
}

/** A specialist tool's first request was rolled back. Only a click can release this same draft, once. */
export async function confirmToolRun(response: Response, input: RequestInfo | URL, init: RequestInit | undefined, send: typeof fetch): Promise<Response> {
  if (!ask || response.status !== 409 || response.headers.get(PAID_REVIEW_HEADER) !== "required" ||
      input instanceof Request || init?.method?.toUpperCase() !== "POST" ||
      (init.body !== undefined && typeof init.body !== "string") || init.signal?.aborted) return response;
  const url = new URL(input.toString(), window.location.href);
  if (url.origin !== window.location.origin || !url.pathname.startsWith("/api/")) return response;
  const headers = new Headers(init.headers);
  if (headers.has(PAID_REVIEW_HEADER)) return response;
  const resend = { ...init, headers, redirect: "error" as const };
  const body = await response.clone().json().catch(() => null);
  if (!isPaidReview(body?.review)) return response;
  if (!(await ask(body.review)) || resend.signal?.aborted) {
    return Response.json({ error: "Cancelled before sending anything to the provider." }, { status: 409 });
  }
  headers.set(PAID_REVIEW_HEADER, body.review.id);
  return send(url.href, resend);
}
