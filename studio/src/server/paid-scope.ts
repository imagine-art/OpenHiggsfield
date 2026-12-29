import "server-only";
import { AsyncLocalStorage } from "node:async_hooks";
import { isCloudProvider } from "@/lib/cloud-providers";

export interface PaidStep {
  provider: string;
  model: string;
  op: string;
  usd: number | null;
  jobs: number;
}

export class ReviewChanged extends Error {
  constructor() { super("This review expired, was used already, or the run changed. Review this run again before submitting."); }
}

export type PaidScope = <T>(fn: () => T) => T;
export const unrestricted: PaidScope = fn => fn();

const plans = new AsyncLocalStorage<Map<string, { jobs: number; usd: number | null }>>();
const key = (step: PaidStep) => JSON.stringify([step.provider, step.model, step.op]);

/** A tool that awaits work before it queues the steps can use only the reviewed models, providers and job counts. */
export function approvedSteps(steps: PaidStep[]): PaidScope {
  const allowed = new Map<string, { jobs: number; usd: number | null }>();
  for (const step of steps) {
    if (!isCloudProvider(step.provider)) continue;
    const row = allowed.get(key(step)) ?? { jobs: 0, usd: 0 };
    row.jobs += step.jobs;
    row.usd = row.usd === null || step.usd === null ? null : row.usd + step.usd;
    allowed.set(key(step), row);
  }
  return fn => plans.run(allowed, fn);
}

export function checkPaidStep(step: PaidStep) {
  const active = plans.getStore();
  if (!active || !isCloudProvider(step.provider)) return;
  const row = active.get(key(step));
  if (!row || row.jobs < step.jobs) throw new ReviewChanged();
  if (row.usd !== null) {
    if (step.usd === null || step.usd > row.usd + 1e-8) throw new ReviewChanged();
    row.usd -= step.usd;
  }
  row.jobs -= step.jobs;
}

/** Timers belonging to the whole studio must never inherit one tool's plan. */
export const outsidePaidReview: PaidScope = fn => plans.exit(fn);
