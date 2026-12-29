import { NEUTRAL } from "@/lib/grade";
import { storedPath } from "@/lib/share";
import type { Generation, GenerationRequest } from "@/lib/catalog/types";

/** Match the image slider's chronological order without ever comparing different media types. */
export function compareClips<T extends Pick<Generation, "createdAt" | "outputs" | "status">>(runs: T[]): [T, T] | null {
  if (runs.length !== 2 || runs.some((g) => g.status !== "succeeded" || g.outputs[0]?.kind !== "video")) return null;
  return runs[0].createdAt <= runs[1].createdAt ? [runs[0], runs[1]] : [runs[1], runs[0]];
}

export const localFile = (url: string) => !!storedPath(url) && !/[?#]/.test(url);

function inputsFor(request: GenerationRequest) {
  const files = Object.entries(request.inputs ?? {}).flatMap(([slot, source]) =>
    (Array.isArray(source) ? source : [source]).map((url, index) => ({
      slot, index, url: typeof url === "string" && localFile(url) ? url : null,
    })),
  );
  // The recipe is for the person who made the take. It must not contain account data, signed
  // download URLs or arbitrary provider options. Preserve each original slot and array index.
  const { extra, ...params } = request.params ?? {};
  const localGrade = request.op === "grade" ? extra?.grade : undefined;
  const grade = localGrade && typeof localGrade === "object"
    ? Object.fromEntries(Object.entries(localGrade).filter(([key, value]) => Object.hasOwn(NEUTRAL, key) && Number.isFinite(value)))
    : undefined;
  return {
    model: request.modelId, feature: request.feature, operation: request.op, engine: request.engine,
    prompt: request.prompt, negativePrompt: request.negativePrompt, files, params,
    preset: request.presetId, strength: request.presetStrength, options: request.presetOptions, mix: request.mix,
    adapters: request.loras?.map(({ file, version, strength, trigger, target, weightName }) => ({ file, version, strength, trigger, target, weightName })),
    adaptersOff: request.lorasOff, requestedOutputs: request.askedOutputs,
    grade, hasProviderOptions: !!extra && Object.keys(extra).some((key) => key !== "grade" || !grade),
  };
}

export function takeRecord(g: Pick<Generation, "id" | "createdAt" | "request" | "made">) {
  const request = g.request;
  return {
    version: 1, id: g.id, createdAt: g.createdAt,
    requested: request.asked ? inputsFor(request.asked) : undefined,
    sent: inputsFor(request),
    made: g.made && { aspectRatio: g.made.aspectRatio, resolution: g.made.resolution, duration: g.made.duration, seed: g.made.seed },
  };
}
