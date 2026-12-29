import type { GenerationRequest } from "./catalog/types";
import { isPaidReview, PAID_REVIEW_HEADER, paidTotal, PUBLIC_REFERENCE_NOTE } from "./paid-review";
import type { CloudProvider } from "./cloud-providers";

export interface RunQuote {
  provider: CloudProvider;
  model: string;
  outputs: number;
  usd: number | null;
  notes: string[];
  approval?: string;
}

/** Only a local plan, with no provider credentials or provider requests from the browser. */
export async function quoteRun(request: GenerationRequest, provider: CloudProvider, signal: AbortSignal): Promise<RunQuote> {
  const response = await fetch("/api/generations?preview=1", {
    method: "POST", headers: { "Content-Type": "application/json", [PAID_REVIEW_HEADER]: "quote" },
    body: JSON.stringify({ ...request, prefer: provider }), signal, redirect: "error",
  });
  const p = await response.json();
  if (!response.ok) throw new Error(p.error || "Unable to preview this run.");
  if (!p || p.demo || p.providerId !== provider || p.route?.provider !== provider || p.modelId !== request.modelId) {
    throw new Error("The model or provider changed. Check your selection.");
  }
  if (!Number.isSafeInteger(p.outputs) || p.outputs < 1 || typeof p.modelName !== "string" || !p.modelName.trim()
    || (p.notes != null && (!Array.isArray(p.notes) || !p.notes.every((n: unknown) => typeof n === "string")))) {
    throw new Error("The studio couldn't confirm the details of this run.");
  }
  const review: unknown = p.review;
  if (review !== undefined && (!isPaidReview(review) || review.lines.some(line => line.provider !== provider))) {
    throw new Error("The provider changed for a step. Review your model and provider in Settings.");
  }
  const notes: string[] = [...(p.notes ?? [])];
  if (review && review.lines.some(line => line.publicReferences)) notes.push(PUBLIC_REFERENCE_NOTE);
  const estimate = Number.isFinite(p.costUsd) && p.costUsd >= 0 ? p.costUsd : null;
  return {
    provider, model: p.modelName, outputs: p.outputs,
    usd: review ? paidTotal(review.lines) : estimate,
    notes: review && review.lines.length > 1 ? [...notes, "Includes " + review.lines.map(l => l.jobs + " × " + l.model).join(", ")] : notes,
    ...(review && { approval: review.id }),
  };
}
