import type { StudioConfig } from "@/components/studio/studio-context";
import type { ColabKind } from "./colab-transport";

/** Only the notebook’s fixed workflows can run. Keep unrelated hub modes out of a paired session. */
export function colabKind(config: Pick<StudioConfig, "feature" | "kind" | "ops">): ColabKind | null {
  const { feature, kind, ops } = config;
  if (feature === "image" && kind === "image" && ops.includes("t2i")) return "image";
  if (feature === "video" && kind === "video" && ops.includes("t2v")) return "video";
  if (feature === "upscale" && kind === "image") return "upscale";
  if (feature === "edit" && kind === "image" && ops.length === 1 && ops[0] === "edit") return "edit";
  if (feature === "audio" && kind === "audio" && ops.length === 1 && ops[0] === "music") return "audio";
  return null;
}
