import type { StudioConfig } from "@/components/studio/studio-context";
import { EDIT_STUDIO, IMAGE_STUDIO, INPAINT_STUDIO, VIDEO_STUDIO } from "@/lib/studios";

// Personal studio entry points match the starterDefaults in /api/models. Keep the
// underlying catalog ranking available for manual selection and older recipes.
// A preset, a saved job, or a link with ?model= still owns its explicit choice.
function local(config: StudioConfig, id: string): StudioConfig {
  return { ...config, defaultModels: { ...config.defaultModels, open: id } };
}

export const localImage = local(IMAGE_STUDIO, "oss-z-image-turbo");
export const localEdit = local(EDIT_STUDIO, "oss-qwen-edit");
export const localInpaint = local(INPAINT_STUDIO, "oss-moss-anypaint");
export const localVideo = local(VIDEO_STUDIO, "oss-wan22-5b");
