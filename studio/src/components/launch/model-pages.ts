import type { LaunchMode } from "@/lib/launch-draft";

// Title edges and primary control dimensions at the two design widths.
export type ModelLayout = [number, number, number, number, number, number, number, number, number, number, number];
export type ModelEntry = {
  slug: string;
  title: string;
  mode: LaunchMode;
  model: string;
  cloudName: string;
  missing: string;
  sample: string;
  desktop: ModelLayout;
  mobile: ModelLayout;
};
export const modelPages: ModelEntry[] = [
  {
    slug: "chatgpt-image-2-6", title: "GPT Image", mode: "image",
    model: "gpt-image-2-5", cloudName: "GPT Image 2.5 Flare", missing: "2.6",
    sample: "A miniature railway carved into one apple, macro photograph",
    desktop: [532, 408, 375, 64, 56, 524, 548, 192, 48, 18, 12],
    mobile: [90, 357, 211, 36, 32, 101, 483, 188, 48, 16, 12],
  },
  {
    slug: "claude-ai-image-generator", title: "Write a visual brief", mode: "image",
    model: "", cloudName: "", missing: "Claude",
    sample: "Describe a print studio in one wide shot, with paper drying from the ceiling",
    desktop: [372, 172, 696, 112, 48, 565, 572, 121, 17, 14, 0],
    mobile: [16, 132, 358, 160, 36, 67, 624, 121, 17, 14, 0],
  },
  {
    slug: "claude-ai-video-generator", title: "Write a motion brief", mode: "video",
    model: "", cloudName: "", missing: "Claude",
    sample: "A small sailboat enters a bright harbor, slow forward tracking shot",
    desktop: [375, 172, 691, 56, 48, 145, 507, 173, 44, 14, 8],
    mobile: [16, 132, 358, 80, 36, 81, 489, 173, 44, 14, 8],
  },
  {
    slug: "gemini-omni-flash", title: "Gemini Omni Flash", mode: "video",
    model: "gemini-omni-flash", cloudName: "Gemini Omni Flash 1.1", missing: "",
    sample: "A model lighthouse signals through mist as the camera circles the bay",
    desktop: [389, 620, 661, 128, 56, 629, 780, 183, 56, 18, 12],
    mobile: [48, 534, 295, 62, 24, 110, 628, 170, 56, 16, 12],
  },
  {
    slug: "gpt-image-2.5", title: "GPT Image 2.5", mode: "image",
    model: "gpt-image-2-5", cloudName: "GPT Image 2.5 Flare", missing: "",
    sample: "A blue hour architectural photograph of a public swimming pool",
    desktop: [355, 132, 729, 64, 56, 903, 765, 120, 80, 18, 12],
    mobile: [16, 132, 358, 96, 40, 266, 668, 96, 80, 16, 12],
  },
  {
    slug: "grok-imagine", title: "Grok Imagine", mode: "image",
    model: "grok-imagine-image-2", cloudName: "Grok Imagine Image 2.0", missing: "",
    sample: "A courier bicycle in a night market, luminous green signs without text",
    desktop: [249, 168, 941, 112, 48, 613, 300, 214, 52, 16, 16],
    mobile: [16, 168, 358, 108, 28, 94, 296, 202, 40, 14, 12],
  },
  {
    slug: "grok-imagine-1.5", title: "Grok Video 1.5", mode: "video",
    model: "grok-imagine-video-1-5", cloudName: "Grok Imagine Video 1.5", missing: "",
    sample: "A camera glides through an open rehearsal room as curtains lift",
    desktop: [64, 294, 392, 112, 48, 64, 494, 181, 48, 16, 12],
    mobile: [16, 116, 344, 96, 40, 16, 308, 188, 48, 16, 12],
  },
  {
    slug: "happy-wan", title: "Wan lab", mode: "video",
    model: "wan-2-6", cloudName: "Wan 2.6", missing: "",
    sample: "Tiny fabric pennants ripple above an open courtyard",
    desktop: [534, 574, 372, 126, 16, 529, 796, 134, 40, 14, 10],
    mobile: [85, 257, 220, 75, 16, 128, 424, 134, 40, 14, 10],
  },
  {
    slug: "ideogram-4-5-intro", title: "Ideogram 4.5", mode: "image",
    model: "ideogram-4-5", cloudName: "Ideogram 4.5", missing: "",
    sample: "A letterpress book jacket with the title Coastline in navy type",
    desktop: [341, 358, 758, 64, 56, 632, 494, 176, 48, 16, 12],
    mobile: [96, 314, 198, 64, 30, 107, 482, 176, 48, 16, 12],
  },
  {
    slug: "kling", title: "Kling motion studio", mode: "video",
    model: "kling-4", cloudName: "Kling 4.0", missing: "",
    sample: "A red rowboat drifts toward a stone arch under the morning sun",
    desktop: [389, 242, 662, 128, 56, 381, 474, 678, 116, 16, 16],
    mobile: [20, 156, 350, 96, 40, 28, 412, 334, 168, 16, 16],
  },
  {
    slug: "kling/4", title: "Kling 4", mode: "video",
    model: "kling-4", cloudName: "Kling 4.0", missing: "",
    sample: "An artisan raises a clay vase from a spinning wheel in one steady shot",
    desktop: [516, 600, 408, 112, 48, 567, 760, 102, 40, 14, 10],
    mobile: [41, 650, 308, 80, 36, 42, 776, 102, 40, 14, 10],
  },
  {
    slug: "kling/4-5", title: "Compare Kling models", mode: "video",
    model: "kling-4", cloudName: "Kling 4.0", missing: "4.5",
    sample: "A slow pull back from a mosaic window into a tiled courtyard",
    desktop: [282, 628, 876, 56, 48, 633, 820, 174, 40, 14, 10],
    mobile: [16, 612, 358, 64, 30, 108, 780, 174, 40, 14, 10],
  },
  {
    slug: "magi/2", title: "Motion takes", mode: "video",
    model: "", cloudName: "", missing: "Magi 2",
    sample: "A snow globe spins on a table under dim amber light",
    desktop: [360, 644, 721, 56, 48, 592, 756, 131, 40, 14, 10],
    mobile: [16, 564, 358, 64, 30, 67, 700, 131, 40, 14, 10],
  },
  {
    slug: "magi/2-5", title: "Motion studies", mode: "video",
    model: "", cloudName: "", missing: "Magi 2.5",
    sample: "Tall reeds lean together as a boat slips past, overhead camera",
    desktop: [492, 604, 457, 112, 48, 531, 820, 124, 40, 14, 10],
    mobile: [51, 548, 289, 64, 30, 16, 712, 358, 40, 14, 10],
  },
  {
    slug: "meta-muse/image-2", title: "Plan a still", mode: "image",
    model: "", cloudName: "", missing: "Muse Image 2",
    sample: "Top view of a library skylight, diagonal bands of pale lemon and green",
    desktop: [414, 311, 612, 144, 64, 640, 529, 161, 40, 14, 10],
    mobile: [49, 301, 292, 64, 30, 115, 451, 161, 40, 14, 10],
  },
  {
    slug: "meta-muse/video-2", title: "Plan a clip", mode: "video",
    model: "", cloudName: "", missing: "Muse Video 2",
    sample: "A cedar shutter swings open and morning light spills into a workshop",
    desktop: [485, 608, 470, 112, 48, 568, 792, 130, 48, 14, 12],
    mobile: [41, 309, 309, 72, 32, 43, 453, 130, 48, 14, 12],
  },
  {
    slug: "minimax", title: "MiniMax", mode: "video",
    model: "minimax-h3", cloudName: "MiniMax H3", missing: "",
    sample: "Three coloured panels slide past each other in an empty exhibition space",
    desktop: [16, 68, 1408, 80, 72, 16, 228, 165, 40, 14, 10],
    mobile: [16, 68, 358, 36, 30, 16, 176, 165, 40, 14, 10],
  },
  {
    slug: "minimax/h3", title: "MiniMax H3", mode: "video",
    model: "minimax-h3", cloudName: "MiniMax H3", missing: "",
    sample: "A fine arc of water crosses a still garden, focus pulls to the background",
    desktop: [217, 534, 1006, 72, 64, 638, 724, 164, 52, 16, 16],
    mobile: [24, 368, 342, 72, 28, 119, 512, 153, 48, 14, 12],
  },
  {
    slug: "nano-banana", title: "Image studies with Nano Banana", mode: "image",
    model: "nano-banana", cloudName: "Nano Banana", missing: "",
    sample: "A graphic still life of folded cloth and pears against dark green plaster",
    desktop: [340, 224, 760, 216, 64, 381, 584, 678, 116, 16, 16],
    mobile: [16, 162, 358, 240, 40, 28, 538, 334, 168, 16, 16],
  },
  {
    slug: "nano-banana/3", title: "Nano Banana", mode: "image",
    model: "nano-banana-2", cloudName: "Nano Banana 2", missing: "3",
    sample: "A painted portrait of an adult gardener under a canvas awning",
    desktop: [451, 319, 537, 128, 56, 638, 522, 164, 40, 14, 10],
    mobile: [49, 319, 292, 64, 30, 113, 465, 164, 40, 14, 10],
  },
  {
    slug: "recraft-v4-styles", title: "Recraft V4", mode: "edit",
    model: "recraft-4-style", cloudName: "Recraft V4 Styles", missing: "",
    sample: "Change the source into a cut-paper illustration with a coral palette",
    desktop: [540, 332, 360, 128, 56, 355, 528, 730, 144, 16, 0],
    mobile: [80, 291, 231, 80, 36, 16, 439, 358, 218, 16, 0],
  },
  {
    slug: "seedance", title: "Seedance video", mode: "video",
    model: "seedance-2-5", cloudName: "Seedance 2.5", missing: "",
    sample: "A hand-painted globe turns while the camera follows a thin golden route",
    desktop: [389, 254, 662, 128, 56, 381, 486, 678, 116, 16, 16],
    mobile: [20, 141, 350, 96, 40, 28, 397, 334, 206, 16, 16],
  },
  {
    slug: "seedance/2-0", title: "Seedance 2.0", mode: "video",
    model: "seedance-2-0", cloudName: "Seedance 2.0", missing: "",
    sample: "Steam curls over a small glass cup, gentle zoom toward the rim",
    desktop: [24, 608, 896, 112, 48, 1245, 774, 171, 48, 16, 12],
    mobile: [16, 308, 358, 144, 40, 16, 636, 171, 48, 14, 12],
  },
  {
    slug: "seedance/2-5", title: "Seedance 2.5", mode: "video",
    model: "seedance-2-5", cloudName: "Seedance 2.5", missing: "",
    sample: "A brass elevator opens into a sunlit train station, smooth camera",
    desktop: [16, 128, 1408, 72, 64, 636, 247, 167, 48, 16, 12],
    mobile: [16, 270, 358, 76, 36, 111, 514, 167, 48, 16, 12],
  },
  {
    slug: "seedance/2-6", title: "Seedance", mode: "video",
    model: "seedance-2-5", cloudName: "Seedance 2.5", missing: "2.6",
    sample: "A summer storm moves past a small greenhouse in a single time lapse",
    desktop: [492, 616, 457, 112, 48, 568, 800, 136, 40, 14, 10],
    mobile: [41, 556, 308, 72, 32, 16, 740, 173, 48, 16, 12],
  },
  {
    slug: "veo3.1", title: "Veo 3.1", mode: "video",
    model: "veo-3-1", cloudName: "Veo 3.1", missing: "",
    sample: "A glass marble follows a tiled channel, low angle tracking shot",
    desktop: [220, 212, 1000, 144, 64, 656, 432, 129, 60, 16, 16],
    mobile: [16, 84, 358, 108, 28, 134, 300, 122, 48, 14, 12],
  },
  {
    slug: "wan", title: "Explore Wan video", mode: "video",
    model: "wan-2-6", cloudName: "Wan 2.6", missing: "",
    sample: "Reflected lights shimmer under two bridges in a quiet canal",
    desktop: [389, 242, 662, 128, 56, 381, 474, 678, 116, 16, 16],
    mobile: [20, 147, 350, 96, 40, 28, 383, 334, 206, 16, 16],
  },
  {
    slug: "wan-2.6", title: "Wan 2.6", mode: "video",
    model: "wan-2-6", cloudName: "Wan 2.6", missing: "",
    sample: "A lantern rises through a courtyard at dusk",
    desktop: [321, 168, 799, 112, 48, 649, 300, 141, 52, 16, 16],
    mobile: [16, 168, 358, 108, 28, 127, 296, 135, 40, 14, 12],
  },
];

const pages = new Map(modelPages.map(p => [p.slug,p]));
export const findModelPage = (slug: string) => pages.get(slug);
export const modelVersions = modelPages.flatMap(p => {
  const [slug,version] = p.slug.split("/");
  return version ? [{ slug, version }] : [];
});
export function localChoice(mode: LaunchMode) {
  if (mode === "video") return { id:"oss-wan21-compact", name:"Wan 2.1 Compact" };
  if (mode === "edit") return { id:"oss-qwen-edit", name:"Qwen Edit" };
  return { id:"oss-z-image-turbo", name:"Z-Image Turbo" };
}

export function modelPath(page: ModelEntry, text: string, cloud: boolean) {
  if (cloud && !page.model) throw new Error("Choose an available model.");
  const model = cloud ? page.model : localChoice(page.mode).id;
  const prompt = text.trim() || page.sample;
  if (prompt.length > 1500) throw new Error("Shorten the description to 1500 characters.");
  return "/" + page.mode + "?" + new URLSearchParams({model, prompt});
}
