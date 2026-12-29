/** Short, readable links open an introduction. The app-* address always goes straight to the editor. */
export interface AppDestination {
  slug: string;
  id: string;
  title: string;
  intro: string;
  input: string;
  detail: string;
  artwork: "face" | "camera" | "style" | "film" | "scene" | "light";
  media?: "video";
}

export const APP_DESTINATIONS: readonly AppDestination[] = [
  {
    slug: "angles", id: "app-angles", title: "Move the camera", input: "Scene photo", artwork: "camera",
    intro: "Explore a new viewpoint from one picture.", detail: "Choose the camera side, tilt and distance. Keep the subject clear of the frame edges for a wider turn.",
  },
  {
    slug: "ai-headshot-generator", id: "app-headshot-generator", title: "Make a portrait", input: "Portrait photo", artwork: "face",
    intro: "Start with a clear photo and choose a setting for a profile picture.", detail: "Choose a portrait style in the editor. Use a well-lit photo with your whole face visible.",
  },
  {
    slug: "color-grading", id: "app-color-grading", title: "Set the colour mood", input: "Source photo", artwork: "light",
    intro: "Try a film-inspired palette while keeping the composition.", detail: "Choose a colour treatment in the editor or open the grading desk to adjust a picture by hand.",
  },
  {
    slug: "ai-stylist", id: "app-ai-stylist", title: "Plan a look", input: "Your photo", artwork: "style",
    intro: "Fit a piece of clothing to a portrait and explore a second look.", detail: "Add the clothing reference in the editor. A second item can be a bag, pants or shoes.",
  },
  {
    slug: "transitions", id: "app-transitions", title: "Connect two shots", input: "Opening frame", artwork: "film",
    intro: "Turn two still frames into a moving transition.", detail: "Choose the closing frame and movement in the editor. Matching frame sizes helps the cut feel natural.",
  },
  {
    slug: "image-background-remover", id: "app-remove-background", title: "Cut out a subject", input: "Source photo", artwork: "scene",
    intro: "Isolate a person or product from the surroundings.", detail: "Use a photo with a clear edge around the subject. Review the output on both light and dark backgrounds.",
  },
  {
    slug: "video-background-remover", id: "app-video-background-remover", title: "Separate a clip", input: "Source video", artwork: "film", media: "video",
    intro: "Create a moving cutout from a short clip.", detail: "Start with a single subject in focus. Check the edges in motion before using the cutout in another scene.",
  },
  {
    slug: "face-swap", id: "app-face-swap", title: "Change a face", input: "Target photo", artwork: "face",
    intro: "Start with the scene you want to keep. Only use faces you have permission to edit.", detail: "Add a clear face reference in the editor. Matching the direction of light helps preserve the setting.",
  },
  {
    slug: "character-swap", id: "app-character-swap", title: "Change a character", input: "Scene photo", artwork: "scene",
    intro: "Keep the setting and cast another character in the frame.", detail: "Add a character reference in the editor. Use images you have permission to adapt.",
  },
  {
    slug: "expand-image", id: "app-expand-image", title: "Widen the frame", input: "Source photo", artwork: "scene",
    intro: "Extend the scene beyond the original picture.", detail: "Set the new frame shape in the editor. Leave enough background around the subject to guide the new edges.",
  },
  {
    slug: "meme-generator", id: "app-meme-generator", title: "Caption a picture", input: "Source photo", artwork: "scene",
    intro: "Pair a picture with your own punchline.", detail: "Review your caption in the editor and keep the text short enough to read on a phone.",
  },
  {
    slug: "outfit-swap", id: "app-outfit-swap", title: "Try another outfit", input: "Your photo", artwork: "style",
    intro: "Bring a new outfit into the same scene.", detail: "Add the clothing photo in the editor. Choose whether to change footwear or keep the existing shoes.",
  },
  {
    slug: "recast", id: "app-recast", title: "Recast a scene", input: "Performance video", artwork: "film", media: "video",
    intro: "Use a clip to guide the movement of a different character.", detail: "Add the character image in the editor. Get permission from the performer before using their likeness or movement.",
  },
  {
    slug: "relight", id: "app-relight", title: "Place a light", input: "Source photo", artwork: "light",
    intro: "Explore a different direction and colour of light.", detail: "Review the available lighting controls in the editor. Compare the result against the original photo before saving it.",
  },
  {
    slug: "skin-enhancer", id: "app-skin-enhancer", title: "Refine a portrait", input: "Portrait photo", artwork: "face",
    intro: "Adjust portrait detail while keeping the skin texture visible.", detail: "Choose the treatment in the editor. Compare the eyes, hairline and skin texture at full size.",
  },
];

export const appDestination = (slug: string) => APP_DESTINATIONS.find((item) => item.slug === slug);

export function openApp(item: AppDestination, file?: string, caption?: string) {
  const query = new URLSearchParams();
  if (file) {
    // Only an existing local library item can be handed off from an introduction.
    if (!/^\/api\/files\/(?:uploads|outputs)\/[\w.-]+\/[\w-]+\.[a-z0-9]+$/i.test(file) || file.includes("..")) return null;
    query.set(item.media ?? "image", file);
  }
  if (item.id === "app-meme-generator" && caption?.trim()) query.set("prompt", caption.trim());
  return "/apps/" + item.id + (query.size ? "?" + query.toString() : "");
}
