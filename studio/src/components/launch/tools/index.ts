import { storyPages } from "./story";
import { videoPages } from "./video";
import { editPages } from "./edit";
import { imagePages } from "./image";
import type { ToolPage } from "./types";

export const groups: Record<string, ToolPage[]> = { image: imagePages, video: videoPages, edit: editPages, story: storyPages };
export const toolRoutes = Object.values(groups).flat();
const index = new Map(toolRoutes.map(o => [o.slug, o]));
export const toolFor = (slug: string) => index.get(slug);
