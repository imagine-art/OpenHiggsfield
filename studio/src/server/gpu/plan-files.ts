import "server-only";
import pins from "../../../workflows/comfyui/model-pins.json";
import type { FileKey, RequirementIndex } from "@/lib/gpu/types";

type Pin = { revision: string; sizeBytes: number; sha256?: string };
const byUrl: Record<string, Pin> = pins;
const cache = new WeakMap<RequirementIndex, RequirementIndex>();

/** The compact public index omits most safetensors digests. Supply them to the setup
 * guide and its terminal commands only when the pinned URL, revision and size agree. */
export function withPlanChecksums(index: RequirementIndex): RequirementIndex {
  const prior = cache.get(index);
  if (prior) return prior;
  const files = { ...index.files };
  for (const key of Object.keys(files) as FileKey[]) {
    const file = files[key];
    if (file.sha256) continue;
    const pin = byUrl[file.url];
    if (!pin?.sha256 || !/^[a-f0-9]{64}$/.test(pin.sha256) || pin.sizeBytes !== file.sizeBytes) continue;
    if (!/^[a-f0-9]{40}$/.test(pin.revision) || !file.url.startsWith("https://huggingface.co/")) continue;
    const revision = `/resolve/${pin.revision}/`;
    if (!file.pinnedUrl.includes(revision) || file.pinnedUrl !== file.url.replace("/resolve/main/", revision)) continue;
    files[key] = { ...file, sha256: pin.sha256 };
  }
  const result = { ...index, files };
  cache.set(index, result);
  return result;
}
