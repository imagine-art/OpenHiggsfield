// The studio rechecks every option against the active catalog, including links from elsewhere.
export type LaunchMode = "image" | "video" | "edit";
export const startModels = {
  image: [
    { id: "oss-z-image-turbo", name: "Z-Image Turbo" },
    { id: "oss-qwen-image", name: "Qwen Image" },
  ],
  video: [
    { id: "oss-wan22-5b", name: "Wan 2.2 5B" },
    { id: "oss-wan21-compact", name: "Wan 2.1 Compact" },
    { id: "oss-wan22-14b", name: "Wan 2.2 14B" },
  ],
  edit: [{ id: "oss-qwen-edit", name: "Qwen Edit 2511" }],
};
const imageShape = ["1:1", "4:3", "3:4", "16:9", "9:16", "3:2", "2:3", "21:9", "5:4", "4:5"];
export function startOptions(mode: LaunchMode, id: string) {
  const family = startModels[mode];
  const model = family.find(m => m.id === id) ?? family[0]!;
  return {
    model, family,
    shapes: mode === "video" ? ["16:9", "9:16", "1:1"] : mode === "image" ? imageShape : [],
    lengths: mode !== "video" ? [] : model.id === "oss-wan22-14b" ? [3, 5, 7] : [3, 5],
  };
}

export type StartDraft = { mode: LaunchMode; prompt: string; id: string; api?: boolean; aspect?: string; seconds?: number; image?: string };
export function startPath({ mode, prompt, id, api, aspect, seconds, image }: StartDraft) {
  if (image && !/^\/api\/files\/[\w/-]+\.(?:png|jpe?g|webp|avif|heic)$/i.test(image)) {
    throw new Error("Use a photo saved in this studio.");
  }
  if (mode === "edit" && !image) throw new Error("Choose the picture to edit.");
  if (mode === "image" && image) throw new Error("Choose Edit to use a starting picture.");
  const { model, shapes, lengths } = startOptions(mode, id);
  const params = new URLSearchParams(api ? undefined : { model: model.id });
  if (prompt.trim()) params.set("prompt", prompt.trim());
  if (image) params.set("image", image);
  if (aspect && shapes.includes(aspect)) params.set("aspect", aspect);
  if (seconds && lengths.includes(seconds)) params.set("seconds", String(seconds));
  return "/" + mode + "?" + params;
}

/** Preserve the studio's private upload address. No arbitrary network URL is accepted. */
export function startClipPath(action: "clip" | "remove", prompt: string, video: string | undefined) {
  if (!video || !/^\/api\/files\/(?:[\w-]+\/)*[\w-]+\.(?:mp4|m4v|mov|webm)$/i.test(video)) {
    throw new Error("Choose a video saved in this studio.");
  }
  const params = new URLSearchParams({ video });
  const text = prompt.trim();
  if (action === "remove" && text.length > 300) throw new Error("Describe the object in 300 characters or fewer.");
  if (text) params.set("prompt", text);
  if (action === "remove") return "/video-tools/remove-object?" + params;
  params.set("model", "fuobe-mixed-media");
  return "/video-edit?" + params;
}
