import "server-only";
import { createHash } from "node:crypto";
import type { AssistThread, ExternalTurn, PlannedJob } from "@/lib/assist";
import { getModel } from "@/lib/catalog";
import { webLinks } from "@/lib/assist";
import type { Connector } from "./connectors";

export const loopback = (url: string) => {
  try {
    const parsed = new URL(url);
    return ["https:", "http:"].includes(parsed.protocol) && ["127.0.0.1", "localhost", "[::1]"].includes(parsed.hostname);
  } catch {
    return false;
  }
};

function destination(url: string): string {
  try { return new URL(url).origin; } catch { return "Configured server"; }
}

/** Only the origin and enabled tools belong in the transcript. Bind the server-side decision
 * to the actual endpoint and current connector configuration without storing credentials. */
export function reviewTurn(t: AssistThread, connectors: Connector[], urls: string[]) {
  if (t.agent === "offline") return null;
  if (t.agent === "local" && urls.every(loopback)) return null;
  const turn: ExternalTurn = {
    provider: t.agent === "local" ? "Custom server" : t.agent === "claude" ? "Anthropic" : t.provider || "Hosted model",
    model: t.model || "Default model",
    endpoints: [...new Set(urls.map(destination))],
    connectors: connectors.map(c => ({ name: c.name, origin: destination(c.url), tools: c.tools })),
  };
  return { turn, stamp: reviewStamp([t.agent, t.projectId, t.scheduleId, t.effort, turn, urls, connectors]) };
}

export const reviewStamp = (scope: unknown) => createHash("sha256").update(JSON.stringify(scope)).digest("hex");

/** Automatic studio runs are restricted to operations we can positively identify as free and local. */
export function needsStudioReview(input: unknown, jobs: PlannedJob[], target: string): boolean {
  if (webLinks(input).length || !jobs.length) return true;
  return jobs.some(job => {
    if (job.error || job.estimate) return true;
    if (job.op === "memory" || job.demo) return false;
    if (job.costUsd !== 0 || !loopback(target)) return true;
    if (job.provider) return job.provider !== "comfyui";
    const routes = getModel(job.modelId)?.routes;
    return !routes?.length || routes.some(r => r.provider !== "comfyui");
  });
}

/** Some provider routes need publicly reachable input URLs, even for a private project. */
export function publicInputWarning(p: { providerId: string; model: { id: string }; op: string }) {
  return p.providerId === "replicate" && getModel(p.model.id)?.routes.some(
    r => r.op === p.op && r.provider === p.providerId && r.map?.publicLinks,
  ) ? { publicReferences: true } : {};
}
