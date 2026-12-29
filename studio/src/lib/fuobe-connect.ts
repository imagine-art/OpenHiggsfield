import { BRAND } from "./brand";

export const FUOBE_CONNECT = {
  name: "Connect",
  gitUrl: `${BRAND.repo}/tree/main/integrations/fuobe-connect`,
  folder: "fuobe-connect",
} as const;

/** Its answer at GET /fuobe/connect. */
export const isConnectAnswer = (answer: unknown): boolean => !!answer && typeof answer === "object" && Number((answer as { connect?: unknown }).connect) >= 1;

/** "abcd efgh" → "ABCD-EFGH" as the person types it (null until it is a whole code). */
export function pairCode(input: string): string | null {
  const s = input.toUpperCase().replace(/[\s-]/g, "");
  return /^[A-HJKMNP-Z2-9]{8}$/.test(s) ? `${s.slice(0, 4)}-${s.slice(4)}` : null;
}

/** One ComfyUI paired with this person, as /api/gpu/paired lists it. */
export interface PairedComfy {
  id: string;
  name: string;
  createdAt: number;
  lastUsedAt: number | null;
  facts: { device?: string; vramBytes?: number; version?: string };
}

/** Heard from in the last minute. */
export const pairedOnline = (p: Pick<PairedComfy, "lastUsedAt">, now: number): boolean => !!p.lastUsedAt && now - p.lastUsedAt < 60_000;
