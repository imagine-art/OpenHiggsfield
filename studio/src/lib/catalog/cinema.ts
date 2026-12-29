import { BLOCKOUT, H3_INTENT_MAX, OPEN_FPS, beatsIn, blockoutFramePrompt, compileBlockoutPrompt, depthWindows, normalizeBeats, splitShots, windowsSeconds, type Beat, type BlockoutRef } from "@/lib/blockout";
import { DEFAULT_MOTION, PATH_FPS, PATH_FRAMES, normalizeKeys, toH3MaxTrajectory, type CameraKey } from "@/lib/camera-path";
import { APERTURE, LENS, anglesNote, poseWords, recomposePrompt, type ScenePose } from "@/lib/scene3d";
import { H3_REFERENCE_LIMITS } from "@/lib/h3-references";
import { getModel, getPreset } from "./index";
import { lengthRange, PLANNED_DURATIONS, plannedDurations } from "./clip-lengths";
import { DOP_MODEL, LTX25_HOSTED } from "./dop";
import { dualEngine, imagineArtView, onEngine } from "./engines";
import { localOnly, needsToken, triggerOf } from "./loras";
import { QMA_MODEL, qmaLabel, qmaView } from "@/lib/qma";
import { studioResolutions } from "./regenerate";
import { ANGLES_2511_LORA } from "./open-tools";
import { composeShots, estimateCost, inferOperation, planGeneration, routesFor } from "./plan";
import { fittedSettings } from "./fitted";
import { soulRecipe } from "./soul";
import { planTurnaround, type TurnaroundInput } from "./turnaround";
import { planFlyAround } from "./fly-around";
import { WORLDCAST_AFTER, WORLDCAST_MODELS, WORLDCAST_SECONDS, worldcastFallback, worldcastNote, worldcastSteps } from "./worldcast-plan";
import { WORLDCAST_RUN } from "@/lib/worldcast";
import { exactDefaults, exactSummary, normalizeExact, takesExact, type ExactOrbit } from "@/lib/exact-orbit";
import { CAST_LOOK } from "./soul-cards";
import { clipSeconds, normalizeWorld, scriptKey, turnAt, WORLD_JOIN, WORLD_LIMITS, WORLD_MODEL, worldSeconds, type WorldScript } from "@/lib/world";
import type { Engine, GenerationRequest, GenParams, LoraRef, ModelDef, Operation } from "./types";

/*
 * Cinema Studio 4.0 as a Fuobe Original (build plan O6): the director's data and the pure planning step
 * shared by the browser (live cost, previews) and the server (src/server/cinema-generate.ts). No retired provider's
 * API: everything runs on open weights (Fuobe Cinema, Fuobe Soul) or on partner models through fal / Replicate.
 *
 * Routes:
 * - Video: Fuobe Cinema (`fuobe-cinema`) with the Director's Panel compiled into the prompt. In the cloud it is
 *   LTX-2.3 22B on fal: a move LTX-2.3's camera LoRA makes goes as `camera_lora`; a move with a Wan 2.2 LoRA runs on
 *   Fuobe DoP (Wan 2.2 A14B) when there is a start frame; Rack Focus is LTX-2.5's focus shift; the rest are words. A
 *   take longer than 20 s adds the rest with one extend. On the user's GPU it is Wan 2.2 14B Lightning: the move's
 *   Wan LoRA or a Fun Camera pose (both need a start frame), then a palette-transfer step when a palette is set.
 *   Seedance 2.5, Kling 3.0 and Veo 3.1 stay pickable with everything in the prompt.
 * - Stills: Fuobe Soul Cinema. Soul Cast and Soul Location: Fuobe Soul with a look, other views of a location by
 *   the Multiple-Angles LoRA.
 */

// ---------------------------------------------------------------------------
// Types

export interface DirectorOption {
  name: string;
  /** API slug; null = Auto (the field is left out and the model decides). */
  slug: string | null;
  description: string;
}

export interface CinemaPalette {
  name: string;
  slug: string;
  /** 12 colours, dark → light, the last one is the accent. */
  hex: string[];
}

export interface EmotionStep {
  name: string;
  /** Acting direction for a named character. */
  prompt: string;
  intensity: number;
}

export interface EmotionFamily {
  name: string;
  /** Chip colour per intensity (10 / 50 / 100). */
  colors: string[];
  steps: EmotionStep[];
}

export interface CameraMove {
  slug: string;
  name: string;
  /** What the move does (shown in the picker). */
  hint: string;
  /** Whether to show the short move label. */
  confirmed: boolean;
  /** Camera-language phrase used when the move is written into the prompt. */
  phrase: string;
  /** Fuobe camera-motion preset with the same move (its open route may carry a camera LoRA). */
  motionId?: string;
  /** Wan 2.2 Fun Camera pose for the same move (open engine, needs a start frame). */
  funCamera?: string;
}

export type LightDirection = string;

export interface LightSource {
  direction: LightDirection;
  /** #RRGGBB */
  color: string;
  /** 0–100 */
  brightness: number;
  /** 0–100: hard → soft. */
  diffuse: number;
}

export type PaletteChoice = { kind: "preset"; slug: string } | { kind: "custom"; name: string; hex: string[] };
export type LightingChoice = { kind: "preset"; slug: string } | { kind: "custom"; lights: LightSource[] };

/** One emotion per @character, keyed by the element's handle (lower case). */
export interface EmotionChoice {
  family: string;
  /** 0, 1 or 2 = intensity 10 / 50 / 100. */
  step: number;
}

/** The Director's Panel, persisted per project. Missing / null fields mean Auto. */
export interface DirectorSettings {
  genre?: string | null;
  era?: string | null;
  tempo?: string | null;
  camera?: string | null;
  lens?: string | null;
  focal?: string | null;
  aperture?: string | null;
  palette?: PaletteChoice | null;
  /** Open engine: recolour the result to the palette with a palette-transfer step (default on). */
  paletteLock?: boolean;
  lighting?: LightingChoice | null;
  emotions?: Record<string, EmotionChoice>;
}

export interface CinemaProject {
  id: string;
  name: string;
  description: string | null;
  cover: string | null;
  /** Estimate guard: generating is refused when the project's estimated spend would pass it. */
  costCapUsd: number | null;
  director: DirectorSettings;
  /** Palettes saved in the editor. */
  palettes: { name: string; hex: string[] }[];
  brief: { title: string; body: string };
  pinned: boolean;
  createdAt: number;
  updatedAt: number;
  /** Filled by the list endpoint. */
  stats?: { items: number; spentUsd: number; cover?: string | null };
}

export interface CinemaFolder {
  id: string;
  projectId: string;
  parentId: string | null;
  name: string;
  color: string | null;
  pinned: boolean;
  position: number;
  createdAt: number;
  updatedAt: number;
}

export interface CinemaTile {
  url: string;
  row: number;
  col: number;
}

/** What the user asked for when a take was made (the generation itself stores the compiled prompt). */
export interface CinemaTakeInfo {
  mode: CinemaMode;
  action: CinemaAction;
  prompt: string;
  moves?: string[];
  grid?: { size: GridSize; type: GridType };
  /** A recomposition: the camera of the captured view. */
  camera?: { lens: number; aperture: number; pose: ScenePose };
  /** A filmed path: its keyframes, length and the move it started from. */
  path?: { keys: CameraKey[]; duration: number; preset?: string };
  /** A filmed blockout: its length, how many shots or windows it was filmed in, and its beats. */
  blockout?: { seconds: number; parts: number; beats: string[] };
  /**
   * A World turn (nm10-hy-nomas-world): which turn, the script it was made from (up to that turn) and its key (scriptKey),
   * so the World panel can rebuild the turn timeline from the takes; or the joined film of the turns.
   */
  world?: { turn: number; script: WorldScript; made: string; joined?: boolean };
}

/** A generation's membership in a project (and its folder = scene). */
export interface CinemaItem {
  generationId: string;
  folderId: string | null;
  createdAt: number;
  /** Grid contact sheets: the tiles cut from it in the browser, saved as uploads. */
  tiles?: CinemaTile[];
  take?: CinemaTakeInfo;
}

/** One shot the AI Director proposes; "Load into prompt bar" copies it into the composer. */
export interface DirectorShot {
  title: string;
  prompt: string;
  duration: number;
  moves: string[];
  settings: Partial<DirectorSettings>;
}

export interface DirectorMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  shots?: DirectorShot[];
  /** A proposed project brief (the user applies it). */
  brief?: string;
  /** "llm" when a model wrote it, "offline" for the heuristic fallback. */
  source?: "llm" | "offline";
  createdAt: number;
}

export type CinemaMode = "video" | "image";
export type CinemaAction = "generate" | "extend-forward" | "extend-backward" | "edit" | "grid" | "cast" | "location" | "location-view" | "scene" | "recompose" | "path" | "turnaround" | "blockout" | "world";
export type GridSize = "2x2" | "3x3" | "4x4";
export type GridType = "freeform" | "zooms" | "shots" | "next_shots" | "prev_shots";
export type CastValues = Record<string, string | number | string[] | undefined>;

export interface CinemaGenerateInput {
  /** Set by the planner from the viewer's connections. */
  imagineart?: boolean;
  engine: Engine;
  mode: CinemaMode;
  action: CinemaAction;
  /** Explicit pick from the model menu (else the studio's default for the engine). */
  modelId?: string;
  prompt: string;
  /** # camera moves, in order. */
  moves?: string[];
  /**
   * The first move as an exact orbit: an orbit move (drone-orbit, arc-left, arc-right, bullet-time) with
   * the Exact switch on follows these numbers instead of a LoRA's or the prompt's idea of an orbit.
   */
  exact?: Partial<ExactOrbit>;
  settings: DirectorSettings;
  brief?: string;
  /** Reference images (the first one is the start frame). @elements add theirs on the server. */
  images?: string[];
  videos?: string[];
  audios?: string[];
  duration?: number;
  resolution?: string;
  aspectRatio?: string;
  batch?: number;
  audio?: boolean;
  multiShot?: { mode: "off" | "auto" | "manual"; shots?: { prompt: string; duration: number }[] };
  /** The selected take (extend, edit, another view of a location). */
  source?: TakeFacts;
  grid?: { size: GridSize; type: GridType };
  cast?: CastValues;
  /** Soul Location: which extra view to render. */
  view?: string;
  /** "recompose": the view captured in the 3D scene (an uploaded PNG) and the camera it was taken with. */
  capture?: SceneCapture;
  /** "path": the camera path keyframed in the 3D scene (and, on the open engine, the browser's render along it). */
  path?: ScenePath;
  /** "turnaround": a 360° turnaround of a Soul Cast result (build plan N7-6: src/lib/catalog/turnaround.ts). */
  turnaround?: Omit<TurnaroundInput, "engine" | "feature" | "stepFeature">;
  /** "blockout": a grey-box blockout filmed with references and beats (package blockout-film: src/lib/blockout.ts). */
  blockout?: BlockoutRun;
  /** "world": a World turn to run, or (join) the turns' clips to join into one film (nm10-hy-nomas-world: src/lib/world.ts). */
  world?: WorldRun;
}

/** A World take: the script and the turn to run (0 = the opening), or the finished turns' clips to join. */
export interface WorldRun {
  script: WorldScript;
  turn: number;
  /** Export: every turn's clip, in order (one film, no re-encode). */
  join?: string[];
}

/** A blockout to film: the grey box (and its depth), its beats and references, and the words around them. */
export interface BlockoutRun {
  /** The grey-box render (uploaded from any 3D app, or rendered by Cinema's builder). */
  video: string;
  /**
   * Its depth pass, near = bright (the builder renders one at 16 fps). Blender's mist pass is near = dark: invert it in
   * the compositor, or set depthInvert (the composer's "Near is dark") and the graph inverts it. A raw Z pass isn't
   * normalised to 0–1: map it to a mist-like range first.
   */
  depth?: string;
  /** The depth pass is near = dark (a Blender mist pass as it renders): the open engine inverts it before VACE reads it. */
  depthInvert?: boolean;
  /** Its first frame as a picture (the builder saves one): the open engine draws the film's first frame from it. */
  firstFrame?: string;
  /** Seconds (the server reads them from the stored file's header where it can). */
  seconds: number;
  /** The blockout is WebM (a browser's fallback render): Seedance 2.5 takes MP4 or MOV only. The server reads it from the header. */
  webm?: boolean;
  /** Each beat's start (seconds), name and words; it runs to the next one (normalizeBeats). */
  beats: (Pick<Beat, "start" | "label"> & Partial<Beat>)[];
  refs: BlockoutRef[];
  style?: string;
  constraints?: string;
  /** What is heard, one sound per item. */
  sounds?: string[];
  /** What must not happen or be seen. */
  avoid?: string[];
}

export interface ScenePath {
  /** The keyframes (src/lib/camera-path.ts); the first is the still's own camera. */
  keys: CameraKey[];
  /** Seconds (the cloud takes 1–15; the open engine always makes 81 frames at 16 fps). */
  duration?: number;
  /** The open engine: the browser's render of the scene along the path (an uploaded video), Uni3C's guide. */
  render?: string;
  /** The move it started from (a preset id), kept on the take. */
  preset?: string;
}

/**
 * A take picked to extend, edit or re-angle, with what the browser knows about it: the model it was made on (a partner
 * take is edited by a partner editor), its scene (an LTX-2.3 edit re-renders the whole scene with the change), its length,
 * resolution and shape (what an edit costs; a take longer than 20 s is edited for its first 20 s).
 */
export interface TakeFacts {
  url: string;
  kind: "image" | "video";
  firstFrame?: string;
  modelId?: string;
  prompt?: string;
  seconds?: number;
  resolution?: string;
  aspectRatio?: string;
}

export interface SceneCapture {
  url: string;
  /** mm on a full-frame body. */
  lens: number;
  /** f-number. */
  aperture: number;
  pose: ScenePose;
}

export interface CinemaContext {
  imagineart?: boolean;
  /** Cloud models are allowed (engine mode isn't "open only"): extract-frame fallbacks need it. */
  cloudAllowed?: boolean;
  /** Models that exist in this build (open-engine adds the grid / Soul Cast / restyle workflows). */
  has?: (modelId: string) => boolean;
  /**
   * A civitai key is set, so a camera LoRA that downloads from civitai can reach fal. False: a cloud move whose LoRA
   * needs it is written into the prompt instead (unknown = assumed set).
   */
  civitai?: boolean;
  /**
   * The studio's WorldCast worker answers (N7-9): the Fly path and the exact orbits film with WorldCast on your GPU. False:
   * it doesn't, and those runs say what they film on instead. Undefined: nothing is said (a visitor, or WorldCast is off).
   */
  worldcast?: boolean;
}

export interface CinemaStep {
  key: string;
  request: GenerationRequest;
  /** Keys of earlier steps this one waits for (chain slots in request.chain, in this order). */
  after?: string[];
  /** Run once per output job of that step (palette lock after a batch of 4). */
  perJobOf?: string;
  /** Server fills inputs.images[0] with a swatch PNG of these colours. */
  swatch?: string[];
}

export interface CinemaPlan {
  model: ModelDef;
  steps: CinemaStep[];
  /** Adjustments made to fit the model (shown under the prompt bar). */
  notes: string[];
  /** Why it can't run yet (shown on the Generate button). */
  blocker?: string;
  costUsd: number | null;
  /** Number of results the user will get. */
  outputs: number;
}

// ---------------------------------------------------------------------------
// Directions for the camera and cast

export const GENRES: DirectorOption[] = [
  { name: "General", slug: null, description: "Let the script set the tone" },
  { name: "Action", slug: "action", description: "Track the action tightly and lead the subject into each turn" },
  { name: "Epic", slug: "epic", description: "Place small figures against a vast, sunlit backdrop" },
  { name: "Drama", slug: "drama", description: "Linger on faces as expressions change" },
  { name: "Comedy", slug: "comedy", description: "Hold a wide shot through the punchline and the reaction" },
  { name: "Horror", slug: "horror", description: "Leave dark space at the edge of a tilted frame" },
  { name: "Noir", slug: "noir", description: "Cut deep shadows across pools of hard light" },
];

export const ERAS: DirectorOption[] = [
  { name: "Auto", slug: null, description: "Follow the scene" },
  { name: "60s", slug: "1960s", description: "Faded primary colors and a fine grain" },
  { name: "80s", slug: "1980s", description: "Rich color with bright edges around lights" },
  { name: "90s", slug: "1990s", description: "Muted highlights and soft tape noise" },
  { name: "2000s", slug: "2000s", description: "Cool shadows and crisp digital edges" },
  { name: "2020s", slug: "2020s", description: "Clean detail with a broad tonal range" },
];

export const TEMPOS: DirectorOption[] = [
  { name: "Auto", slug: null, description: "Follow the action" },
  { name: "Chaotic", slug: "chaotic", description: "Jump between angles before each action ends" },
  { name: "Dynamic", slug: "dynamic", description: "Cut on movement to keep a brisk rhythm" },
  { name: "Calm", slug: "calm", description: "Pause after each action before cutting" },
  { name: "Single Shot", slug: "single-shot", description: "Keep the camera rolling without cuts" },
];

export const CAMERA_BODIES: DirectorOption[] = [
  { name: "Auto", slug: null, description: "Follow the scene" },
  { name: "Modern", slug: "modern", description: "Resolve fine detail even in deep shadow" },
  { name: "35mm Film", slug: "35mm-film", description: "Round off highlights over fine grain" },
  { name: "8mm Film", slug: "8mm-film", description: "Let coarse grain dance across a soft picture" },
  { name: "DV Camcorder", slug: "dv-camcorder", description: "Add tape noise and color bleed" },
];

export const LENSES: DirectorOption[] = [
  { name: "Auto", slug: null, description: "Follow the scene" },
  { name: "Clean Sharp", slug: "clean-sharp", description: "Keep fine edges sharp across the frame" },
  { name: "Anamorphic", slug: "anamorphic", description: "Stretch point lights into ovals and cast long flares" },
  { name: "Vintage Anamorphic", slug: "vintage-anamorphic", description: "Soften edges and split colors along bright lines" },
  { name: "Warm Vintage", slug: "warm-vintage", description: "Diffuse bright spots and warm the midtones" },
  { name: "Red Fringe", slug: "red-fringe", description: "Outline strong lights in red" },
];

export const APERTURES: DirectorOption[] = [
  { name: "Auto", slug: null, description: "Follow the scene" },
  { name: "f/1.4 Wide Open", slug: "f14-wide-open", description: "Isolate the subject in heavy blur" },
  { name: "f/4 Moderate", slug: "f4-moderate", description: "Let the background soften gently" },
  { name: "f/11 Deep Focus", slug: "f11-deep-focus", description: "Hold focus from foreground to horizon" },
];

const RAW_MOVES: [slug: string, name: string, hint: string, confirmed: boolean][] = [
  ["snorricam", "Snorricam", "Fix the frame to the actor as the background sways", false],
  ["robot-arm", "Robot Arm", "Sweep past the subject on a precise motorized path", true],
  ["tilt-up", "Tilt Up", "Pivot from ground to sky", false],
  ["rack-focus", "Rack Focus", "Shift sharpness between near and far details", false],
  ["tilt-down", "Tilt Down", "Pivot from sky to ground", false],
  ["pov", "POV", "Show the view through the actor’s eyes", true],
  ["pan-left", "Pan Left", "Turn left from a fixed position", true],
  ["crane-up", "Crane Up", "Rise in an arc above the scene", false],
  ["pan-right", "Pan Right", "Turn right from a fixed position", false],
  ["crane-down", "Crane Down", "Float down toward the action", false],
  ["side-tracking", "Side Tracking", "Match the subject’s speed from the side", false],
  ["pedestal-up", "Pedestal Up", "Lift straight up with a level horizon", false],
  ["pedestal-down", "Pedestal Down", "Drop vertically and keep the camera level", true],
  ["handheld", "Handheld", "Let the shot drift with the operator’s steps", true],
  ["tracking", "Tracking", "Follow the action along its path", true],
  ["drone-orbit", "Drone Orbit", "Circle a landmark from above", false],
  ["dolly-zoom", "Dolly Zoom", "Change focal length against the dolly to stretch the background", false],
  ["aerial-pullback", "Aerial Pullback", "Fly back to reveal the surroundings", false],
  ["static-shot", "Static", "Hold position and framing", true],
  ["bullet-time", "Bullet Time", "Swing around an instant held in time", true],
  ["whip-pan", "Whip Pan", "Snap sideways into a streak of blur", false],
  ["slow-zoom-in", "Slow Zoom In", "Lengthen the focal length gradually", false],
  ["arc-left", "Arc Left", "Circle left with the subject centered", false],
  ["slow-zoom-out", "Slow Zoom Out", "Widen the field of view gradually", false],
  ["arc-right", "Arc Right", "Circle right with the subject centered", false],
  ["truck-right", "Truck Right", "Slide sideways to the right", false],
  ["dolly-in", "Dolly In", "Advance toward the subject on a track", true],
  ["truck-left", "Truck Left", "Slide sideways to the left", false],
  ["dolly-out", "Dolly Out", "Retreat along the track", true],
  ["slider-right", "Slider Right", "Glide a short distance right", false],
  ["crush-zoom", "Crush Zoom", "Punch in abruptly on a detail", false],
  ["slider-left", "Slider Left", "Glide a short distance left", false],
  ["helicopter-shot", "Helicopter Shot", "Pass high above the landscape", true],
];

export const PALETTES: CinemaPalette[] = [
  { name: "Wine Cellar", slug: "wine-cellar", hex: ["#140b0e", "#2f1b21", "#4a2c33", "#653d44", "#7f4f55", "#996166", "#aa7c7d", "#ba9897", "#cbb4b3", "#dccfcd", "#eee8e7", "#30e84f"] },
  { name: "Clay Kiln", slug: "clay-kiln", hex: ["#150a09", "#331b17", "#502d26", "#6d4135", "#895745", "#a46f56", "#b38a73", "#c1a591", "#d0beae", "#dfd5ca", "#efebe6", "#30e898"] },
  { name: "Honeycomb", slug: "honeycomb", hex: ["#170f08", "#372613", "#563f20", "#75592d", "#92753c", "#af934b", "#bca96a", "#c8bc8a", "#d5cfa9", "#e2e0c7", "#f1f0e4", "#30e8e2"] },
  { name: "Lemon Peel", slug: "lemon-peel", hex: ["#191606", "#3b370f", "#5c5a1a", "#7b7d26", "#959c32", "#acba40", "#b4c561", "#becf83", "#cbd9a4", "#dbe5c4", "#edf2e3", "#30a5e8"] },
  { name: "Pea Shoot", slug: "pea-shoot", hex: ["#141a04", "#2f3f0b", "#466214", "#5a841e", "#6ba529", "#7bc535", "#8bce58", "#9ed57c", "#b4de9f", "#cce8c1", "#e6f3e2", "#305be8"] },
  { name: "Tennis Lawn", slug: "tennis-lawn", hex: ["#0e140b", "#212f1b", "#334a2c", "#44653d", "#557f4f", "#669961", "#7daa7c", "#97ba98", "#b3cbb4", "#cddccf", "#e7eee8", "#4f30e8"] },
  { name: "Pine Needles", slug: "pine-needles", hex: ["#09150a", "#17331b", "#26502d", "#356d41", "#458957", "#56a46f", "#73b38a", "#91c1a5", "#aed0be", "#cadfd5", "#e6efeb", "#9830e8"] },
  { name: "Sea Glass", slug: "sea-glass", hex: ["#08170f", "#133726", "#20563f", "#2d7559", "#3c9275", "#4baf93", "#6abca9", "#8ac8bc", "#a9d5cf", "#c7e2e0", "#e4f1f0", "#e230e8"] },
  { name: "Glazed Harbor", slug: "glazed-harbor", hex: ["#061916", "#0f3b37", "#1a5c5a", "#267b7d", "#32959c", "#40acba", "#61b4c5", "#83becf", "#a4cbd9", "#c4dbe5", "#e3edf2", "#e830a5"] },
  { name: "Wool Coat", slug: "wool-coat", hex: ["#04141a", "#0b2f3f", "#144662", "#1e5a84", "#296ba5", "#357bc5", "#588bce", "#7c9ed5", "#9fb4de", "#c1cce8", "#e2e6f3", "#e8305b"] },
  { name: "Blue Hour Ferry", slug: "blue-hour-ferry", hex: ["#0b0e14", "#1b212f", "#2c334a", "#3d4465", "#4f557f", "#616699", "#7c7daa", "#9897ba", "#b4b3cb", "#cfcddc", "#e8e7ee", "#e84f30"] },
  { name: "Lilac Ink", slug: "lilac-ink", hex: ["#0a0915", "#1b1733", "#2d2650", "#41356d", "#574589", "#6f56a4", "#8a73b3", "#a591c1", "#beaed0", "#d5cadf", "#ebe6ef", "#e89830"] },
  { name: "Orchid Dust", slug: "orchid-dust", hex: ["#0f0817", "#261337", "#3f2056", "#592d75", "#753c92", "#934baf", "#a96abc", "#bc8ac8", "#cfa9d5", "#e0c7e2", "#f0e4f1", "#e8e230"] },
  { name: "Plum Leather", slug: "plum-leather", hex: ["#160619", "#370f3b", "#5a1a5c", "#7d267b", "#9c3295", "#ba40ac", "#c561b4", "#cf83be", "#d9a4cb", "#e5c4db", "#f2e3ed", "#a5e830"] },
  { name: "Berry Soda", slug: "berry-soda", hex: ["#1a0414", "#3f0b2f", "#621446", "#841e5a", "#a5296b", "#c5357b", "#ce588b", "#d57c9e", "#de9fb4", "#e8c1cc", "#f3e2e6", "#5be830"] },
  { name: "Red Lantern", slug: "red-lantern", hex: ["#140b0d", "#2f1b1f", "#4a2c30", "#653d41", "#7f4f51", "#996161", "#aa7e7c", "#ba9b97", "#cbb6b3", "#dcd0cd", "#eee9e7", "#30e85e"] },
  { name: "Sienna Steps", slug: "sienna-steps", hex: ["#150b09", "#331d17", "#503126", "#6d4635", "#895d45", "#a47556", "#b39073", "#c1a991", "#d0c0ae", "#dfd7ca", "#efece6", "#30e8a8"] },
  { name: "Barley Mill", slug: "barley-mill", hex: ["#171008", "#372913", "#564320", "#755f2d", "#927d3c", "#af9b4b", "#bcb06a", "#c8c28a", "#d5d2a9", "#e2e2c7", "#f0f1e4", "#30dfe8"] },
  { name: "Canary Light", slug: "canary-light", hex: ["#191806", "#3b3b0f", "#595c1a", "#747d26", "#8c9c32", "#a2ba40", "#acc561", "#b8cf83", "#c7d9a4", "#d8e5c4", "#ebf2e3", "#3095e8"] },
  { name: "Orchard Gate", slug: "orchard-gate", hex: ["#131a04", "#2a3f0b", "#3f6214", "#51841e", "#61a529", "#6fc535", "#81ce58", "#97d57c", "#afde9f", "#c9e8c1", "#e4f3e2", "#304ce8"] },
  { name: "Lettuce Leaf", slug: "lettuce-leaf", hex: ["#0d140b", "#1f2f1b", "#304a2c", "#41653d", "#517f4f", "#619961", "#7caa7e", "#97ba9b", "#b3cbb6", "#cddcd0", "#e7eee9", "#5e30e8"] },
  { name: "Ivy Terrace", slug: "ivy-terrace", hex: ["#09150b", "#17331d", "#265031", "#356d46", "#45895d", "#56a475", "#73b390", "#91c1a9", "#aed0c0", "#cadfd7", "#e6efec", "#a830e8"] },
  { name: "Bottle Garden", slug: "bottle-garden", hex: ["#081710", "#133729", "#205643", "#2d755f", "#3c927d", "#4baf9b", "#6abcb0", "#8ac8c2", "#a9d5d2", "#c7e2e2", "#e4f0f1", "#e830df"] },
  { name: "Glacier Pool", slug: "glacier-pool", hex: ["#061918", "#0f3b3b", "#1a595c", "#26747d", "#328c9c", "#40a2ba", "#61acc5", "#83b8cf", "#a4c7d9", "#c4d8e5", "#e3ebf2", "#e83095"] },
  { name: "Harbor Mist", slug: "harbor-mist", hex: ["#04131a", "#0b2a3f", "#143f62", "#1e5184", "#2961a5", "#356fc5", "#5881ce", "#7c97d5", "#9fafde", "#c1c9e8", "#e2e4f3", "#e8304c"] },
  { name: "Denim Jacket", slug: "denim-jacket", hex: ["#0b0d14", "#1b1f2f", "#2c304a", "#3d4165", "#4f517f", "#616199", "#7e7caa", "#9b97ba", "#b6b3cb", "#d0cddc", "#e9e7ee", "#e85e30"] },
  { name: "Ink Well", slug: "ink-well", hex: ["#0b0915", "#1d1733", "#312650", "#46356d", "#5d4589", "#7556a4", "#9073b3", "#a991c1", "#c0aed0", "#d7cadf", "#ece6ef", "#e8a830"] },
  { name: "Iris Paper", slug: "iris-paper", hex: ["#100817", "#291337", "#432056", "#5f2d75", "#7d3c92", "#9b4baf", "#b06abc", "#c28ac8", "#d2a9d5", "#e2c7e2", "#f1e4f0", "#dfe830"] },
  { name: "Heather Moor", slug: "heather-moor", hex: ["#180619", "#3b0f3b", "#5c1a59", "#7d2674", "#9c328c", "#ba40a2", "#c561ac", "#cf83b8", "#d9a4c7", "#e5c4d8", "#f2e3eb", "#95e830"] },
  { name: "Rose Wax", slug: "rose-wax", hex: ["#1a0413", "#3f0b2a", "#62143f", "#841e51", "#a52961", "#c5356f", "#ce5881", "#d57c97", "#de9faf", "#e8c1c9", "#f3e2e4", "#4ce830"] },
  { name: "Copper Wire", slug: "copper-wire", hex: ["#140b0c", "#2f1b1e", "#4a2c2e", "#653d3e", "#7f504f", "#996661", "#aa827c", "#ba9e97", "#cbb8b3", "#dcd1cd", "#eee9e7", "#30e86e"] },
  { name: "Peach Skin", slug: "peach-skin", hex: ["#150c09", "#331f17", "#503426", "#6d4b35", "#896345", "#a47c56", "#b39573", "#c1ad91", "#d0c3ae", "#dfd9ca", "#efede6", "#30e8b7"] },
  { name: "Copper Bluff", slug: "copper-bluff", hex: ["#171108", "#372c13", "#564820", "#75652d", "#92843c", "#afa34b", "#bcb66a", "#c8c78a", "#d3d5a9", "#e0e2c7", "#eff1e4", "#30d0e8"] },
  { name: "Hay Loft", slug: "hay-loft", hex: ["#181906", "#373b0f", "#545c1a", "#6d7d26", "#839c32", "#97ba40", "#a4c561", "#b2cf83", "#c2d9a4", "#d5e5c4", "#eaf2e3", "#3086e8"] },
  { name: "Olive Grove", slug: "olive-grove", hex: ["#111a04", "#263f0b", "#396214", "#49841e", "#56a529", "#63c535", "#77ce58", "#8fd57c", "#aade9f", "#c6e8c1", "#e3f3e2", "#303de8"] },
  { name: "Fern Path", slug: "fern-path", hex: ["#0c140b", "#1e2f1b", "#2e4a2c", "#3e653d", "#4f7f50", "#619966", "#7caa82", "#97ba9e", "#b3cbb8", "#cddcd1", "#e7eee9", "#6e30e8"] },
  { name: "Garden Hose", slug: "garden-hose", hex: ["#09150c", "#17331f", "#265034", "#356d4b", "#458963", "#56a47c", "#73b395", "#91c1ad", "#aed0c3", "#cadfd9", "#e6efed", "#b730e8"] },
  { name: "Mint Tea", slug: "mint-tea", hex: ["#081711", "#13372c", "#205648", "#2d7565", "#3c9284", "#4bafa3", "#6abcb6", "#8ac8c7", "#a9d3d5", "#c7e0e2", "#e4eff1", "#e830d0"] },
  { name: "Tidal Ice", slug: "tidal-ice", hex: ["#061819", "#0f373b", "#1a545c", "#266d7d", "#32839c", "#4097ba", "#61a4c5", "#83b2cf", "#a4c2d9", "#c4d5e5", "#e3eaf2", "#e83086"] },
  { name: "Cobalt Plate", slug: "cobalt-plate", hex: ["#04111a", "#0b263f", "#143962", "#1e4984", "#2956a5", "#3563c5", "#5877ce", "#7c8fd5", "#9faade", "#c1c6e8", "#e2e3f3", "#e8303d"] },
  { name: "Night Bus", slug: "night-bus", hex: ["#0b0c14", "#1b1e2f", "#2c2e4a", "#3d3e65", "#504f7f", "#666199", "#827caa", "#9e97ba", "#b8b3cb", "#d1cddc", "#e9e7ee", "#e86e30"] },
  { name: "Violet Room", slug: "violet-room", hex: ["#0c0915", "#1f1733", "#342650", "#4b356d", "#634589", "#7c56a4", "#9573b3", "#ad91c1", "#c3aed0", "#d9cadf", "#ede6ef", "#e8b730"] },
  { name: "Thistle Silk", slug: "thistle-silk", hex: ["#110817", "#2c1337", "#482056", "#652d75", "#843c92", "#a34baf", "#b66abc", "#c78ac8", "#d5a9d3", "#e2c7e0", "#f1e4ef", "#d0e830"] },
  { name: "Mulberry Jam", slug: "mulberry-jam", hex: ["#190618", "#3b0f37", "#5c1a54", "#7d266d", "#9c3283", "#ba4097", "#c561a4", "#cf83b2", "#d9a4c2", "#e5c4d5", "#f2e3ea", "#86e830"] },
  { name: "Paper Rose", slug: "paper-rose", hex: ["#1a0411", "#3f0b26", "#621439", "#841e49", "#a52956", "#c53563", "#ce5877", "#d57c8f", "#de9faa", "#e8c1c6", "#f3e2e3", "#3de830"] },
  { name: "Fired Brick", slug: "fired-brick", hex: ["#140b0c", "#2f1b1c", "#4a2c2c", "#65403d", "#7f544f", "#996a61", "#aa867c", "#baa197", "#cbbab3", "#dcd3cd", "#eeeae7", "#30e87d"] },
  { name: "Apricot Jam", slug: "apricot-jam", hex: ["#150d09", "#332217", "#503826", "#6d4f35", "#896845", "#a48256", "#b39a73", "#c1b191", "#d0c6ae", "#dfdaca", "#efeee6", "#30e8c6"] },
  { name: "Brass Bell", slug: "brass-bell", hex: ["#171308", "#372f13", "#564c20", "#756b2d", "#928b3c", "#afac4b", "#bbbc6a", "#c4c88a", "#cfd5a9", "#dee2c7", "#eef1e4", "#30c0e8"] },
  { name: "Rice Field", slug: "rice-field", hex: ["#161906", "#343b0f", "#4e5c1a", "#657d26", "#7a9c32", "#8dba40", "#9bc561", "#abcf83", "#bed9a4", "#d2e5c4", "#e9f2e3", "#3077e8"] },
  { name: "Moss Wall", slug: "moss-wall", hex: ["#0f1a04", "#223f0b", "#326214", "#40841e", "#4ca529", "#57c535", "#6dce58", "#88d57c", "#a5de9f", "#c2e8c1", "#e2f3e2", "#3430e8"] },
];

export const LIGHTING_PRESETS: DirectorOption[] = [
  { name: "Silhouette", slug: "silhouette", description: "Expose for the sky and leave the subject dark" },
  { name: "Practicals", slug: "practicals", description: "Use lamps and signs seen in the shot" },
  { name: "Window", slug: "window", description: "Let daylight rake across the set from one side" },
  { name: "Crown light", slug: "crown-light", description: "Skim the shoulders with a high rear light" },
  { name: "Contre jour", slug: "contre-jour", description: "Aim into the source and let flare wash across the lens" },
  { name: "Feathered pair", slug: "feathered-pair", description: "Feather a pair of diffused lights across the face" },
  { name: "Auto", slug: null, description: "Follow the available light" },
];

export const EMOTION_FAMILIES: EmotionFamily[] = [
  { name: "Anger", colors: ["#cf9782", "#bb543f", "#7d2b25"], steps: [{"name": "Annoyance", "prompt": "(jaw tight)", "intensity": 10}, {"name": "Anger", "prompt": "(eyes narrowed in anger)", "intensity": 50}, {"name": "Rage", "prompt": "(shouting with fists clenched)", "intensity": 100}] },
  { name: "Joy", colors: ["#bfcf82", "#acbb3f", "#7c7d25"], steps: [{"name": "Serenity", "prompt": "(a quiet smile)", "intensity": 10}, {"name": "Joy", "prompt": "(beaming with delight)", "intensity": 50}, {"name": "Ecstasy", "prompt": "(laughing freely)", "intensity": 100}] },
  { name: "Trust", colors: ["#86cf82", "#52bb3f", "#3b7d25"], steps: [{"name": "Acceptance", "prompt": "(shoulders relaxed)", "intensity": 10}, {"name": "Trust", "prompt": "(nodding in agreement)", "intensity": 50}, {"name": "Admiration", "prompt": "(gazing up in awe)", "intensity": 100}] },
  { name: "Fear", colors: ["#82cecf", "#3fbbb1", "#257d6d"], steps: [{"name": "Apprehension", "prompt": "(fidgeting)", "intensity": 10}, {"name": "Fear", "prompt": "(drawing back in fear)", "intensity": 50}, {"name": "Terror", "prompt": "(trembling in panic)", "intensity": 100}] },
  { name: "Surprise", colors: ["#82a6cf", "#3f85bb", "#25607d"], steps: [{"name": "Distraction", "prompt": "(glancing aside)", "intensity": 10}, {"name": "Surprise", "prompt": "(eyebrows raised)", "intensity": 50}, {"name": "Amazement", "prompt": "(staring open-mouthed)", "intensity": 100}] },
  { name: "Sadness", colors: ["#8b82cf", "#413fbb", "#252c7d"], steps: [{"name": "Pensiveness", "prompt": "(lost in thought)", "intensity": 10}, {"name": "Sadness", "prompt": "(looking down sadly)", "intensity": 50}, {"name": "Grief", "prompt": "(sobbing into both hands)", "intensity": 100}] },
  { name: "Disgust", colors: ["#cf82c1", "#bb3fb1", "#7c257d"], steps: [{"name": "Boredom", "prompt": "(eyes wandering)", "intensity": 10}, {"name": "Disgust", "prompt": "(nose wrinkled)", "intensity": 50}, {"name": "Loathing", "prompt": "(recoiling in disgust)", "intensity": 100}] },
  { name: "Hope", colors: ["#cfc682", "#bba03f", "#7d6125"], steps: [{"name": "Interest", "prompt": "(leaning closer)", "intensity": 10}, {"name": "Hope", "prompt": "(smiling in anticipation)", "intensity": 50}, {"name": "Vigilance", "prompt": "(scanning the room intently)", "intensity": 100}] },
];


/**
 * Focal lengths. The research confirms the field (`camera_focal_length_id`, required for stills) but
 * The researched value list needs a login, so these are the standard cine primes.
 */
export const FOCAL_LENGTHS: DirectorOption[] = [
  { name: "Auto", slug: null, description: "Follow the scene" },
  { name: "14mm", slug: "14mm", description: "Ultra-wide: vast spaces, strong perspective" },
  { name: "24mm", slug: "24mm", description: "Wide: the place is part of the shot" },
  { name: "35mm", slug: "35mm", description: "Wide-normal: the classic storytelling lens" },
  { name: "50mm", slug: "50mm", description: "Normal: close to the human eye, honest proportions" },
  { name: "85mm", slug: "85mm", description: "Portrait: flattering faces, soft compressed background" },
  { name: "135mm", slug: "135mm", description: "Telephoto: strong compression, isolated subject" },
];

/** Fuobe's camera-motion presets for the same moves (their open routes carry the camera LoRAs). */
const MOVE_MOTION: Record<string, string> = {
  snorricam: "motion-snorricam",
  "robot-arm": "motion-robot-arm",
  "tilt-up": "motion-tilt-up",
  "rack-focus": "motion-focus-change",
  "tilt-down": "motion-tilt-down",
  pov: "motion-pov",
  "pan-left": "motion-pan-left",
  "crane-up": "motion-crane-up",
  "pan-right": "motion-pan-right",
  "crane-down": "motion-crane-down",
  "side-tracking": "motion-tracking",
  "pedestal-up": "motion-jib-up",
  "pedestal-down": "motion-pedestal-down",
  handheld: "motion-handheld",
  tracking: "motion-tracking",
  "drone-orbit": "motion-360-orbit",
  "dolly-zoom": "motion-dolly-zoom-in",
  "aerial-pullback": "motion-aerial-pullback",
  "static-shot": "motion-static",
  "bullet-time": "motion-bullet-time",
  "whip-pan": "motion-whip-pan",
  "slow-zoom-in": "motion-zoom-in",
  "arc-left": "motion-arc-left",
  "slow-zoom-out": "motion-zoom-out",
  "arc-right": "motion-arc-right",
  "truck-right": "motion-truck-right",
  "dolly-in": "motion-dolly-in",
  "truck-left": "motion-truck-left",
  "dolly-out": "motion-dolly-out",
  "slider-right": "motion-dolly-right",
  "crush-zoom": "motion-crash-zoom-in",
  "slider-left": "motion-dolly-left",
  "helicopter-shot": "motion-helicopter-shot",
};

/** Poses Wan 2.2 Fun Camera understands (wan22-fun-camera-14b `cameraMotion`), as in catalog/index.ts. */
const MOVE_FUN_CAMERA: Record<string, string> = {
  "pan-left": "Pan Left",
  "pan-right": "Pan Right",
  "tilt-up": "Pan Up",
  "tilt-down": "Pan Down",
  "slow-zoom-in": "Zoom In",
  "slow-zoom-out": "Zoom Out",
  "dolly-in": "Zoom In",
  "dolly-out": "Zoom Out",
  "crush-zoom": "Zoom In",
  "static-shot": "Static",
};

const lcFirst = (s: string) => (s ? s.charAt(0).toLowerCase() + s.slice(1) : s);
const tidy = (s: string | undefined) => (s ?? "").trim().replace(/[.\s]+$/, "");

/** Camera moves available in the shot editor. */
export const CAMERA_MOVES: CameraMove[] = RAW_MOVES.map(([slug, name, hint, confirmed]) => {
  const motionId = MOVE_MOTION[slug];
  const preset = motionId ? getPreset(motionId) : undefined;
  // The preset's camera-language prompt is tuned for video models; fall back to the research hint.
  const phrase = preset ? tidy(preset.promptTemplate.replace(/^\{prompt\}\.\s*/, "")) : hint;
  return { slug, name, hint, confirmed, phrase: lcFirst(phrase), motionId: preset ? motionId : undefined, funCamera: MOVE_FUN_CAMERA[slug] };
});

const MOVE_INDEX = new Map(CAMERA_MOVES.map((m) => [m.slug, m]));
export const moveBySlug = (slug: string) => MOVE_INDEX.get(slug);
export const paletteBySlug = (slug: string) => PALETTES.find((p) => p.slug === slug);

/** The 26 light directions the custom rig accepts: 6 faces, 12 edges, 8 corners. */
export const LIGHT_DIRECTIONS: LightDirection[] = (() => {
  const fb = ["front", "back"];
  const tb = ["top", "bottom"];
  const lr = ["left", "right"];
  const out = [...fb, ...tb, ...lr];
  for (const a of fb) for (const b of tb) out.push(`${a}-${b}`);
  for (const a of fb) for (const b of lr) out.push(`${a}-${b}`);
  for (const a of tb) for (const b of lr) out.push(`${a}-${b}`);
  for (const a of fb) for (const b of tb) for (const c of lr) out.push(`${a}-${b}-${c}`);
  return out;
})();
export const QUICK_LIGHT_DIRECTIONS: LightDirection[] = ["top", "front", "right", "left", "bottom"];
export const MAX_LIGHTS = 2;

// ---------------------------------------------------------------------------
// Generation settings (cinemaStudio.videoModes, imageMode, references)

/** The shape a new take starts at, a still or a clip: the prompt bar's first pick, and a ready film's look line. */
export const DEFAULT_ASPECT = "16:9";
export const VIDEO_ASPECTS = ["21:9", "16:9", "4:3", "1:1", "3:4", "9:16"];
export const IMAGE_ASPECTS = ["16:9", "21:9", "3:2", "4:3", "1:1", "3:4", "2:3", "9:16"];
export const VIDEO_RESOLUTIONS = ["480p", "720p", "1080p"];
/** MiniMax H3's 2K tier: fal renders it from a 768P base; on your GPU a 768p draft is finished by Open-H3 Regenerate. */
export const H3_2K_TIER = "2K";

/** Cinema's video tiers for a model: 480p / 720p / 1080p, and 2K for the MiniMax H3 models that offer it. */
export function videoResolutionsFor(model: Pick<ModelDef, "family" | "options"> | undefined): string[] {
  const twoK = !!model && (model.family === "minimax-h3" || model.family === "hailuo") && (studioResolutions(model.options) ?? []).some((r) => r.toLowerCase() === "2k");
  return twoK ? [...VIDEO_RESOLUTIONS, H3_2K_TIER] : VIDEO_RESOLUTIONS;
}

/** The 2K tier on your GPU, said under the prompt bar. */
export const H3_2K_OPEN_NOTE = "2K on your GPU: each take is drafted at 768p, then redrawn at 2K with Open-H3 Regenerate (about 5 minutes per 5 s)";
export const IMAGE_RESOLUTIONS = ["1K", "2K", "4K"];
export const DURATION = { min: 4, max: 30, default: 5 } as const;
export const BATCH = { min: 1, max: 4 } as const;
export const REFERENCE_LIMITS = { images: 30, videos: 10, audios: 10, total: 50, clipMin: 2, clipMax: 30, totalVideo: 30, totalAudio: 30 } as const;

/** Fuobe Cinema (O6): Cinema Studio 4.0's Original on both engines. */
export const CINEMA_MODEL = "fuobe-cinema";
/** Fuobe Soul Cinema: the stills. */
export const CINEMA_STILL_MODEL = "fuobe-soul-cinema";
/** Fuobe Soul: Soul Cast and Soul Location. */
export const SOUL_BUILDER_MODEL = "fuobe-soul";
/** The Soul look a cast sheet is made in (natural, unretouched skin and fabric) and a location in (a widescreen film still). */
export { CAST_LOOK };
export const LOCATION_LOOK = "v1-screen-still";
/** The open Soul Cast sheet graph (soul-cast-sheet-zimage): the sheet, then its four views as their own pictures. */
export const CAST_SHEET_MODEL = "oss-zimage-soul-cast";

/**
 * Models offered in the prompt bar, per mode and engine. The first is the default: the Original on both engines.
 * Partner models stay as choices (the Director compiled into the prompt). MiniMax H3 comes next on both engines (a clip
 * with its own sound); LTX-2.5 is the other open choice with sound.
 */
export const CINEMA_MODELS: Record<CinemaMode, Record<Engine, string[]>> = {
  video: {
    // Kling 4.0: a 30 s take (up to 6 shots) in one call, with @Elements and reference clips.
    // H3 Max Turbo: the cheap draft take (about $0.14 for 5 s at 768P in November), with sound.
    cloud: [CINEMA_MODEL, "minimax-h3", "seedance-2-5", "kling-4", "kling-3", "veo-3-1", "minimax-h3-max", "minimax-h3-max-turbo"],
    open: [CINEMA_MODEL, "oss-minimax-h3", "oss-ltx25", "oss-wan22-14b"],
  },
  image: { cloud: [CINEMA_STILL_MODEL, "nano-banana-pro", "seedream-5-pro"], open: [CINEMA_STILL_MODEL, "oss-ideogram-4", "oss-qwen-image-21", "oss-krea2-realism", "oss-moss-image"] },
};

/**
 * LTX-2.3's built-in camera LoRA (fal's `camera_lora`) for each of the 33 moves, where one of its seven fits; null =
 * no fit (research studios[cinema-studio].original.cameraLora: a zoom is taken as a dolly, pans and tilts have none).
 */
export const CINEMA_CAMERA_LORA: Record<string, string | null> = {
  snorricam: null,
  "robot-arm": null,
  "tilt-up": null,
  "rack-focus": null,
  "tilt-down": null,
  pov: null,
  "pan-left": null,
  "crane-up": "jib_up",
  "pan-right": null,
  "crane-down": "jib_down",
  "side-tracking": null,
  "pedestal-up": "jib_up",
  "pedestal-down": "jib_down",
  handheld: null,
  tracking: null,
  "drone-orbit": null,
  "dolly-zoom": null,
  "aerial-pullback": "dolly_out",
  "static-shot": "static",
  "bullet-time": null,
  "whip-pan": null,
  "slow-zoom-in": "dolly_in",
  "arc-left": null,
  "slow-zoom-out": "dolly_out",
  "arc-right": null,
  "truck-right": "dolly_right",
  "dolly-in": "dolly_in",
  "truck-left": "dolly_left",
  "dolly-out": "dolly_out",
  "slider-right": "dolly_right",
  "crush-zoom": null,
  "slider-left": "dolly_left",
  "helicopter-shot": null,
};

/** The longest take one LTX-2.3 call makes (481 frames at 24 fps); a longer one adds the rest with an extend. */
export const CINEMA_MAX_SECONDS = 20;

/** What an Original runs on each engine, for the model menus (its own tagline covers both). */
export const ORIGINAL_LINES: Record<string, Record<Engine, string>> = {
  [CINEMA_MODEL]: {
    open: "Camera moves on your GPU · 3 or 5 s · free",
    cloud: "Camera moves with sound · up to 30 s",
  },
  [CINEMA_STILL_MODEL]: {
    open: "Film stills on your GPU · free",
    cloud: "Film stills in the cloud",
  },
  [SOUL_BUILDER_MODEL]: {
    open: "OpenHiggsfield Portraits looks on your GPU · free",
    cloud: "OpenHiggsfield Portraits looks in the cloud",
  },
};

/** The line a model menu shows: an Original's line for this engine, else the model's tagline. */
export const modelLine = (m: Pick<ModelDef, "id" | "tagline">, engine: Engine): string => ORIGINAL_LINES[m.id]?.[engine] ?? m.tagline;

export interface ReferenceCheck {
  images: number;
  videos: number[];
  audios: number[];
  elements: number;
}

/** Check reference counts and durations. Durations in seconds (NaN = unknown yet). */
export function checkReferences(r: ReferenceCheck): string | null {
  const L = REFERENCE_LIMITS;
  if (r.images > L.images) return `Choose up to ${L.images} images`;
  if (r.videos.length > L.videos) return `Choose up to ${L.videos} videos`;
  if (r.audios.length > L.audios) return `Choose up to ${L.audios} audio files`;
  if (r.images + r.videos.length + r.audios.length + r.elements > L.total) return `Choose up to ${L.total} input media items, including Elements`;
  const known = (xs: number[]) => xs.filter((d) => Number.isFinite(d));
  if (known(r.videos).some((d) => d < L.clipMin || d > L.clipMax)) return `Choose clips of at least ${L.clipMin} seconds and up to ${L.clipMax} seconds`;
  if (known(r.audios).some((d) => d < L.clipMin || d > L.clipMax)) return `Choose recordings of at least ${L.clipMin} seconds and up to ${L.clipMax} seconds`;
  if (known(r.videos).reduce((a, b) => a + b, 0) > L.totalVideo) return `Keep the combined clips within ${L.totalVideo} seconds`;
  if (known(r.audios).reduce((a, b) => a + b, 0) > L.totalAudio) return `Keep the combined audio within ${L.totalAudio} seconds`;
  return null;
}

// ---------------------------------------------------------------------------
// Grid generation (cinemaStudio.imageMode.grid)

export const GRID_SIZES: { id: GridSize; name: string }[] = [
  { id: "2x2", name: "2×2" },
  { id: "3x3", name: "3×3" },
  { id: "4x4", name: "4×4" },
];

export const GRID_TYPES: { id: GridType; name: string; description: string; instruction: string }[] = [
  { id: "freeform", name: "Freeform", description: "Different frames from the same scene", instruction: "different, distinct frames from the same scene, each with its own composition" },
  { id: "zooms", name: "Zooms", description: "The same moment, from wide to extreme close-up", instruction: "the same moment at progressively tighter framing, from an extreme wide shot in the first panel to an extreme close-up in the last" },
  { id: "shots", name: "Shots", description: "Coverage: the moment from many angles", instruction: "the same moment covered from different camera angles: wide, medium, close-up, over-the-shoulder, low angle, high angle, profile, insert detail and point of view" },
  { id: "next_shots", name: "Next shots", description: "What happens next, shot by shot", instruction: "consecutive shots that continue the story forward in time, one beat per panel" },
  { id: "prev_shots", name: "Previous shots", description: "What led up to this moment", instruction: "the shots that lead up to this moment, one beat per panel, the last panel being the moment itself" },
];

export function gridDims(size: GridSize): { rows: number; cols: number } {
  const n = Number(size[0]);
  return { rows: n, cols: n };
}

/** One prompt for the whole contact sheet; every panel shares the same context. */
export function gridPrompt(scene: string, size: GridSize, type: GridType): string {
  const { rows, cols } = gridDims(size);
  const t = GRID_TYPES.find((g) => g.id === type) ?? GRID_TYPES[0];
  return [
    `A cinematic contact sheet: a ${cols}×${rows} grid of ${rows * cols} equally sized film stills separated by thin, straight white gutters, the grid filling the frame edge to edge, every panel a clean picture of the scene alone`,
    `The panels, in reading order (left to right, top to bottom), show ${t.instruction}`,
    `Same characters, wardrobe, location, lighting and colour grade in every panel`,
    `Scene: ${tidy(scene)}`,
  ].join(". ") + ".";
}

// ---------------------------------------------------------------------------
// Soul Cast (cinemaStudio.soulCast, parity-image-studios.json → characterSheet.soulCast)

export interface CastField {
  key: string;
  label: string;
  tab: string;
  question?: string;
  kind: "list" | "ruler" | "multi";
  options: (string | number)[];
  default?: string | number;
  /** "${v}M", "{v}s", "{v}yo" */
  format?: string;
  /** Also takes a free-text description (≤ 300 characters). */
  manual?: boolean;
  /** Shown only when this returns true. */
  when?: (v: CastValues) => boolean;
}

const BEARDED = ["Beard", "Long beard", "Mustache", "Short beard"];

export const SOUL_CAST_FIELDS: CastField[] = [
  { key: "genre", label: "Genre", tab: "Genre", question: "What kind of story is this?", kind: "list", options: ["Action", "Adventure", "Comedy", "Drama", "Thriller", "Horror", "Detective", "Romance", "Sci-Fi", "Fantasy", "War", "Western", "Historical", "Sitcom"] },
  { key: "budget", label: "Budget", tab: "Budget", question: "How much can the production spend?", kind: "ruler", options: [10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 150, 200, 250, 300, 350, 400, 450, 500], default: 250, format: "${v}M" },
  { key: "era", label: "Era", tab: "Era", question: "Choose a decade", kind: "ruler", options: [1900, 1910, 1920, 1930, 1940, 1950, 1960, 1970, 1980, 1990, 2000, 2010, 2020], default: 2020, format: "{v}s" },
  { key: "archetype", label: "Archetype", tab: "Archetype", question: "What role do they play?", kind: "list", options: ["Hero", "Rival", "Witness", "Protector", "Investigator", "Outsider", "Apprentice", "Mentor", "Rebel", "Inventor", "Trickster", "Leader"] },
  { key: "gender", label: "Gender", tab: "Identity", kind: "list", options: ["Male", "Female"] },
  { key: "race", label: "Race", tab: "Identity", kind: "list", options: ["White", "Black", "Asian", "Latino", "Indigenous", "Mixed"] },
  { key: "age", label: "Age", tab: "Identity", kind: "ruler", options: [20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70], format: "{v}yo" },
  { key: "build", label: "Build", tab: "Physical Appearance", kind: "list", options: ["Slim", "Average", "Athletic", "Muscular", "Stocky", "Plus-size"] },
  { key: "height", label: "Height", tab: "Physical Appearance", kind: "ruler", options: ["Very short", "Short", "Average", "Tall", "Very tall"] },
  { key: "eye_color", label: "Eye Color", tab: "Physical Appearance", kind: "list", options: ["Brown", "Blue", "Green", "Hazel", "Gray", "Amber"], manual: true },
  { key: "hair_style", label: "Hair Style", tab: "Physical Appearance", kind: "list", options: ["Short", "Medium", "Long", "Very long", "Ponytail", "Bun", "Braids", "Dreadlocks", "Afro", "Fringe/Bangs", "Undercut", "Slick back", "Messy", "Shaved sides", "Bald"] },
  { key: "hair_texture", label: "Hair Texture", tab: "Physical Appearance", kind: "list", options: ["Straight", "Wavy", "Curly", "Coily"] },
  { key: "hair_color", label: "Hair Color", tab: "Physical Appearance", kind: "list", options: ["Black", "Brown", "Blonde", "Red", "Gray", "White", "Auburn"], manual: true },
  { key: "facial_hair", label: "Facial Hair", tab: "Physical Appearance", kind: "list", options: ["Clean-shaven", "Stubble", "Beard", "Short beard", "Mustache", "Long beard"], when: (v) => v.gender !== "Female" },
  { key: "facial_hair_color", label: "Facial Hair Color", tab: "Physical Appearance", kind: "list", options: ["Black", "Brown", "Blonde", "Red", "Gray", "White", "Light brown", "Auburn"], manual: true, when: (v) => v.gender !== "Female" && BEARDED.includes(String(v.facial_hair)) },
  { key: "imperfections", label: "Details", tab: "Details", question: "What makes them recognizable?", kind: "multi", options: ["Facial scar", "Freckles", "Tattoos", "Eye patch", "Dimples", "Birthmark"], manual: true },
  { key: "outfit", label: "Outfit", tab: "Outfit", question: "What are they wearing?", kind: "list", options: ["Casual", "Formal", "High Fashion", "Military", "Sporty", "Workwear", "Vintage", "Punk", "Rain gear", "Evening wear"], manual: true },
];

export const SOUL_CAST_TABS = [...new Set(SOUL_CAST_FIELDS.map((f) => f.tab))];
export const castDefaults = (): CastValues => ({ budget: 250, era: 2020 });

/** Randomized cast fields: genre, era, race, gender, age and archetype. */
export function randomizeCast(values: CastValues, rand: () => number = Math.random): CastValues {
  const pick = (key: string) => {
    const f = SOUL_CAST_FIELDS.find((x) => x.key === key)!;
    return f.options[Math.floor(rand() * f.options.length) % f.options.length];
  };
  const next: CastValues = { ...values };
  for (const k of ["genre", "era", "race", "gender", "age", "archetype"]) next[k] = pick(k);
  if (next.gender === "Female") {
    delete next.facial_hair;
    delete next.facial_hair_color;
  }
  return next;
}

/** Only the fields that are visible for these values (facial hair hides for women, its colour without a beard). */
export function visibleCast(values: CastValues): CastValues {
  const out: CastValues = {};
  for (const f of SOUL_CAST_FIELDS) {
    if (f.when && !f.when(values)) continue;
    if (values[f.key] !== undefined && values[f.key] !== "") out[f.key] = values[f.key];
    const manual = values[`${f.key}_text`];
    if (f.manual && typeof manual === "string" && manual.trim()) out[`${f.key}_text`] = manual.trim().slice(0, 300);
  }
  return out;
}

const castText = (v: CastValues, key: string) => {
  const manual = v[`${key}_text`];
  if (typeof manual === "string" && manual.trim()) return manual.trim().slice(0, 300);
  const val = v[key];
  return Array.isArray(val) ? val.join(", ") : val === undefined || val === "" ? undefined : String(val);
};

/** The casting prompt: a turnaround character sheet from the Soul Cast choices. */
export function castPrompt(values: CastValues, description?: string): string {
  const v = visibleCast(values);
  const t = (k: string) => castText(v, k)?.toLowerCase();
  const film = [t("genre") && `${t("genre")} film`, v.budget && `with a $${v.budget}M budget`, v.era && `set in the ${v.era}s`].filter(Boolean).join(" ");
  const who = [v.age && `${v.age}-year-old`, t("race"), t("gender") === "male" ? "man" : t("gender") === "female" ? "woman" : "person"].filter(Boolean).join(" ");
  const looks = [
    t("archetype") && `the ${t("archetype")} archetype`,
    t("build") && `${t("build")} build`,
    t("height") && `${t("height")} height`,
    t("eye_color") && `${t("eye_color")} eyes`,
    (t("hair_style") || t("hair_color") || t("hair_texture")) &&
      (t("hair_style") === "bald" ? "bald" : `${[t("hair_texture"), t("hair_color")].filter(Boolean).join(" ")} hair${t("hair_style") ? ` (${t("hair_style")})` : ""}`.trim()),
    t("facial_hair") && (t("facial_hair_color") && t("facial_hair") !== "clean-shaven" ? `${t("facial_hair_color")} ${t("facial_hair")}` : t("facial_hair")),
    t("imperfections") && `distinguishing details: ${t("imperfections")}`,
    t("outfit") && `wearing a ${t("outfit")} outfit`,
  ].filter(Boolean);
  return [
    `Casting turnaround sheet for an original film character${film ? ` in a ${film}` : ""}: a ${who}${looks.length ? `, ${looks.join(", ")}` : ""}`,
    tidy(description) || undefined,
    "Full-body front view, three-quarter view, side profile and back view side by side, plus a close-up portrait of the face, on a seamless neutral studio backdrop with soft, even lighting",
    "The same person, face and wardrobe in every view, the views alone on the backdrop; photorealistic, natural skin texture",
  ]
    .filter(Boolean)
    .join(". ") + ".";
}

/** A starting name for the saved element ("Rebel, 30s"); renamed on the element page. */
export function castName(values: CastValues): string {
  if (values.archetype) return values.age ? `${values.archetype} ${values.age}` : String(values.archetype);
  return values.genre ? `${values.genre} lead` : "Cast member";
}

// ---------------------------------------------------------------------------
// Soul Location (cinemaStudio.soulLocation)

/**
 * Other views of a location. `pose` is the camera the Multiple-Angles LoRA moves to (0° = where the still was
 * taken, 180° = the reverse angle; zoom 0 wide … 5 as framed … 10 close), as the Angles app and 3D re-shoots read it.
 */
export const LOCATION_VIEWS: { id: string; name: string; prompt: string; pose: ScenePose }[] = [
  { id: "reverse", name: "Reverse angle", prompt: "Show the same location from the opposite direction (a reverse angle), as if the camera turned around", pose: { horizontal: 180, vertical: 0, zoom: 5 } },
  { id: "wide", name: "Wider", prompt: "Show the same location from further back, a wider establishing view that reveals more of it", pose: { horizontal: 0, vertical: 0, zoom: 0 } },
  { id: "close", name: "Closer, eye level", prompt: "Show the same location from closer in, at eye level, framing the most interesting part of the set", pose: { horizontal: 0, vertical: 0, zoom: 8 } },
  { id: "high", name: "High angle", prompt: "Show the same location from a high angle looking down, as from a crane or a balcony", pose: { horizontal: 0, vertical: 60, zoom: 3 } },
];

/** An empty 16:9 set: the place itself is the subject. */
export function locationPrompt(description: string, settings: DirectorSettings): string {
  const camera = cameraWords(settings, true);
  const palette = paletteWords(settings.palette);
  const light = lightingWords(settings.lighting);
  return [
    `Establishing shot of a film location: ${tidy(description)}`,
    "An empty set, the place itself the only subject, wide 16:9 composition with depth, production-designed detail, cinematic lighting",
    camera,
    light,
    palette,
  ]
    .filter(Boolean)
    .join(". ") + ".";
}

const LOCATION_KEEP = "Keep everything about the place the same: architecture, props, materials, time of day, lighting and colour grade. The place stands empty";

export function locationViewPrompt(view: string, description?: string): string {
  const v = LOCATION_VIEWS.find((x) => x.id === view) ?? LOCATION_VIEWS[0];
  return `${v.prompt}. ${LOCATION_KEEP}${tidy(description) ? `. ${tidy(description)}` : ""}.`;
}

// ---------------------------------------------------------------------------
// Compile: Director settings → model fields and/or prompt words

const find = (list: DirectorOption[], slug: string | null | undefined) => (slug ? list.find((o) => o.slug === slug) : undefined);
export const optionName = (list: DirectorOption[], slug: string | null | undefined) => find(list, slug)?.name ?? "Auto";

export function paletteHex(choice: PaletteChoice | null | undefined): string[] | undefined {
  if (!choice) return undefined;
  if (choice.kind === "preset") return paletteBySlug(choice.slug)?.hex;
  return choice.hex.length ? choice.hex : undefined;
}

export function paletteLabel(choice: PaletteChoice | null | undefined): string | undefined {
  if (!choice) return undefined;
  return choice.kind === "preset" ? paletteBySlug(choice.slug)?.name : choice.name || "Custom palette";
}

export function emotionStep(choice: EmotionChoice | undefined): (EmotionStep & { family: EmotionFamily; color: string }) | undefined {
  if (!choice) return undefined;
  const family = EMOTION_FAMILIES.find((f) => f.name === choice.family);
  const i = Math.max(0, Math.min(2, Math.round(choice.step)));
  const step = family?.steps[i];
  return family && step ? { ...step, family, color: family.colors[i] } : undefined;
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** "@maya walks in" + Sadness → "@maya (looking down sadly) walks in" (first mention of each character). */
export function applyEmotions(prompt: string, emotions: DirectorSettings["emotions"]): string {
  let out = prompt;
  for (const [handle, choice] of Object.entries(emotions ?? {})) {
    const step = emotionStep(choice);
    if (!step) continue;
    const re = new RegExp(`@${escapeRe(handle)}(?![\\p{L}\\p{N}_-])`, "iu");
    const m = re.exec(out);
    if (!m) continue;
    const at = m.index + m[0].length;
    if (out.slice(at).trimStart().startsWith(step.prompt)) continue;
    out = `${out.slice(0, at)} ${step.prompt}${out.slice(at)}`;
  }
  return out;
}

function eraWords(era: DirectorOption): string {
  return /^\d{4}s$/.test(era.slug ?? "") ? era.slug! : era.name;
}

/** "Shot on 35mm film with an anamorphic lens, 50mm, f/1.4" (only the parts that are set). */
export function cameraWords(s: DirectorSettings, includeAperture = true, skip: { body?: boolean; lens?: boolean; aperture?: boolean } = {}): string | undefined {
  const body = skip.body ? undefined : find(CAMERA_BODIES, s.camera);
  const lens = skip.lens ? undefined : find(LENSES, s.lens);
  const focal = find(FOCAL_LENGTHS, s.focal);
  const aperture = !includeAperture || skip.aperture ? undefined : find(APERTURES, s.aperture);
  const bits = [
    body && `shot on ${body.name === "Modern" ? "a modern digital cinema camera" : body.name === "DV Camcorder" ? "a DV camcorder" : body.name} (${lcFirst(body.description)})`,
    lens && `${body ? "with" : "shot with"} ${/^[aeiou]/i.test(lens.name) ? "an" : "a"} ${lens.name.toLowerCase()} lens (${lcFirst(lens.description)})`,
    focal && `${focal.name} focal length (${lcFirst(focal.description)})`,
    aperture && `${aperture.name.replace(/ .*/, "")} aperture (${lcFirst(aperture.description)})`,
  ].filter(Boolean) as string[];
  if (!bits.length) return undefined;
  const text = bits.join(", ");
  return text.charAt(0).toUpperCase() + text.slice(1);
}

const HUE_NAMES: [number, string][] = [
  [15, "red"],
  [40, "orange"],
  [65, "amber"],
  [80, "yellow"],
  [160, "green"],
  [195, "teal"],
  [250, "blue"],
  [290, "violet"],
  [335, "magenta"],
  [360, "red"],
];

/** A rough colour name for prompt text ("warm orange", "pale blue", "white"). */
export function colorName(hex: string): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  const r = ((n >> 16) & 255) / 255;
  const g = ((n >> 8) & 255) / 255;
  const b = (n & 255) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  if (d < 0.08) return l > 0.85 ? "white" : l < 0.15 ? "black" : "neutral grey";
  let h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h = (h * 60 + 360) % 360;
  const name = HUE_NAMES.find(([limit]) => h < limit)?.[1] ?? "red";
  const tone = l > 0.75 ? "pale " : l < 0.3 ? "deep " : "";
  const temp = h < 70 || h >= 335 ? "warm " : h >= 160 && h < 290 ? "cool " : "";
  return `${tone || temp}${name}`.trim();
}

export function rigError(lights: LightSource[]): string | null {
  if (!lights.length) return "Add a light to the rig";
  if (lights.length > MAX_LIGHTS) return `Use one or two lights in a custom rig`;
  for (const l of lights) {
    if (!/^#[0-9a-f]{6}$/i.test(l.color)) return "Use six hex digits after #";
    if (!Number.isInteger(l.brightness) || l.brightness < 0 || l.brightness > 100) return "Set brightness to a whole number from 0 to 100";
    if (!Number.isInteger(l.diffuse) || l.diffuse < 0 || l.diffuse > 100) return "Set diffusion to a whole number from 0 to 100";
    if (!LIGHT_DIRECTIONS.includes(l.direction)) return "Set each light direction";
  }
  return null;
}

export function lightingWords(choice: LightingChoice | null | undefined): string | undefined {
  if (!choice) return undefined;
  if (choice.kind === "preset") {
    const p = find(LIGHTING_PRESETS, choice.slug);
    return p ? `Lighting: ${p.name.toLowerCase()}, ${lcFirst(p.description)}` : undefined;
  }
  if (rigError(choice.lights)) return undefined;
  const names = ["key light", "second light"];
  const lights = choice.lights.map(
    (l, i) =>
      `${names[i]} from the ${l.direction.replace(/-/g, " ")}, ${colorName(l.color)} (${l.color.toLowerCase()}) at ${l.brightness}% brightness, ${l.diffuse >= 60 ? "soft and diffuse" : l.diffuse >= 30 ? "semi-soft" : "hard"} (${l.diffuse}% diffusion)`,
  );
  return `Lighting rig: ${lights.join("; ")}`;
}

export function paletteWords(choice: PaletteChoice | null | undefined): string | undefined {
  const hex = paletteHex(choice);
  if (!hex) return undefined;
  const name = choice?.kind === "preset" ? ` "${paletteLabel(choice)}"` : "";
  return `Colour grade following the${name} palette ${hex.map((h) => h.toLowerCase()).join(", ")} (shadows to highlights, accent ${hex[hex.length - 1].toLowerCase()})`;
}

export function movesWords(moves: string[]): string | undefined {
  const ms = moves.map((m) => moveBySlug(m)).filter((m): m is CameraMove => !!m);
  if (!ms.length) return undefined;
  if (ms.length === 1) return `Camera: ${ms[0].phrase}`;
  return `Camera moves, in this order: ${ms.map((m, i) => `${i === 0 ? "first" : i === ms.length - 1 ? "finally" : "then"} ${m.phrase}`).join("; ")}`;
}

/** The brief rides along with every prompt; long briefs are cut at a sentence. */
export function briefWords(brief: string | undefined): string | undefined {
  const b = (brief ?? "").replace(/\s+/g, " ").trim();
  if (!b) return undefined;
  const cut = b.length > 900 ? `${b.slice(0, 900).replace(/[^.!?]*$/, "").trim() || b.slice(0, 900)}` : b;
  return `Project brief: ${tidy(cut)}`;
}

export interface CompileInput {
  prompt: string;
  settings: DirectorSettings;
  moves?: string[];
  brief?: string;
  mode: CinemaMode;
  /** "native": Cinema Studio 4.0 reads the Director fields itself; "prompt": everything goes into words. */
  target: "native" | "prompt";
}

export interface CompiledDirector {
  prompt: string;
  /** Cinema Studio 4.0 fields (params.extra): genre, era, pacing, camera_model, camera_lens, camera_aperture, light, color_palette, camera_movement. */
  extra: Record<string, string>;
}

/**
 * Turn the Director's Panel into what a model understands. Auto fields are left out. On the native
 * target only what Cinema Studio 4.0 can't take as a field (focal length, the moves after the first,
 * a custom palette or light rig) is written into the prompt; on the prompt target, everything is.
 */
export function compileDirector(input: CompileInput): CompiledDirector {
  const s = input.settings ?? {};
  const native = input.target === "native";
  const video = input.mode === "video";
  const extra: Record<string, string> = {};
  const parts: (string | undefined)[] = [];

  const genre = find(GENRES, s.genre);
  const era = find(ERAS, s.era);
  const tempo = video ? find(TEMPOS, s.tempo) : undefined;
  if (native) {
    if (genre) extra.genre = genre.slug!;
    if (era) extra.era = era.slug!;
    if (tempo) extra.pacing = tempo.slug!;
  } else {
    if (genre) parts.push(`${genre.name} film: ${lcFirst(genre.description)}`);
    if (era) parts.push(`Set in the ${eraWords(era)}: ${lcFirst(era.description)}`);
    if (tempo) parts.push(`Montage pacing: ${tempo.name.toLowerCase()}, ${lcFirst(tempo.description)}`);
  }

  const body = find(CAMERA_BODIES, s.camera);
  const lens = find(LENSES, s.lens);
  const aperture = find(APERTURES, s.aperture);
  if (native) {
    if (body) extra.camera_model = body.slug!;
    if (lens) extra.camera_lens = lens.slug!;
    if (aperture) extra.camera_aperture = aperture.slug!;
  }
  parts.push(cameraWords(s, true, native ? { body: true, lens: true, aperture: true } : {}));

  const moves = video ? (input.moves ?? []).filter((m) => moveBySlug(m)) : [];
  if (native && moves.length) {
    extra.camera_movement = moves[0];
    if (moves.length > 1) parts.push(`${movesWords(moves)}`);
  } else parts.push(movesWords(moves));

  if (native && s.lighting?.kind === "preset" && find(LIGHTING_PRESETS, s.lighting.slug)) extra.light = s.lighting.slug;
  else parts.push(lightingWords(s.lighting));

  if (native && s.palette?.kind === "preset" && paletteBySlug(s.palette.slug)) extra.color_palette = s.palette.slug;
  else parts.push(paletteWords(s.palette));

  const scene = tidy(applyEmotions(input.prompt ?? "", s.emotions));
  const text = [briefWords(input.brief), scene, ...parts]
    .filter((p): p is string => !!p && !!p.trim())
    .map((p) => tidy(p))
    .join(". ");
  return { prompt: text ? `${text}.` : "", extra };
}

/**
 * Cinema Studio 4.0's own Director fields, as a request stored before Fuobe stopped calling its API carried them
 * (params.extra: compileDirector's native target), in words for any other model: what compileDirector's prompt target
 * writes for the same picks. A slug Fuobe doesn't know is left out. The server reads it when it moves such a request to
 * the model that replaced it (src/lib/catalog/replaced.ts).
 */
export function directorFieldWords(fields: Record<string, string>): string {
  const preset = (slug: string) => ({ kind: "preset" as const, slug });
  const settings: DirectorSettings = {
    genre: fields.genre,
    era: fields.era,
    tempo: fields.pacing,
    camera: fields.camera_model,
    lens: fields.camera_lens,
    aperture: fields.camera_aperture,
    lighting: fields.light ? preset(fields.light) : null,
    palette: fields.color_palette ? preset(fields.color_palette) : null,
  };
  const moves = fields.camera_movement ? [fields.camera_movement] : [];
  return compileDirector({ prompt: "", settings, moves, mode: "video", target: "prompt" }).prompt;
}

/** "Noir · 80s · Calm" — the Director chips' summary. */
export function directorSummary(s: DirectorSettings): string[] {
  return [
    find(GENRES, s.genre)?.name,
    find(ERAS, s.era)?.name,
    find(TEMPOS, s.tempo)?.name,
    find(CAMERA_BODIES, s.camera)?.name,
    find(LENSES, s.lens)?.name,
    find(FOCAL_LENGTHS, s.focal)?.name,
    find(APERTURES, s.aperture)?.name.replace(/ .*/, ""),
    s.lighting?.kind === "preset" ? find(LIGHTING_PRESETS, s.lighting.slug)?.name : s.lighting ? "Custom light" : undefined,
    paletteLabel(s.palette),
  ].filter((x): x is string => !!x);
}

/** Cinematic stills need the camera, lens and focal length. */
export function stillCameraMissing(s: DirectorSettings): string | null {
  const missing = [!s.camera && "camera", !s.lens && "lens", !s.focal && "focal length"].filter(Boolean);
  return missing.length ? `Complete the camera setup. Choose a ${missing.join(", ")}` : null;
}

// ---------------------------------------------------------------------------
// Planning: which model, which steps

/** A model as it runs on this engine: a Fuobe Original (both engines) keeps that engine's routes, options and price. */
function modelOn(id: string, engine: Engine): ModelDef | undefined {
  const m = getModel(id);
  return m && dualEngine(m) ? onEngine(m, engine) : m;
}

/** Fuobe Cinema in the cloud: LTX-2.3 makes any whole second up to 20 (a frame count at 24 fps). */
const anyLength = (m: ModelDef) => m.id === CINEMA_MODEL && m.engine === "cloud";

/**
 * Open camera route for a move: a camera LoRA (from the motion preset), else a Fun Camera pose, else
 * prompt only. Both need a start frame: the camera LoRAs are trained on Wan 2.2 image-to-video.
 */
export function openCameraRoute(slug: string, hasStartFrame: boolean): { via: "lora" | "fun-camera" | "prompt"; loras?: LoraRef[]; trigger?: string; pose?: string } {
  const move = moveBySlug(slug);
  if (!move) return { via: "prompt" };
  const preset = move.motionId ? getPreset(move.motionId) : undefined;
  // Fuobe DoP's Wan LoRAs (an LTX-2.3 or LTX-2.5 motion's LoRA can't load on Wan 2.2), else a Fun Camera pose.
  const wan = preset?.open?.modelId === DOP_MODEL ? preset.open : undefined;
  const loras = wan?.loras;
  if (loras?.length && hasStartFrame) return { via: "lora", loras, trigger: triggerOf(loras) };
  const pose = move.funCamera ?? (typeof wan?.params?.extra?.cameraMotion === "string" ? wan.params.extra.cameraMotion : undefined);
  if (pose && hasStartFrame) return { via: "fun-camera", pose };
  return { via: "prompt" };
}

/** How Fuobe Cinema makes a camera move on an engine. */
export type CinemaMoveRoute =
  /** Cloud: LTX-2.3's built-in camera LoRA (fal's camera_lora); no start frame needed. */
  | { via: "camera-lora"; cameraLora: string }
  /** The move's Wan 2.2 camera LoRA: on Fuobe Cinema (Wan 2.2 Lightning) on the GPU, on Fuobe DoP (fal's Wan 2.2 A14B) in the cloud. */
  | { via: "lora"; modelId: string; loras: LoraRef[]; trigger?: string }
  /** Open: a Wan 2.2 Fun Camera pose. */
  | { via: "fun-camera"; pose: string }
  /** Cloud: a hosted open model's own move (Rack Focus: LTX-2.5's focus_shift). */
  | { via: "hosted-move"; modelId: string; cameraMotion: string }
  /**
   * The move's words only; `frame`: a start frame would let a LoRA, pose or hosted move drive it; `key`: its camera LoRA
   * downloads from civitai, and without a civitai key fal can't get it.
   */
  | { via: "prompt"; frame?: boolean; key?: boolean };

/**
 * A camera move on Fuobe Cinema (research studios[cinema-studio].original.cameraLora). In the cloud: LTX-2.3's camera
 * LoRA where one fits, else (with a start frame) the move's Wan 2.2 LoRA on Fuobe DoP or a hosted model's own move, else
 * words. On the user's GPU: the move's Wan 2.2 LoRA or a Fun Camera pose (with a start frame), else words. A LoRA licensed
 * for the GPU only goes to the cloud too unless the run marks it kept there (Settings → Models & licences), and one that
 * downloads from civitai goes only with a civitai key (`civitai: false`: none is set; the cloud run would stop at the
 * download, so the move runs on its words).
 */
export function cinemaMoveRoute(slug: string, engine: Engine, hasStartFrame: boolean, opts: { civitai?: boolean } = {}): CinemaMoveRoute {
  const move = moveBySlug(slug);
  if (!move) return { via: "prompt" };
  if (engine === "open") {
    const r = openCameraRoute(slug, hasStartFrame);
    if (r.via === "lora" && r.loras?.length) return { via: "lora", modelId: CINEMA_MODEL, loras: r.loras, trigger: r.trigger };
    if (r.via === "fun-camera" && r.pose) return { via: "fun-camera", pose: r.pose };
    return { via: "prompt", frame: !hasStartFrame && openCameraRoute(slug, true).via !== "prompt" };
  }
  const cameraLora = CINEMA_CAMERA_LORA[slug];
  if (cameraLora) return { via: "camera-lora", cameraLora };
  const cloud = move.motionId ? getPreset(move.motionId)?.cloud : undefined;
  const hostable = (cloud?.modelId === DOP_MODEL ? (cloud.loras ?? []) : []).filter((l) => !localOnly(l));
  const key = opts.civitai === false && hostable.some((l) => !l.hostedUrl && needsToken(l.url));
  const loras = key ? [] : hostable;
  const motion = cloud?.modelId === LTX25_HOSTED ? cloud.params?.extra?.camera_motion : undefined;
  if (!hasStartFrame) return { via: "prompt", frame: loras.length > 0 || typeof motion === "string", ...(key && { key }) };
  if (loras.length) return { via: "lora", modelId: DOP_MODEL, loras, trigger: triggerOf(loras) };
  if (typeof motion === "string") return { via: "hosted-move", modelId: LTX25_HOSTED, cameraMotion: motion };
  return { via: "prompt", ...(key && { key }) };
}

/** The chain-slot placeholder a planned step uses for the palette swatch (the server swaps in the real PNG). */
export const SWATCH_PLACEHOLDER = "/api/files/placeholder.png";

const PLACEHOLDER = { image: "/api/files/placeholder.png", video: "/api/files/placeholder.mp4", audio: "/api/files/placeholder.wav" };

/** A dependent step's request with placeholder inputs in its chain slots (to plan and price it before its inputs exist). */
export function withPlaceholders(step: CinemaStep): GenerationRequest {
  const req = step.request;
  if (!req.chain?.length) return req;
  const inputs = { ...req.inputs };
  // Images with a place (ChainSlot.at: a film's frames that earlier steps make) go in after the others, as the runner puts them.
  const placed = req.chain.filter((c) => c.slot === "images" && c.at !== undefined && c.at >= 0).sort((a, b) => a.at! - b.at!);
  for (const c of req.chain) {
    if (placed.includes(c)) continue;
    if (c.slot === "images") inputs.images = c.position === "first" ? [PLACEHOLDER.image, ...(inputs.images ?? [])] : [...(inputs.images ?? []), PLACEHOLDER.image];
    else if (c.slot === "videos") inputs.videos = [...(inputs.videos ?? []), PLACEHOLDER.video];
    else if (c.slot === "endImage") inputs.endImage = PLACEHOLDER.image;
    else if (c.slot === "video") inputs.video = PLACEHOLDER.video;
    else if (c.slot === "audio" || c.slot === "voiceAudio") inputs[c.slot] = PLACEHOLDER.audio;
  }
  for (const c of placed) {
    const list = [...(inputs.images ?? [])];
    list.splice(Math.min(c.at!, list.length), 0, PLACEHOLDER.image);
    inputs.images = list;
  }
  return { ...req, inputs };
}

type ClipKey = "videos" | "audios";
const CLIP_WORDS: Record<ClipKey, string> = { videos: "reference videos", audios: "reference audio" };

/**
 * Whether `model` sends reference clips of this kind for `op`: every one of its routes for the
 * operation has a field for inputs.videos / inputs.audios (so whichever provider runs it, they go), or is a ComfyUI graph
 * of a model whose options say how many it takes.
 */
export function takesClips(model: ModelDef, op: Operation, key: ClipKey): boolean {
  const routes = routesFor(model, op);
  // A ComfyUI graph has no field map: the model's own limit says it takes them (MiniMax H3's references on your GPU).
  const o = model.options as { maxVideos?: number; maxAudios?: number };
  const comfyTakes = (key === "videos" ? o.maxVideos : o.maxAudios) ?? 0;
  return routes.length > 0 && routes.every((r) => (r.provider === "comfyui" ? comfyTakes > 0 : !!(r.map as Record<string, unknown> | undefined)?.[key]));
}

/** The most clips of a kind the model takes (the catalog's maxVideos / maxAudios, else the studio's limit). */
function clipMax(model: ModelDef, key: ClipKey): number {
  const o = model.options as { maxVideos?: number; maxAudios?: number };
  return (key === "videos" ? o.maxVideos : o.maxAudios) ?? REFERENCE_LIMITS[key];
}

/**
 * The reference clips a step sends: the ones the model's routes for `op` can take (up to its limit).
 * The rest are left out with a note that says so, naming models in `others` that would take them.
 */
function clipInputs(model: ModelDef, op: Operation, input: CinemaGenerateInput, notes: string[], others: ModelDef[] = []): { videos?: string[]; audios?: string[] } {
  const out: { videos?: string[]; audios?: string[] } = {};
  const dropped: ClipKey[] = [];
  for (const key of ["videos", "audios"] as const) {
    const list = input[key] ?? [];
    if (!list.length) continue;
    if (!takesClips(model, op, key)) {
      dropped.push(key);
      continue;
    }
    const max = clipMax(model, key);
    if (list.length > max) notes.push(`${model.name} takes up to ${max} ${CLIP_WORDS[key]}`);
    out[key] = list.slice(0, max);
  }
  if (dropped.length) {
    const words = dropped.map((k) => CLIP_WORDS[k]).join(" and ");
    const can = others.filter((m) => m.id !== model.id && dropped.every((k) => takesClips(m, op, k))).map((m) => m.name);
    const sent = !!(out.videos || out.audios);
    notes.push(
      can.length
        ? `${model.name} doesn't take ${words} — ${can.join(" or ")} ${can.length > 1 ? "do" : "does"}`
        : `${words.charAt(0).toUpperCase()}${words.slice(1)} aren't sent to ${model.name}${sent ? "" : " — only image references are used"}`,
    );
  }
  return out;
}

function nearest<T extends number>(values: T[], want: number): T {
  return [...values].sort((a, b) => Math.abs(a - want) - Math.abs(b - want) || a - b)[0];
}

/** Cinema's image tiers on a model whose tiers are 720p / 1080p (Fuobe Soul: about 1 and 2 megapixels). */
const IMAGE_TIER: Record<string, string> = { "1K": "720p", "2K": "1080p", "4K": "1080p" };

/** A video tier's height in pixels: "720p" and "768P" name theirs, "2K" and "4K" are 1440 and 2160. */
function tierHeight(label: string): number | undefined {
  const p = /^(\d{3,4})p$/i.exec(label);
  if (p) return Number(p[1]);
  return ({ "2k": 1440, "4k": 2160 } as Record<string, number>)[label.toLowerCase()];
}

/**
 * The model's video tier for a Cinema tier: the same one in any case ("1080p" is "1080P"), else the nearest in height,
 * the higher one on a tie. On MiniMax H3, 720p and 1080p are both its 768P (its 2K is further from 1080p).
 */
function videoTier(options: string[], want: string): string | undefined {
  const h = tierHeight(want);
  if (h === undefined) return undefined;
  const sized = options.flatMap((o) => {
    const oh = tierHeight(o);
    return oh === undefined ? [] : [{ o, d: Math.abs(oh - h), oh }];
  });
  return sized.sort((a, b) => a.d - b.d || b.oh - a.oh)[0]?.o;
}

/** Fit ratio, resolution, duration and batch to what the model takes, saying what changed. */
function fitParams(model: ModelDef, input: CinemaGenerateInput, notes: string[], kind: CinemaMode): GenParams {
  const o = model.options;
  const params: GenParams = {};
  const ar = input.aspectRatio ?? (kind === "video" ? "16:9" : "16:9");
  if (o.aspectRatios?.length && !o.aspectRatios.includes(ar)) {
    params.aspectRatio = model.defaults?.aspectRatio && o.aspectRatios.includes(model.defaults.aspectRatio) ? model.defaults.aspectRatio : o.aspectRatios[0];
    notes.push(`${model.name} doesn't make ${ar} — using ${params.aspectRatio}`);
  } else if (o.aspectRatios?.length || ar) params.aspectRatio = ar;
  const res = input.resolution;
  // A video's tiers include the ones a finishing pass reaches (MiniMax H3's 2K on your GPU), as the Resolution chip shows them.
  const tiers = (kind === "video" ? studioResolutions(o) : o.resolutions) ?? [];
  if (res && tiers.length) {
    if (tiers.includes(res)) params.resolution = res;
    else if (IMAGE_TIER[res] && tiers.includes(IMAGE_TIER[res])) {
      params.resolution = IMAGE_TIER[res];
      if (res === "4K") notes.push(`${model.name} makes up to about 2 megapixels (its ${params.resolution} size)`);
    } else if (kind === "video" && videoTier(tiers, res)) {
      const tier = videoTier(tiers, res)!;
      params.resolution = tier;
      if (tier.toLowerCase() !== res.toLowerCase()) {
        notes.push(tierHeight(tier)! < tierHeight(res)! ? `${model.name} renders up to ${tier}` : `${model.name} renders at ${tier}`);
      }
    } else {
      const order = kind === "video" ? VIDEO_RESOLUTIONS : [...IMAGE_RESOLUTIONS, "0.5K", "1.5K", "720p", "1080p"];
      const below = tiers.filter((r) => order.indexOf(r) <= order.indexOf(res) && order.indexOf(r) >= 0);
      params.resolution = below.sort((a, b) => order.indexOf(b) - order.indexOf(a))[0] ?? tiers[0];
      notes.push(`${model.name} renders up to ${params.resolution}`);
    }
  }
  // A hosted model with no sizes to pick (Kling 3.0, Seedream 5 Pro) makes its own: said, rather than the choice dropped.
  if (res && !tiers.length && model.engine === "cloud") notes.push(`${model.name} makes one size: Resolution doesn't change it`);
  if (kind === "video" && model.engine === "open" && typeof params.resolution === "string" && params.resolution.toLowerCase() === "2k") notes.push(H3_2K_OPEN_NOTE);
  if (kind === "video" && model.kind === "video") {
    const want = Math.max(DURATION.min, Math.min(DURATION.max, Math.round(input.duration ?? DURATION.default)));
    const allowed = plannedDurations(model);
    // Fuobe Cinema in the cloud: any whole second; past 20 s planVideo adds an extend for the rest.
    if (anyLength(model)) params.duration = Math.min(want, CINEMA_MAX_SECONDS);
    else {
      // A model that renders any whole second in a range (Kling 4.0: 3–30 s) makes the length asked, within it, unless
      // Cinema plans it with a few lengths of its own (MiniMax H3 on your GPU: 5, 10 or 15 s).
      const range = PLANNED_DURATIONS[model.id] ? undefined : lengthRange(model);
      params.duration = range ? Math.max(range[0], Math.min(range[1], want)) : allowed?.length ? nearest(allowed, want) : want;
      if (params.duration !== want) notes.push(`${model.name} makes ${params.duration}s clips — use Extend for longer scenes`);
    }
    if (o.audio === true) params.generateAudio = input.audio !== false;
  }
  params.numOutputs = Math.max(BATCH.min, Math.min(BATCH.max, Math.round(input.batch ?? 1)));
  return params;
}

/** The model a mode runs on this engine: the one picked from the model menu, else the Original. */
function pickModel(kind: CinemaMode, input: CinemaGenerateInput): ModelDef {
  const list = CINEMA_MODELS[kind][input.engine];
  const id = input.modelId && list.includes(input.modelId) ? input.modelId : list[0];
  const model = modelOn(id, input.engine) ?? modelOn(list[0], input.engine)!;
  return imagineArtView(model, !!input.imagineart);
}

function stepCost(req: GenerationRequest, jobsOf: Record<string, number>, step: CinemaStep): { cost: number | null; jobs: number; outputs: number } {
  // An Original is priced on the engine the step runs on (free on the user's GPU).
  const lookup = (id: string) => modelOn(id, req.engine ?? getModel(id)?.engine ?? "open");
  const p = planGeneration(withPlaceholders({ ...step, request: req }), lookup, getPreset);
  const waits = !!step.after?.length;
  const jobs = waits ? 1 : p.jobs;
  const cost = estimateCost(p.model, p.params, jobs, p.op, p.loras.length > 0 && routesFor(p.model, p.op).some((r) => !!r.loraEndpoint));
  const times = step.perJobOf ? (jobsOf[step.perJobOf] ?? 1) : 1;
  return { cost: cost === null ? null : cost * times, jobs: jobs * times, outputs: jobs * times * p.perJobOutputs };
}

function finish(model: ModelDef, steps: CinemaStep[], notes: string[], blocker?: string, outputsOf = "main"): CinemaPlan {
  let total = 0;
  let known = true;
  let outputs = 0;
  let first: string | undefined = blocker;
  const jobsOf: Record<string, number> = {};
  if (!blocker) {
    for (const s of steps) {
      try {
        if (model.routes[0]?.provider === "imagineart") s.request.prefer = "imagineart";
        const c = stepCost(s.request, jobsOf, s);
        jobsOf[s.key] = c.jobs;
        if (c.cost === null) known = false;
        else total += c.cost;
        if (s.key === outputsOf) outputs = c.outputs;
      } catch (e) {
        first ??= (e as Error).message;
      }
    }
  }
  return { model, steps, notes, blocker: first, costUsd: known ? Math.round(total * 1000) / 1000 : null, outputs };
}

const FEATURES: Partial<Record<CinemaAction, string>> = {
  grid: "cinema-grid",
  cast: "cinema-cast",
  location: "cinema-location",
  "location-view": "cinema-location",
  scene: "cinema-scene",
  recompose: "cinema-recompose",
  path: "cinema-path",
  turnaround: "cinema-turnaround",
  blockout: "cinema-blockout",
  world: "cinema-world",
};
const feature = (action: CinemaAction, mode: CinemaMode) => FEATURES[action] ?? (mode === "image" ? "cinema-image" : "cinema");

/** Prefix the project brief (cast and location prompts are built without the Director). */
function withBrief(brief: string | undefined, prompt: string): string {
  const b = briefWords(brief);
  return b ? `${tidy(b)}. ${prompt}` : prompt;
}

const loraNames = (loras: LoraRef[]) => [...new Set(loras.map((l) => l.file.replace(/\.safetensors$/, "")))].join(" + ");

/** Number the steps of a chained run ("Take", "Extended to 30s", "Palette · …") when there are several. */
function label(steps: CinemaStep[], labels: Record<string, string>): CinemaStep[] {
  if (steps.length < 2) return steps;
  return steps.map((s, i) => ({ ...s, request: { ...s.request, step: { label: labels[s.key] ?? s.key, index: i, of: steps.length } } }));
}

/**
 * Reference clips on the cloud default: Fuobe Cinema takes none yet (research studios[cinema-studio].original
 * .referenceClips), so a take that carries some runs on the first partner model in the menu that takes them all, as
 * many as were added (MiniMax H3 takes 3 of each kind, Seedance 2.5 more), else the first that takes their kinds. A
 * model picked from the menu stays, and clipInputs says what it leaves out.
 */
function clipModel(model: ModelDef, input: CinemaGenerateInput, notes: string[]): ModelDef {
  const kinds = (["videos", "audios"] as const).filter((k) => !!input[k]?.length);
  if (input.engine !== "cloud" || input.modelId || model.id !== CINEMA_MODEL || !kinds.length || kinds.every((k) => takesClips(model, "ref2v", k))) return model;
  const partners = CINEMA_MODELS.video.cloud.flatMap((id) => (id === CINEMA_MODEL ? [] : (modelOn(id, "cloud") ?? []))).filter((m) => kinds.every((k) => takesClips(m, "ref2v", k)));
  const instead = partners.find((m) => kinds.every((k) => (input[k]?.length ?? 0) <= clipMax(m, k))) ?? partners[0];
  if (!instead) return model;
  notes.push(`${model.name} doesn't take reference clips yet, so this take runs on ${instead.name} (a partner model) with them — pick ${model.name} in the menu to leave them out`);
  return instead;
}

/**
 * An exact orbit: the first move, an orbit with the Exact switch on, filmed from the start frame along
 * the orbit's numbers as Fly around plans it (src/lib/catalog/fly-around.ts): H3 Max camera-controls on the cloud; on your
 * GPU, MoGe 2's depth, the server's render of the path and Uni3C. The other moves and the Director's words stay words.
 */
function planExactVideo(input: CinemaGenerateInput, ctx: CinemaContext = {}): CinemaPlan | null {
  const moves = (input.moves ?? []).filter((m) => moveBySlug(m));
  if (!input.exact || !takesExact(moves[0])) return null;
  const orbit = normalizeExact(input.exact, exactDefaults(moves[0]));
  const image = input.images?.[0];
  const compiled = compileDirector({ prompt: input.prompt, settings: input.settings, moves: moves.slice(1), brief: input.brief, mode: "video", target: "prompt" });
  const plan = planFlyAround(
    { engine: input.engine, image, orbit, prompt: compiled.prompt, duration: input.duration, resolution: input.resolution, feature: "cinema" },
    { worldcast: ctx.worldcast },
  );
  const notes = [`${moveBySlug(moves[0])!.name} follows your numbers exactly: ${exactSummary(orbit)}`, ...plan.notes];
  if ((input.images?.length ?? 0) > 1) notes.push("An exact orbit films from the first image alone");
  const blocker = !image ? "Add a start frame to film an exact orbit" : plan.blocker;
  return finish(plan.model, plan.steps, notes, blocker);
}

function planVideo(input: CinemaGenerateInput, ctx: CinemaContext): CinemaPlan {
  const exact = planExactVideo(input, ctx);
  if (exact) return exact;
  const notes: string[] = [];
  const engine = input.engine;
  const open = engine === "open";
  let model = clipModel(pickModel("video", input), input, notes);
  const moves = (input.moves ?? []).filter((m) => moveBySlug(m));
  let images = [...(input.images ?? [])];
  let trigger: string | undefined;
  let loras: LoraRef[] | undefined;
  const extra: Record<string, unknown> = {};
  // Fuobe Cinema drives the first move with a camera LoRA, a pose or a hosted move (Wan 2.2 on the GPU takes the same
  // LoRAs and poses); a partner model gets it in words.
  if (moves.length && (model.id === CINEMA_MODEL || (open && model.family === "wan"))) {
    const name = moveBySlug(moves[0])!.name;
    const r = cinemaMoveRoute(moves[0], engine, images.length > 0, { civitai: ctx.civitai });
    if (r.via === "camera-lora") {
      extra.camera_lora = r.cameraLora;
      notes.push(`${name} drives LTX-2.3's ${r.cameraLora.replace(/_/g, " ")} camera LoRA`);
    } else if (r.via === "lora") {
      loras = r.loras;
      trigger = r.trigger;
      if (!open && r.modelId !== model.id) {
        model = modelOn(r.modelId, engine) ?? model;
        notes.push(`${name}'s camera LoRA is made for Wan 2.2, so this take runs on ${model.name} (Wan 2.2 A14B on fal: 16 fps, no sound)`);
      } else notes.push(`${name} adds the ${loraNames(r.loras)} camera LoRA`);
    } else if (r.via === "fun-camera") {
      extra.cameraMotion = r.pose;
      notes.push(`${name} runs on Wan 2.2 Fun Camera (the “${r.pose}” pose)`);
    } else if (r.via === "hosted-move") {
      model = modelOn(r.modelId, engine) ?? model;
      extra.camera_motion = r.cameraMotion;
      notes.push(`${name} runs on ${model.name}'s own ${r.cameraMotion.replace(/_/g, " ")} move (open weights, hosted)`);
    } else if (r.key) notes.push(`${name} is written into the prompt — its camera LoRA downloads from civitai, which needs your free API key (Settings → LoRAs)`);
    else notes.push(`${name} is written into the prompt${r.frame ? ` — add a start frame to drive it with its camera LoRA${open ? " or Fun Camera" : ""}` : ""}`);
  }
  const compiled = compileDirector({ prompt: input.prompt, settings: input.settings, moves, brief: input.brief, mode: "video", target: "prompt" });
  let prompt = trigger ? `${trigger}. ${compiled.prompt}` : compiled.prompt;
  const params = fitParams(model, input, notes, "video");
  if (Object.keys(extra).length) params.extra = extra;
  let seconds = askedSeconds(input);

  const ms = input.multiShot;
  const shots = (ms?.shots ?? []).filter((s) => s.prompt.trim());
  if (ms?.mode === "auto") {
    if (model.options.multiShot?.mode === "prompt") params.multiShot = "auto";
    else notes.push(`${model.name} can't plan its own cuts — switch Multi-shot to Manual and write the shots`);
  } else if (ms?.mode === "manual" && shots.length) {
    const concat = model.options.multiShot?.mode === "concat";
    const fitted = concat && model.options.durations?.length ? shots.map((s) => ({ ...s, duration: nearest(model.options.durations!, s.duration) })) : shots;
    if (model.options.multiShot) params.shots = fitted;
    else {
      // Fuobe Cinema in the cloud, Veo: no shot list, so the shots go into one prompt.
      seconds = Math.min(DURATION.max, fitted.reduce((n, s) => n + s.duration, 0));
      prompt = composeShots(prompt, fitted);
      if (anyLength(model)) params.duration = Math.min(seconds, CINEMA_MAX_SECONDS);
      else if (model.options.durations?.length) params.duration = nearest(model.options.durations, seconds);
      notes.push(`The ${fitted.length} shots are written into one ${anyLength(model) ? seconds : params.duration}s prompt`);
    }
  }

  // On your GPU a still is the start frame, unless the model has a references mode of its own (MiniMax H3: Pika H3 Flex
  // Ref2VA), where @Elements and several images go in as references.
  const openRefs = open && routesFor(model, "ref2v").length > 0 && (model.options.maxImages ?? 1) > 1;
  const max = open && !openRefs ? 1 : (model.options.maxImages ?? 1);
  if (images.length > max) {
    notes.push(max === 1 ? `${model.name} uses the first image as the start frame` : `${model.name} takes up to ${max} reference images`);
    images = images.slice(0, max);
  }
  // Reference clips go to reference-to-video when the model's routes take them; otherwise a note says they're left out.
  const others = CINEMA_MODELS.video[engine].flatMap((id) => modelOn(id, engine) ?? []);
  const clips = clipInputs(model, "ref2v", input, notes, others);
  const withClips = !!(clips.videos?.length || clips.audios?.length) || (openRefs && images.length > 1);
  // Pika H3 Flex takes 12 references in all: images give way to the clips.
  const room = openRefs ? H3_REFERENCE_LIMITS.total - (clips.videos?.length ?? 0) - (clips.audios?.length ?? 0) : Infinity;
  if (images.length > room) {
    notes.push(`${model.name} takes ${H3_REFERENCE_LIMITS.total} references in all, so the first ${room} images go with the clips`);
    images = images.slice(0, room);
  }
  if (withClips && images.length === 1) notes.push("With reference clips, the image is a reference rather than the start frame");

  const blocker = !input.prompt.trim() && !images.length ? "Describe your scene first" : undefined;
  const inputs = images.length || withClips ? { ...(images.length ? { images } : {}), ...clips } : undefined;
  const steps: CinemaStep[] = [
    { key: "main", request: { feature: "cinema", modelId: model.id, engine, ...(withClips ? { op: "ref2v" as const } : {}), prompt, inputs, params, loras } },
  ];
  const labels: Record<string, string> = { main: "Take" };
  let last = "main";
  // Longer than one LTX-2.3 call (20 s): one extend adds the rest to each take, with the same move.
  const rest = anyLength(model) && !withClips ? seconds - CINEMA_MAX_SECONDS : 0;
  if (rest > 0) {
    steps.push({
      key: "more",
      after: ["main"],
      perJobOf: "main",
      request: {
        feature: "cinema",
        modelId: model.id,
        engine,
        op: "extend",
        prompt,
        chain: [{ slot: "video" }],
        // The extension keeps the take's size; its resolution and shape price it.
        params: {
          duration: rest,
          numOutputs: 1,
          ...(params.resolution && { resolution: params.resolution }),
          ...(params.aspectRatio && { aspectRatio: params.aspectRatio }),
          ...(params.generateAudio !== undefined && { generateAudio: params.generateAudio }),
          ...(extra.camera_lora ? { extra: { camera_lora: extra.camera_lora } } : {}),
        },
      },
    });
    labels.more = `Extended to ${seconds}s`;
    notes.push(`${model.name} makes up to ${CINEMA_MAX_SECONDS}s in one take, so an extend adds the last ${rest}s`);
    last = "more";
  }
  const hex = paletteHex(input.settings.palette);
  if (open && hex && input.settings.paletteLock !== false) {
    steps.push({
      key: "palette",
      after: [last],
      perJobOf: last,
      swatch: hex,
      request: {
        feature: "cinema",
        modelId: "oss-palette-video",
        op: "color-match",
        prompt: `Palette lock · ${paletteLabel(input.settings.palette)}`,
        inputs: { images: [SWATCH_PLACEHOLDER] },
        chain: [{ slot: "video" }],
      },
    });
    labels.palette = `Palette · ${paletteLabel(input.settings.palette)}`;
    notes.push(`The grade is locked to ${paletteLabel(input.settings.palette)} with a palette transfer`);
  }
  return finish(model, label(steps, labels), notes, blocker);
}

const STILL_CLIPS_NOTE = "Stills use image references — reference videos and audio are left out";

/**
 * What edits a frame on the user's GPU outside stills and grids (the moment before a take, a take's first frame), and a
 * location's other view (with the Multiple-Angles LoRA trained on it): Qwen-Image-Edit 2511. Nano Banana Pro in the cloud.
 */
function editModel(engine: Engine): ModelDef {
  return getModel(engine === "open" ? "oss-qwen-edit" : "nano-banana-pro")!;
}

/** What makes a still or a grid with references: Qwen-Image 2.1 on the user's GPU (up to 4), Nano Banana Pro in the cloud. */
export const STILL_EDIT_MODELS: Record<Engine, string> = { cloud: "nano-banana-pro", open: "oss-qwen-image-21" };
/** How many references a still or a grid sends, per engine. */
export const STILL_REFERENCES: Record<Engine, number> = { cloud: 10, open: 4 };

function stillEditModel(engine: Engine): ModelDef {
  return getModel(STILL_EDIT_MODELS[engine]) ?? editModel(engine);
}

function planStill(input: CinemaGenerateInput): CinemaPlan {
  const notes: string[] = [];
  let model = pickModel("image", input);
  const images = (input.images ?? []).slice(0, STILL_REFERENCES[input.engine]);
  if (images.length && !model.routes.some((r) => r.op === "edit")) {
    const instead = stillEditModel(input.engine);
    notes.push(`Stills with references run on ${instead.name}`);
    model = instead;
  }
  if (input.videos?.length || input.audios?.length) notes.push(STILL_CLIPS_NOTE);
  const compiled = compileDirector({ prompt: input.prompt, settings: input.settings, brief: input.brief, mode: "image", target: "prompt" });
  const params = fitParams(model, { ...input, resolution: input.resolution ?? "1K" }, notes, "image");
  const blocker = stillCameraMissing(input.settings) ?? (!input.prompt.trim() ? "Describe your scene first" : undefined);
  const steps: CinemaStep[] = [
    { key: "main", request: { feature: "cinema-image", modelId: model.id, engine: input.engine, prompt: compiled.prompt, inputs: images.length ? { images } : undefined, params } },
  ];
  const hex = paletteHex(input.settings.palette);
  if (input.engine === "open" && hex && input.settings.paletteLock !== false) {
    steps.push({
      key: "palette",
      after: ["main"],
      perJobOf: "main",
      swatch: hex,
      request: {
        feature: "cinema-image",
        modelId: "oss-palette-image",
        op: "color-match",
        prompt: `Palette lock · ${paletteLabel(input.settings.palette)}`,
        inputs: { images: [SWATCH_PLACEHOLDER] },
        chain: [{ slot: "images", position: "first" }],
      },
    });
  }
  return finish(model, label(steps, { main: "Still", palette: `Palette · ${paletteLabel(input.settings.palette)}` }), notes, blocker);
}

function planGrid(input: CinemaGenerateInput, ctx: CinemaContext): CinemaPlan {
  const notes: string[] = [];
  const has = ctx.has ?? ((id: string) => !!getModel(id));
  const size = input.grid?.size ?? "2x2";
  const type = input.grid?.type ?? "freeform";
  const images = (input.images ?? []).slice(0, STILL_REFERENCES[input.engine]);
  let model: ModelDef;
  const extra: Record<string, unknown> = {};
  if (images.length) model = stillEditModel(input.engine);
  else if (input.engine === "open" && has("oss-zimage-grid")) {
    model = getModel("oss-zimage-grid")!;
    const { rows, cols } = gridDims(size);
    Object.assign(extra, { rows, columns: cols });
  } else model = input.engine === "cloud" ? getModel("nano-banana-pro")! : pickModel("image", input);
  if (input.imagineart) model = imagineArtView(model, true);
  if (input.videos?.length || input.audios?.length) notes.push(STILL_CLIPS_NOTE);
  const compiled = compileDirector({ prompt: input.prompt, settings: input.settings, brief: input.brief, mode: "image", target: "prompt" });
  const params = fitParams(model, { ...input, batch: 1, resolution: input.resolution ?? "2K" }, notes, "image");
  if (Object.keys(extra).length) params.extra = extra;
  const blocker = !input.prompt.trim() ? "Describe your scene first" : undefined;
  return finish(
    model,
    [{ key: "main", request: { feature: "cinema-grid", modelId: model.id, engine: input.engine, prompt: gridPrompt(compiled.prompt, size, type), inputs: images.length ? { images } : undefined, params } }],
    notes,
    blocker,
  );
}

/**
 * Soul Cast's makers, the first the default. In the cloud: Fuobe Soul (the Realistic look), else Nano Banana Pro. On the
 * user's GPU: the Soul Cast sheet graph with Fuobe Soul's Realistic look (the same Z-Image Turbo with the look's LoRAs and
 * words), which also cuts the sheet's four views, else Fuobe Soul alone.
 */
export const CAST_MODELS: Record<Engine, string[]> = { cloud: [SOUL_BUILDER_MODEL, "nano-banana-pro"], open: [CAST_SHEET_MODEL, SOUL_BUILDER_MODEL] };
/**
 * Soul Location's makers: Fuobe Soul (the Movie look) on both engines, partner and open alternatives after it. Not Ideogram 4:
 * its safety filter answers most pictures of a place with no one in it with a grey card.
 */
export const LOCATION_MODELS: Record<Engine, string[]> = {
  cloud: [SOUL_BUILDER_MODEL, "nano-banana-pro", "seedream-5-pro"],
  open: [SOUL_BUILDER_MODEL, "oss-qwen-image-21", "oss-krea2-realism", "oss-moss-image", "oss-z-image-turbo"],
};

/** A builder's maker: the one asked for when this engine offers it (and this install has it), else the first. */
function builderModel(list: string[], input: CinemaGenerateInput, ctx: CinemaContext): ModelDef {
  const has = ctx.has ?? ((id: string) => !!getModel(id));
  const ok = list.filter(has);
  const id = input.modelId && ok.includes(input.modelId) ? input.modelId : (ok[0] ?? list[0]);
  return modelOn(id, input.engine)!;
}

function planCast(input: CinemaGenerateInput, ctx: CinemaContext): CinemaPlan {
  const notes: string[] = [];
  const model = builderModel(CAST_MODELS[input.engine], input, ctx);
  const soul = model.id === SOUL_BUILDER_MODEL;
  const params = fitParams(model, { ...input, aspectRatio: "16:9", resolution: "2K" }, notes, "image");
  let prompt = withBrief(input.brief, castPrompt(input.cast ?? {}, input.prompt));
  let loras: LoraRef[] | undefined;
  if (model.id === CAST_SHEET_MODEL) {
    // The sheet graph is Fuobe Soul's own base: the Realistic look's LoRAs and words go on it, as a Fuobe Soul run would.
    const recipe = soulRecipe("soul", prompt, { look: CAST_LOOK });
    prompt = recipe.prompt;
    loras = recipe.loras.length ? recipe.loras : undefined;
    notes.push(`OpenHiggsfield Portraits’ ${recipe.look?.name ?? "Realistic"} look on the Cast sheet graph: the sheet, then its four views`);
  }
  return finish(
    model,
    [{ key: "main", request: { feature: "cinema-cast", modelId: model.id, engine: input.engine, ...(soul && { presetId: CAST_LOOK }), prompt, params, ...(loras && { loras }) } }],
    notes,
  );
}

/**
 * Another view of a location: the Multiple-Angles LoRA moves the camera to the view's pose, on Qwen-Image-Edit 2511 on the
 * user's GPU (the LoRA's own words) and on fal's hosted Multiple Angles model (the angles as fields) in the cloud.
 */
function planLocationView(input: CinemaGenerateInput): CinemaPlan {
  const notes: string[] = [];
  const view = LOCATION_VIEWS.find((x) => x.id === input.view) ?? LOCATION_VIEWS[0];
  const src = input.source?.kind === "image" ? input.source.url : undefined;
  const inputs = src ? { images: [src] } : undefined;
  let model: ModelDef;
  let request: GenerationRequest;
  if (input.engine === "cloud") {
    model = getModel("qwen-multiple-angles")!;
    const words = withBrief(input.brief, `${LOCATION_KEEP}${tidy(input.prompt) ? `. ${tidy(input.prompt)}` : ""}.`);
    request = {
      feature: "cinema-location",
      modelId: model.id,
      op: "edit",
      prompt: words,
      inputs,
      params: { numOutputs: 1, extra: { horizontal_angle: view.pose.horizontal, vertical_angle: view.pose.vertical, zoom: view.pose.zoom } },
    };
  } else if (input.modelId === QMA_MODEL && getModel(QMA_MODEL)) {
    // QMA · 96 views: Qwen-Image 2.1 with the QMA LoRA moves the camera to the view's pose (its nearest of 96).
    model = getModel(QMA_MODEL)!;
    request = {
      feature: "cinema-location",
      modelId: model.id,
      op: "edit",
      prompt: withBrief(input.brief, `${LOCATION_KEEP}${tidy(input.prompt) ? `. ${tidy(input.prompt)}` : ""}.`),
      inputs,
      params: { numOutputs: 1, extra: { horizontal_angle: view.pose.horizontal, vertical_angle: view.pose.vertical, zoom: view.pose.zoom } },
    };
    notes.push(`${model.name} moves the camera for the ${view.name.toLowerCase()} view (${qmaLabel(qmaView(view.pose)).toLowerCase()}), on your GPU`);
    return finish(model, [{ key: "main", request }], notes, src ? undefined : "Pick the location image to re-angle");
  } else {
    model = editModel("open");
    const loras = [ANGLES_2511_LORA];
    request = {
      feature: "cinema-location",
      modelId: model.id,
      op: "edit",
      // The LoRA's own words lead; the brief keeps the project's look.
      prompt: `<sks> ${poseWords(view.pose)}. ${withBrief(input.brief, locationViewPrompt(view.id, input.prompt))}`,
      inputs,
      params: { numOutputs: 1 },
      ...(loras?.length ? { loras } : {}),
    };
  }
  notes.push(`${model.name} with the Multiple-Angles LoRA moves the camera for the ${view.name.toLowerCase()} view`);
  return finish(model, [{ key: "main", request }], notes, src ? undefined : "Pick the location image to re-angle");
}

function planLocation(input: CinemaGenerateInput, ctx: CinemaContext): CinemaPlan {
  if (input.action === "location-view") return planLocationView(input);
  const notes: string[] = [];
  const model = builderModel(LOCATION_MODELS[input.engine], input, ctx);
  const soul = model.id === SOUL_BUILDER_MODEL;
  const params = fitParams(model, { ...input, aspectRatio: "16:9", resolution: "2K" }, notes, "image");
  const prompt = withBrief(input.brief, locationPrompt(input.prompt, input.settings));
  return finish(
    model,
    [{ key: "main", request: { feature: "cinema-location", modelId: model.id, engine: input.engine, ...(soul && { presetId: LOCATION_LOOK }), prompt, params } }],
    notes,
    input.prompt.trim() ? undefined : "Where is the scene set? first",
  );
}

/**
 * The video model an extend or a prequel runs on. On the user's GPU: Wan 2.2 Fun VACE (extend) or Fuobe Cinema's start and
 * end frame. In the cloud: the picked model when it does that on fal or Replicate, else Fuobe Cinema (LTX-2.3).
 */
function videoModelFor(op: Operation, input: CinemaGenerateInput, notes: string[]): ModelDef {
  if (input.engine === "open") return op === "extend" ? getModel("oss-wan22-vace-extend")! : modelOn(CINEMA_MODEL, "open")!;
  const picked = pickModel("video", input);
  if (picked.routes.some((r) => r.op === op)) return picked;
  const cinema = modelOn(CINEMA_MODEL, "cloud")!;
  notes.push(`${picked.name} ${op === "extend" ? "extends" : "makes prequels"} through ${cinema.name}`);
  return cinema;
}

/** LTX-2.3's camera LoRA for the first move, when Fuobe Cinema runs in the cloud and one fits. */
function cameraExtra(model: ModelDef, moves: string[] | undefined): Record<string, unknown> | undefined {
  const fit = anyLength(model) && moves?.length ? CINEMA_CAMERA_LORA[moves[0]] : undefined;
  return fit ? { camera_lora: fit } : undefined;
}

/** The seconds asked for on the duration chip (within Cinema's 4–30 s). */
const askedSeconds = (input: CinemaGenerateInput) => Math.max(DURATION.min, Math.min(DURATION.max, Math.round(input.duration ?? DURATION.default)));

function planExtend(input: CinemaGenerateInput, ctx: CinemaContext): CinemaPlan {
  const notes: string[] = [];
  const src = input.source?.kind === "video" ? input.source : undefined;
  const settings = input.settings;
  const moves = input.moves ?? [];
  // Fuobe Cinema in the cloud adds at most one LTX-2.3 call (20 s) per extend: say so rather than cut the length quietly.
  const capped = (m: ModelDef, what: string) => {
    if (anyLength(m) && askedSeconds(input) > CINEMA_MAX_SECONDS) notes.push(`${m.name} ${what} up to ${CINEMA_MAX_SECONDS}s at a time, so this one is ${CINEMA_MAX_SECONDS}s — run it again for more`);
  };
  if (input.action === "extend-forward") {
    const model = videoModelFor("extend", input, notes);
    const scene = input.prompt.trim() || "Continue the shot naturally: the same characters, location and camera language, picking up exactly where it ends";
    const compiled = compileDirector({ prompt: scene, settings, moves, brief: input.brief, mode: "video", target: "prompt" });
    const params = fitParams(model, input, notes, "video");
    params.numOutputs = 1;
    capped(model, "extends by");
    const camera = cameraExtra(model, moves);
    if (camera) params.extra = camera;
    const clips = clipInputs(model, "extend", input, notes);
    return finish(
      model,
      [{ key: "main", request: { feature: "cinema", modelId: model.id, engine: input.engine, op: "extend", prompt: compiled.prompt, inputs: src ? { video: src.url, ...clips } : undefined, params, step: { label: "Extended · sequel", index: 0, of: 1 } } }],
      notes,
      src ? undefined : "Select a video take to extend",
    );
  }
  if (input.videos?.length || input.audios?.length) notes.push("A prequel is made from the take's first frame — reference videos and audio aren't used");
  const scene = tidy(input.prompt) || "the moments right before this shot";
  const video = videoModelFor("flf2v", input, notes);
  // Fuobe Cinema in the cloud: LTX-2.3 extends the take backward from its first frame in one call.
  if (anyLength(video)) {
    const compiled = compileDirector({ prompt: `Prequel: ${scene}. The clip leads straight into the opening of the next shot`, settings, moves, brief: input.brief, mode: "video", target: "prompt" });
    const params = fitParams(video, input, notes, "video");
    params.numOutputs = 1;
    params.extra = { ...cameraExtra(video, moves), extend_direction: "backward" };
    capped(video, "makes a prequel of");
    return finish(
      video,
      [{ key: "main", request: { feature: "cinema", modelId: video.id, engine: input.engine, op: "extend", prompt: compiled.prompt, inputs: src ? { video: src.url } : undefined, params, step: { label: "Extended · prequel", index: 0, of: 1 } } }],
      notes,
      src ? undefined : "Select a video take to extend",
    );
  }
  // Elsewhere: a still of the moment before, then a clip from it that ends on the take's first frame.
  const edit = editModel(input.engine);
  const frame = src?.firstFrame;
  const steps: CinemaStep[] = [];
  let blocker = src ? undefined : "Select a video take to extend";
  if (src && !frame) {
    if (ctx.cloudAllowed === false) blocker = "Couldn't read this take's first frame — open it in a browser that can play it, then try again";
    else
      steps.push({
        key: "frame",
        request: { feature: "cinema", modelId: "extract-frame", op: "frame", inputs: { video: src.url }, params: { extra: { frame_type: "first" } }, step: { label: "First frame", index: 0, of: 3 } },
      });
  }
  const n = frame ? 2 : 3;
  steps.push({
    key: "before",
    after: frame ? undefined : ["frame"],
    request: {
      feature: "cinema",
      modelId: edit.id,
      engine: input.engine,
      op: "edit",
      prompt: `The same shot a few seconds earlier: ${scene}. Same characters, wardrobe, location, lighting, lens and colour grade; only time has moved back.`,
      inputs: frame ? { images: [frame] } : undefined,
      chain: frame ? undefined : [{ slot: "images", position: "first" }],
      params: { numOutputs: 1 },
      step: { label: "The moment before", index: n - 2, of: n },
    },
  });
  const compiled = compileDirector({ prompt: `Prequel: ${scene}. The clip ends exactly on the opening frame of the next shot`, settings, moves, brief: input.brief, mode: "video", target: "prompt" });
  const params = fitParams(video, input, notes, "video");
  params.numOutputs = 1;
  steps.push({
    key: "main",
    after: frame ? ["before"] : ["before", "frame"],
    request: {
      feature: "cinema",
      modelId: video.id,
      engine: input.engine,
      op: "flf2v",
      prompt: compiled.prompt,
      inputs: frame ? { endImage: frame } : undefined,
      chain: frame ? [{ slot: "images", position: "first" }] : [{ slot: "images", position: "first" }, { slot: "endImage" }],
      params,
      step: { label: "Extended · prequel", index: n - 1, of: n },
    },
  });
  return finish(video, steps, notes, blocker);
}

/**
 * How strongly LTX-2.3's video-to-video holds the take when Fuobe Cinema edits it (fal's `video_strength`: lower lets the
 * model change more; fal's default of 0.01 all but re-renders the clip). Fuobe's guess, between the Evolution recipe's
 * low and medium change (build plan O13: denoise 0.45 / 0.65), until the cinema-edit eval suite measures it.
 */
export const CINEMA_EDIT_STRENGTH = 0.5;

/**
 * The prompt of an edit on LTX-2.3's video-to-video, which renders a whole scene rather than following an instruction: the
 * take's own scene with the change written into it, and what has to stay.
 */
export function editPrompt(change: string, scene?: string): string {
  const keep = "Everything else stays as it is: the same people, place, framing, camera move, light and sound";
  const c = tidy(change);
  const sc = tidy(scene);
  return `${sc ? `${sc}. The same shot with one change` : "The same shot with one change"}: ${c}. ${keep}.`;
}

/** A take made on a partner model in the menu (MiniMax H3, Seedance 2.5, Kling 3.0, Veo 3.1…): a partner editor edits it. */
const partnerTake = (modelId: string) => modelId !== CINEMA_MODEL && CINEMA_MODELS.video.cloud.includes(modelId);

function planEdit(input: CinemaGenerateInput, ctx: CinemaContext): CinemaPlan {
  const notes: string[] = [];
  const has = ctx.has ?? ((id: string) => !!getModel(id));
  const src = input.source?.kind === "video" ? input.source : undefined;
  const change = tidy(applyEmotions(input.prompt, input.settings.emotions));
  const prompt = withBrief(input.brief, change);
  let blocker = !src ? "Select a video take to edit" : !input.prompt.trim() ? "Describe the change" : undefined;
  if (input.engine === "cloud") {
    // Which editor follows the take: one made on a partner model goes to Kling O3 (Seedance 2.5 has no edit on fal), any
    // other (Fuobe Cinema, Fuobe DoP, an open-engine take) to LTX-2.3's video-to-video. Without the take's model, the menu's.
    const origin = src?.modelId ?? pickModel("video", input).id;
    if (partnerTake(origin)) {
      const model = getModel("kling-o3")!;
      notes.push(`Takes made on ${getModel(origin)?.name ?? origin} are edited with ${model.name}`);
      const images = (input.images ?? []).slice(0, 4);
      // Extra reference clips ride along when the edit model's routes take them.
      const clips = clipInputs(model, "v2v", input, notes);
      const params: GenParams = { numOutputs: 1, ...(model.options.audio === true && { generateAudio: input.audio !== false }) };
      return finish(
        model,
        [{ key: "main", request: { feature: "cinema", modelId: model.id, engine: "cloud", op: "v2v", prompt, inputs: src ? { video: src.url, ...(images.length ? { images } : {}), ...clips } : undefined, params, step: { label: "Edited take", index: 0, of: 1 } } }],
        notes,
        blocker,
      );
    }
    const model = modelOn(CINEMA_MODEL, "cloud")!;
    const o = model.options;
    const seconds = src?.seconds && Number.isFinite(src.seconds) && src.seconds > 0 ? src.seconds : undefined;
    // LTX-2.3 renders up to 481 frames: a longer take (20 s + an extend) is edited for its first 20 s.
    const long = seconds !== undefined && seconds > CINEMA_MAX_SECONDS + 0.5;
    if (long) notes.push(`${model.name} edits up to ${CINEMA_MAX_SECONDS}s of a take (481 frames), so this edit is the take's first ${CINEMA_MAX_SECONDS}s`);
    const resolution = [src?.resolution, input.resolution].find((r) => r && o.resolutions?.includes(r));
    const aspectRatio = [src?.aspectRatio, input.aspectRatio].find((a) => a && o.aspectRatios?.includes(a));
    if (input.videos?.length || input.audios?.length) notes.push(`${model.name} edits from the take alone — reference videos and audio aren't used`);
    if (input.images?.length) notes.push(`${model.name} edits from the take alone — reference images aren't used`);
    // The take's length and size price it (the edit is as long as the take); the clip's own header sets the frames.
    const params: GenParams = {
      numOutputs: 1,
      duration: Math.min(seconds ?? DURATION.default, CINEMA_MAX_SECONDS),
      ...(resolution && { resolution }),
      ...(aspectRatio && { aspectRatio }),
      ...(o.audio === true && { generateAudio: input.audio !== false }),
      extra: { video_strength: CINEMA_EDIT_STRENGTH, audio_strength: 1, ...(long && { match_video_length: false }) },
    };
    return finish(
      model,
      [{ key: "main", request: { feature: "cinema", modelId: model.id, engine: "cloud", op: "v2v", prompt: withBrief(input.brief, editPrompt(change, src?.prompt)), inputs: src ? { video: src.url } : undefined, params, step: { label: "Edited take", index: 0, of: 1 } } }],
      notes,
      blocker,
    );
  }
  const restyle = has("oss-wan22-vace-restyle") ? getModel("oss-wan22-vace-restyle") : undefined;
  if (!restyle) return finish(editModel("open"), [], notes, blocker ?? "Open-source video edit needs the Wan 2.2 Fun VACE Restyle workflow — switch to Cloud for this one");
  if (src && !src.firstFrame) blocker ??= "Couldn't read this take's first frame — open it in a browser that can play it, then try again";
  const edit = editModel("open");
  const clips = clipInputs(restyle, "v2v", input, notes);
  return finish(
    restyle,
    [
      { key: "frame-edit", request: { feature: "cinema", modelId: edit.id, op: "edit", prompt, inputs: src?.firstFrame ? { images: [src.firstFrame] } : undefined, params: { numOutputs: 1 }, step: { label: "Edited first frame", index: 0, of: 2 } } },
      { key: "main", after: ["frame-edit"], request: { feature: "cinema", modelId: restyle.id, op: "v2v", prompt, inputs: src ? { video: src.url, ...clips } : undefined, chain: [{ slot: "images", position: "first" }], step: { label: "Edited take", index: 1, of: 2 } } },
    ],
    notes,
    blocker,
  );
}

// ---------------------------------------------------------------------------
// 3D scene and recomposition (parity-delta-4.md §4.4; paid-model-apis-4.md §8; comfyui-oss-4.md §i)

/** What builds a still's 3D scene: MoGe 2's textured mesh on the open engine, a Marigold depth map on the cloud. */
export const SCENE_MODELS: Record<Engine, string> = { cloud: "marigold-depth", open: "oss-scene-moge" };
/**
 * What re-renders a captured view. The first is the default. On your GPU that stays Qwen-Image-Edit 2511, which runs it
 * with the Multiple-Angles LoRA trained on it; Qwen-Image 2.1 is the choice after it, with plain words.
 */
export const RECOMPOSE_MODELS: Record<Engine, string[]> = { cloud: ["nano-banana-pro", "qwen-multiple-angles"], open: ["oss-qwen-edit", "oss-qwen-image-21", QMA_MODEL] };
/** The open scene mesh skips every other pixel: about a quarter of the triangles, light enough for a phone. */
export const SCENE_DECIMATION = 2;

function planScene(input: CinemaGenerateInput): CinemaPlan {
  const open = input.engine === "open";
  const model = getModel(SCENE_MODELS[input.engine])!;
  const src = input.source?.kind === "image" ? input.source.url : undefined;
  const notes = [
    open
      ? "MoGe 2 turns the whole frame into a textured 3D mesh on your ComfyUI (a minute or two on a CPU, faster on a GPU)"
      : "Marigold makes a depth map of the frame, and your browser turns it and the still into a 3D point cloud",
  ];
  const params: GenParams = { numOutputs: 1, ...(input.aspectRatio ? { aspectRatio: input.aspectRatio } : {}), ...(open ? { extra: { decimation: SCENE_DECIMATION } } : {}) };
  return finish(
    model,
    [{ key: "main", request: { feature: "cinema-scene", modelId: model.id, op: "scene-3d", prompt: "", inputs: src ? { images: [src] } : undefined, params } }],
    notes,
    src ? undefined : "Pick a still to build the scene from",
  );
}

/** The Multiple-Angles LoRA's reference pose: its input's own camera, so nothing turns. */
const REFERENCE_POSE: ScenePose = { horizontal: 0, vertical: 0, zoom: 5 };

/**
 * Re-render a captured view. Nano Banana Pro (cloud), Qwen-Image 2.1 and Qwen-Image-Edit 2511 with the Multiple-Angles
 * LoRA (open) get the capture as image 1 and the still as image 2. The LoRA turns its input by the angles it is told,
 * and the capture already shows the new view, so it is told the reference pose (front view, eye level, medium
 * shot: keep this camera); the flown angles stay on the take. Qwen Multiple Angles on the cloud re-shoots the
 * still itself from the flown camera's angles instead.
 */
function planRecompose(input: CinemaGenerateInput): CinemaPlan {
  const notes: string[] = [];
  const list = RECOMPOSE_MODELS[input.engine];
  const model = getModel(input.modelId && list.includes(input.modelId) ? input.modelId : list[0])!;
  const src = input.source?.kind === "image" ? input.source.url : undefined;
  const cap = input.capture;
  const lens = cap?.lens ?? LENS.default;
  const aperture = cap?.aperture ?? APERTURE.default;
  const pose = cap?.pose ?? REFERENCE_POSE;
  const params = fitParams(model, { ...input, batch: 1, resolution: input.resolution ?? "1K" }, notes, "image");
  let request: GenerationRequest;
  if (model.id === QMA_MODEL) {
    // QMA · 96 views re-shoots the still itself from the flown camera, snapped to the nearest of its 96 views (on your GPU).
    params.extra = { ...params.extra, horizontal_angle: pose.horizontal, vertical_angle: pose.vertical, zoom: pose.zoom };
    request = { feature: "cinema-recompose", modelId: model.id, op: "edit", prompt: tidy(input.prompt), inputs: src ? { images: [src] } : undefined, params };
    notes.push(`${model.name} re-shoots the still from the nearest of its 96 views to where you flew (${qmaLabel(qmaView(pose)).toLowerCase()}) — the capture itself isn't sent`);
  } else if (model.id === "qwen-multiple-angles") {
    params.extra = { horizontal_angle: pose.horizontal, vertical_angle: pose.vertical, zoom: pose.zoom };
    request = { feature: "cinema-recompose", modelId: model.id, op: "edit", prompt: anglesNote(lens, aperture, input.prompt), inputs: src ? { images: [src] } : undefined, params };
    notes.push(`${model.name} re-shoots the still from the angles you flew to (${Math.round(pose.horizontal)}° round, ${Math.round(pose.vertical)}° up, zoom ${pose.zoom}) — the capture itself isn't sent`);
  } else {
    const loras = model.id === "oss-qwen-edit" ? [ANGLES_2511_LORA] : undefined;
    const words = recomposePrompt(lens, aperture, input.prompt);
    request = {
      feature: "cinema-recompose",
      modelId: model.id,
      op: "edit",
      prompt: loras ? `<sks> ${poseWords(REFERENCE_POSE)}. ${words}` : words,
      inputs: src && cap ? { images: [cap.url, src] } : undefined,
      params,
      ...(loras?.length ? { loras } : {}),
    };
    notes.push(
      `${model.name}${loras?.length ? " with the Multiple-Angles LoRA" : ""} re-renders your capture from its own camera, with the still as the reference for every detail`,
    );
  }
  const blocker = !src ? "Pick the scene's still" : !cap ? "Capture a view first" : undefined;
  return finish(model, [{ key: "main", request }], notes, blocker);
}

// ---------------------------------------------------------------------------
// Fly path (build plan N7-5; new-models-7.md §3.3, §3.6, §3.7): film the still along a camera path keyframed in its 3D scene

/** What films a path: H3 Max camera-controls on fal; Wan 2.1 I2V guided by Uni3C on your GPU, from the browser's render. */
export const PATH_MODELS: Record<Engine, string> = { cloud: "minimax-h3-max-camera", open: "oss-uni3c-path" };
/** The cloud's lengths (H3 Max takes 0.92–15 s; the open engine is always about 5 s). */
export const PATH_DURATIONS = [3, 5, 8, 10, 15];
/** The open engine's blocker until the browser has recorded and uploaded the render (the viewer does that on Film). */
export const PATH_RENDER_FIRST = "Record the path first";

/**
 * The Fly path on WorldCast (N7-9): the server measures the still's depth, finds the person and renders the path itself, so
 * the browser records nothing; the subject's views come from the take's references when it has them (none here yet).
 */
function planPathWorldcast(input: CinemaGenerateInput): CinemaPlan {
  const src = input.source?.kind === "image" ? input.source.url : undefined;
  const keys = normalizeKeys(input.path?.keys ?? []);
  const steps = worldcastSteps({ feature: "cinema-path", still: src ? { url: src } : undefined, anchors: [], keys, prompt: input.prompt });
  const notes = [worldcastNote(0), WORLDCAST_AFTER];
  if (input.path?.duration && Math.abs(input.path.duration - WORLDCAST_SECONDS) > 0.5) notes.push(`WorldCast always films about ${WORLDCAST_SECONDS} s, so the path is spread over that`);
  const blocker = !src ? "Pick the scene's still" : keys.length < 2 ? "Add a keyframe or pick a move first" : undefined;
  return finish(getModel(WORLDCAST_MODELS.film)!, steps, notes, blocker);
}

/**
 * Film the still along a path. Cloud: H3 Max camera-controls gets the still as its first frame and the keyframes as its
 * camera_trajectory (a pure slide as its own truck move), prompt expansion off, and motion words that let the subject move
 * (its default prompt freezes the scene). Open: the still is Wan 2.1's start image and the browser's render of the 3D scene
 * along the path guides the camera through Uni3C; 81 frames at 16 fps.
 */
function planPath(input: CinemaGenerateInput, ctx: CinemaContext = {}): CinemaPlan {
  const open = input.engine === "open";
  if (open && ctx.worldcast) return planPathWorldcast(input);
  const model = getModel(PATH_MODELS[input.engine])!;
  const src = input.source?.kind === "image" ? input.source.url : undefined;
  const path = input.path;
  const keys = normalizeKeys(path?.keys ?? []);
  const moving = keys.length > 1;
  const prompt = tidy(input.prompt) || DEFAULT_MOTION;
  const notes: string[] = [];
  const offered = model.options.resolutions ?? [];
  const resolution = offered.find((r) => r.toLowerCase() === input.resolution?.toLowerCase()) ?? model.defaults?.resolution;
  let request: GenerationRequest;
  if (open) {
    const seconds = Math.round((PATH_FRAMES / PATH_FPS) * 10) / 10;
    notes.push(
      `Your browser renders the 3D scene along the path, then Wan 2.1 starts from the still and Uni3C keeps its camera on that render — ${PATH_FRAMES} frames at ${PATH_FPS} fps (${seconds} s) on your GPU, which needs about 48 GB`,
    );
    if (path?.duration && Math.abs(path.duration - seconds) > 0.5) notes.push(`The open engine always films about ${seconds} s, so the path is spread over that`);
    if (ctx.worldcast === false) notes.push(worldcastFallback("Uni3C"));
    const params: GenParams = { numOutputs: 1, aspectRatio: "auto", ...(resolution ? { resolution } : {}), cameraPath: keys };
    request = { feature: "cinema-path", modelId: model.id, op: "camera-path", prompt, inputs: src && path?.render ? { images: [src], video: path.render } : undefined, params };
  } else {
    const range = model.routes[0]?.map?.ranges?.duration;
    const duration = Math.min(range?.max ?? 15, Math.max(Math.max(1, range?.min ?? 1), Math.round((path?.duration ?? 5) * 10) / 10));
    if (moving) {
      const cam = toH3MaxTrajectory(keys);
      notes.push("trajectory" in cam ? `H3 Max follows your ${cam.trajectory.length} keyframes from the still, with prompt expansion off so your motion words reach it as written` : cam.notes[0]);
      if ("trajectory" in cam) notes.push(...cam.notes);
    }
    const params: GenParams = { numOutputs: 1, duration, ...(resolution ? { resolution } : {}), cameraPath: keys };
    request = { feature: "cinema-path", modelId: model.id, op: "camera-path", prompt, inputs: src ? { images: [src] } : undefined, params };
  }
  const blocker = !src ? "Pick the scene's still" : !moving ? "Add a keyframe or pick a move first" : open && !path?.render ? PATH_RENDER_FIRST : undefined;
  const step: CinemaStep = { key: "main", request };
  if (!blocker) return finish(model, [step], notes);
  // Priced before it can run (the price depends on the length and the quality only), so Film shows what it will cost
  // while the path is still being made: priced with stand-ins for the still and the render, then blocked.
  const stand: GenerationRequest = { ...request, inputs: { images: [PLACEHOLDER.image], ...(open ? { video: PLACEHOLDER.video } : {}) } };
  return { ...finish(model, [{ key: "main", request: stand }], notes), steps: [step], blocker };
}

/** What a filmed path's take remembers: the keys it was planned with (from the photo's pose) and the clip's real length. */
export function pathTake(input: Pick<CinemaGenerateInput, "engine" | "path">, plan: CinemaPlan): CinemaTakeInfo["path"] {
  // WorldCast's plan measures depth and masks first: the film is its last step, 81 frames at 15 fps.
  const worldcast = plan.model.id === WORLDCAST_MODELS.film;
  const params = (worldcast ? plan.steps.at(-1) : plan.steps[0])?.request.params;
  const duration = worldcast ? WORLDCAST_RUN.frames / WORLDCAST_RUN.fps : input.engine === "open" ? PATH_FRAMES / PATH_FPS : (params?.duration ?? 5);
  return { keys: params?.cameraPath ?? normalizeKeys(input.path?.keys ?? []), duration, ...(input.path?.preset ? { preset: input.path.preset } : {}) };
}

// ---------------------------------------------------------------------------
// Turnaround (build plan N7-6): a Soul Cast result filmed all the way round, as a new take in the project

/** The turnaround's own steps (src/lib/catalog/turnaround.ts), filed as Cinema takes and priced as Cinema prices them. */
function planTurnaroundTake(input: CinemaGenerateInput, ctx: CinemaContext): CinemaPlan {
  const plan = planTurnaround({ ...input.turnaround, engine: input.engine, feature: "cinema-turnaround", stepFeature: "cinema-turnaround" }, { has: ctx.has, worldcast: ctx.worldcast });
  return finish(plan.model, plan.steps, plan.notes, plan.blocker);
}

// ---------------------------------------------------------------------------
// Blockout to film (package blockout-film; new-models-10.md §5): a grey-box blockout sets the camera, blocking and timing,
// references and a timecoded beat prompt say what it becomes

/**
 * What films a blockout. Cloud: Seedance 2.5 reference mode (the blockout as @Video1, the stills as @Image1…, sound on)
 * or MiniMax H3 Max 3D to video (fal's own blockout model, under its name: up to 8 stills, no sound). Open: Wan 2.2 Fun
 * VACE driven by the blockout's depth from a first frame drawn from the references; an upload with no depth pass runs the
 * restyle graph, which reads the depth from the grey box with Depth Anything 3.
 */
export const BLOCKOUT_MODELS = {
  cloud: ["seedance-2-5", "minimax-h3-max-3d"],
  open: "oss-wan22-vace-blockout",
  openNoDepth: "oss-wan22-vace-restyle",
  /** The open engine's first frame: Qwen-Image-Edit 2511 (the grey box's first frame + up to 2 references). */
  firstFrame: "oss-qwen-edit",
} as const;

/**
 * Each cloud model's shot: the longest and shortest (seconds) and the stills it takes. Seedance 2.5 reads reference
 * clips of 1.8–30.2 s and makes 4–30 s (fal, read 2026-11-01; Cinema sends it 4 stills with clips); H3 Max 3D to video
 * reads up to 15 s and 8 stills and bills at least 5 s a shot.
 */
export const BLOCKOUT_SHOTS: Record<string, { max: number; min: number; refs: number; tag: "seedance" | "h3"; prompt?: number }> = {
  "seedance-2-5": { max: 30, min: 4, refs: 4, tag: "seedance" },
  // H3 bills at least 5 s a shot, so no shot is cut shorter; its prompt (Scene Intent) takes up to 2000 characters.
  "minimax-h3-max-3d": { max: 15, min: 5, refs: 8, tag: "h3", prompt: H3_INTENT_MAX },
};

/** The utilities a blockout's steps use, per engine. */
const BLOCKOUT_TOOLS = {
  cloud: { cut: "trim-video", frame: "extract-frame", join: "join-clips" },
  open: { cut: "oss-segment", frame: "oss-extract-frame", join: "oss-join-encoded" },
} as const;

export const BLOCKOUT_FIRST = "Add a blockout first: upload a grey-box render or build one";

const secs1 = (n: number) => `${Math.round(n * 10) / 10}`;

/**
 * Film a blockout. Cloud: one call when it fits the model (Seedance 2.5: 30 s, H3 Max 3D: 15 s), else shots cut at the
 * beat markers, each with its own stretch of the blockout (a trim), its beats timed from its start and the last frame of
 * the shot before as one more still (continuity), then joined. Open: the first frame drawn from the references, then
 * 81-frame windows of the depth at 16 fps, each starting from the last frame of the one before, then joined.
 */
function planBlockout(input: CinemaGenerateInput, ctx: CinemaContext): CinemaPlan {
  const b = input.blockout;
  const notes: string[] = [];
  const open = input.engine === "open";
  const seconds = Math.max(0, Math.min(BLOCKOUT.maxSeconds, b?.seconds ?? 0));
  const beats = normalizeBeats(b?.beats ?? [], seconds);
  const refs = (b?.refs ?? []).slice(0, BLOCKOUT.maxRefs);
  const words = { style: b?.style, constraints: b?.constraints, audio: b?.sounds, avoid: b?.avoid };
  let blocker = !b?.video ? BLOCKOUT_FIRST : seconds < BLOCKOUT.minSeconds ? `A blockout needs at least ${BLOCKOUT.minSeconds} s` : undefined;
  const feature = "cinema-blockout";
  const video = b?.video ?? PLACEHOLDER.video;
  const steps: CinemaStep[] = [];
  const labels: Record<string, string> = {};

  if (open) {
    const has = ctx.has ?? ((id: string) => !!getModel(id));
    const depth = !!b?.depth;
    const modelId = depth ? BLOCKOUT_MODELS.open : BLOCKOUT_MODELS.openNoDepth;
    const model = getModel(modelId);
    if (!model || !has(modelId)) return finish(getModel(BLOCKOUT_MODELS.open) ?? getModel(BLOCKOUT_MODELS.openNoDepth)!, [], notes, blocker ?? "Blockout on your GPU needs the Wan 2.2 Fun VACE workflows — switch to Cloud for this one");
    const t = BLOCKOUT_TOOLS.open;
    const windows = depthWindows(seconds);
    const made = windowsSeconds(windows);
    const aspectRatio = input.aspectRatio && model.options.aspectRatios?.includes(input.aspectRatio) ? input.aspectRatio : "16:9";
    const resolution = input.resolution === "720p" ? "720p" : "480p";
    notes.push(
      `On your GPU: the blockout's ${depth ? "depth" : "grey box (Depth Anything 3 reads its depth)"} drives Wan 2.2 Fun VACE from a first frame drawn from your references, in ${windows.length} window${windows.length === 1 ? "" : "s"} of up to ${OPEN_FPS * 5 + 1} frames at ${OPEN_FPS} fps${windows.length > 1 ? ", each starting from the last frame of the one before, then joined" : ""} — about 24 GB of VRAM`,
      "It follows the blockout's depth and timing, not the dialogue or sound: add sound afterwards with Sound for video",
    );
    if (seconds - made > 0.6) notes.push(`The open engine renders up to ${Math.round(made)} s of this blockout (${Math.round(seconds)} s)`);
    if (input.prompt.trim()) notes.push("Your edited prompt is for the cloud models: on your GPU each window gets its own beats as words");
    // The first frame: the builder's still of the grey box, or the upload's first frame cut out.
    const frameRefs = refs.slice(0, 2);
    if (refs.length > frameRefs.length) notes.push(`Qwen-Image-Edit draws the first frame from the grey box and your first ${frameRefs.length} references`);
    if (!b?.firstFrame) {
      steps.push({ key: "grab", request: { feature, modelId: t.frame, op: "frame", inputs: { video }, params: { startTime: 0, endTime: 0.5, extra: { frameIndex: 0 } } } });
      labels.grab = "Blockout's first frame";
    }
    steps.push({
      key: "look",
      ...(b?.firstFrame ? {} : { after: ["grab"] }),
      request: {
        feature,
        modelId: BLOCKOUT_MODELS.firstFrame,
        op: "edit",
        prompt: blockoutFramePrompt(frameRefs, b?.style),
        inputs: { images: [...(b?.firstFrame ? [b.firstFrame] : []), ...frameRefs.map((r) => r.url)] },
        params: { numOutputs: 1 },
        ...(b?.firstFrame ? {} : { chain: [{ slot: "images" as const, position: "first" as const }] }),
      },
    });
    labels.look = "First frame from your references";
    windows.forEach((w, k) => {
      const part = windows.length > 1 ? ` ${k + 1}/${windows.length}` : "";
      steps.push({
        key: `seg${k}`,
        request: { feature, modelId: t.cut, op: "trim", inputs: { video: b?.depth ?? video }, params: { startTime: w.start, endTime: w.end, fps: OPEN_FPS, aspectRatio, resolution } },
      });
      labels[`seg${k}`] = `Blockout${part}`;
      steps.push({
        key: `win${k}`,
        after: [`seg${k}`, k === 0 ? "look" : `last${k - 1}`],
        request: {
          feature,
          modelId,
          op: "v2v",
          prompt: compileBlockoutPrompt({ beats: beatsIn(beats, w.start, w.end), refs, target: "open", ...words }),
          // A near = dark depth pass (Blender's mist) is inverted in the graph before VACE reads it.
          params: { aspectRatio, resolution, duration: w.frames / OPEN_FPS, numOutputs: 1, ...(depth && b?.depthInvert ? { extra: { invertDepth: true } } : {}) },
          chain: [{ slot: "video" }, { slot: "images", position: "first" }],
        },
      });
      labels[`win${k}`] = windows.length > 1 ? `Film${part}` : "Film";
      if (k < windows.length - 1) {
        steps.push({ key: `last${k}`, after: [`win${k}`], request: { feature, modelId: t.frame, op: "frame", chain: [{ slot: "video" }] } });
        labels[`last${k}`] = `Hand-over frame${part}`;
      }
    });
    if (windows.length > 1) {
      steps.push({ key: "join", after: windows.map((_, k) => `win${k}`), request: { feature, modelId: t.join, op: "concat", prompt: "Blockout film", chain: windows.map(() => ({ slot: "videos" as const })) } });
      labels.join = "Blockout film";
    }
    if (!windows.length) blocker ??= `A blockout needs at least ${BLOCKOUT.minSeconds} s`;
    return { ...finish(model, label(steps, labels), notes, undefined, windows.length > 1 ? "join" : "win0"), ...(blocker ? { blocker } : {}) };
  }

  const modelId = input.modelId && BLOCKOUT_MODELS.cloud.includes(input.modelId as (typeof BLOCKOUT_MODELS.cloud)[number]) ? input.modelId : BLOCKOUT_MODELS.cloud[0];
  const model = modelOn(modelId, "cloud") ?? getModel(modelId)!;
  const lim = BLOCKOUT_SHOTS[model.id];
  const t = BLOCKOUT_TOOLS.cloud;
  const shots = splitShots(seconds, beats.map((x) => x.start), lim.max, lim.min);
  const many = shots.length > 1;
  const seedance = lim.tag === "seedance";
  const offered = model.options.resolutions ?? [];
  const resolution = offered.find((r) => r.toLowerCase() === input.resolution?.toLowerCase()) ?? model.defaults?.resolution;
  const aspectRatio = seedance ? (input.aspectRatio && model.options.aspectRatios?.includes(input.aspectRatio) ? input.aspectRatio : "auto") : undefined;
  const sound = seedance && input.audio !== false;
  const edited = input.prompt.trim();
  if (!many && lim.prompt && edited.length > lim.prompt) blocker ??= `${model.name} takes a prompt of up to ${lim.prompt} characters, and yours has ${edited.length}: shorten it, or go back to the compiled one`;
  if (seedance && b?.webm) blocker ??= `${model.name} takes MP4 or MOV blockouts, and this one is WebM: render it in Chrome or Edge, export an MP4 from your 3D app, or film it on your GPU`;
  // A later shot carries the last frame of the one before as one more still.
  const keep = many ? lim.refs - 1 : lim.refs;
  const used = refs.slice(0, keep);
  if (refs.length > used.length) notes.push(`${model.name} takes ${keep} reference still${keep === 1 ? "" : "s"}${many ? " beside the hand-over frame" : ""}: the first ${keep} go`);
  notes.push(
    seedance
      ? `${model.name} follows the blockout as its reference video (@Video1)${used.length ? ` with your still${used.length > 1 ? `s as @Image1–@Image${used.length}` : " as @Image1"}` : ""}${sound ? ", sound on" : ""}`
      : `${model.name} renders the blockout from your stills; camera, blocking and timing come from the video. It makes no sound: add it afterwards with Sound for video`,
  );
  if (seedance) notes.push(`${model.name} bills the blockout's seconds with the film's, at 0.6 times its rate: the price counts both`);
  else {
    const gen = model.pricing?.generatedRefs;
    if (gen && !used.length) notes.push(`With no stills, ${model.name} draws up to ${gen.count} references of its own ($${gen.usd.toFixed(2)} each, in the price)${many ? " for the first shot" : ""}`);
    notes.push(`${model.name} bills each shot at least ${model.pricing?.minSeconds ?? lim.min} s, and counts every camera cut inside an uploaded render as a shot: a render with cuts costs more than shown`);
  }
  if (many) {
    notes.push(
      `The blockout is ${secs1(seconds)} s, longer than ${model.name}'s ${lim.max} s, so it is filmed as ${shots.length} shots cut at your markers (${shots.map((s) => `${secs1(s.start)}–${secs1(s.end)} s`).join(", ")}); each starts from the last frame of the one before, then they're joined`,
    );
    if (input.prompt.trim()) notes.push("Your edited prompt is for a one-shot film: each shot gets its own beats, timed from its start");
  }
  shots.forEach((shot, k) => {
    const part = many ? ` ${k + 1}/${shots.length}` : "";
    const len = shot.end - shot.start;
    const duration = seedance ? Math.max(lim.min, Math.min(lim.max, Math.ceil(len - 1e-6))) : Math.round(len * 100) / 100;
    if (seedance && duration - len > 0.6) notes.push(`${model.name} makes at least ${lim.min} s, so shot${part || " 1"} runs ${secs1(duration - len)} s past the blockout`);
    const prev = k > 0 ? used.length + 1 : undefined;
    const compiled = compileBlockoutPrompt({ beats: beatsIn(beats, shot.start, shot.end), refs: used, target: lim.tag, previousFrame: prev, sound, ...words });
    const prompt = !many && edited ? edited : compiled;
    const after: string[] = [];
    const chain: GenerationRequest["chain"] = [];
    let inputs: GenerationRequest["inputs"] = used.length ? { images: used.map((r) => r.url) } : undefined;
    if (many) {
      steps.push({ key: `cut${k}`, request: { feature, modelId: t.cut, engine: "cloud", op: "trim", inputs: { video }, params: { startTime: shot.start, endTime: shot.end } } });
      labels[`cut${k}`] = `Blockout${part}`;
      after.push(`cut${k}`);
      chain.push({ slot: seedance ? "videos" : "video", position: "first" });
      if (k > 0) {
        after.push(`last${k - 1}`);
        chain.push({ slot: "images", position: "last" });
      }
    } else inputs = { ...inputs, ...(seedance ? { videos: [video] } : { video }) };
    const params: GenParams = {
      numOutputs: 1,
      duration,
      ...(resolution ? { resolution } : {}),
      ...(aspectRatio ? { aspectRatio } : {}),
      // Seedance bills the reference clip's seconds with the film's (Pricing.clipInput): the blockout, or this shot's cut.
      ...(seedance ? { generateAudio: sound, clipSeconds: Math.round(len * 100) / 100 } : {}),
    };
    steps.push({
      key: `shot${k}`,
      ...(after.length ? { after } : {}),
      request: { feature, modelId: model.id, engine: "cloud", op: seedance ? "ref2v" : "v2v", prompt, inputs, params, ...(chain.length ? { chain } : {}) },
    });
    labels[`shot${k}`] = many ? `Shot${part}` : "Film";
    if (many && k < shots.length - 1) {
      steps.push({ key: `last${k}`, after: [`shot${k}`], request: { feature, modelId: t.frame, engine: "cloud", op: "frame", chain: [{ slot: "video" }] } });
      labels[`last${k}`] = `Hand-over frame${part}`;
    }
  });
  if (many) {
    steps.push({ key: "join", after: shots.map((_, k) => `shot${k}`), request: { feature, modelId: t.join, engine: "cloud", op: "concat", prompt: "Blockout film", chain: shots.map(() => ({ slot: "videos" as const })) } });
    labels.join = "Blockout film";
  }
  if (!shots.length) blocker ??= `A blockout needs at least ${BLOCKOUT.minSeconds} s`;
  // Priced before it can run (with a stand-in for the blockout while there is none), so the button shows the cost early.
  return { ...finish(model, label(steps, labels), notes, undefined, many ? "join" : "shot0"), ...(blocker ? { blocker } : {}) };
}

/** The prompt a blockout's one-shot cloud film starts from (the composer shows it, editable), or the open engine's first window's. */
export function blockoutPrompt(input: Pick<CinemaGenerateInput, "engine" | "modelId" | "audio" | "blockout">): string {
  const b = input.blockout;
  if (!b) return "";
  const seconds = Math.max(0, Math.min(BLOCKOUT.maxSeconds, b.seconds));
  const beats = normalizeBeats(b.beats, seconds);
  const words = { style: b.style, constraints: b.constraints, audio: b.sounds, avoid: b.avoid };
  if (input.engine === "open") return compileBlockoutPrompt({ beats: beatsIn(beats, 0, depthWindows(seconds)[0]?.end ?? seconds), refs: b.refs, target: "open", ...words });
  const lim = BLOCKOUT_SHOTS[input.modelId ?? ""] ?? BLOCKOUT_SHOTS[BLOCKOUT_MODELS.cloud[0]];
  const refs = b.refs.slice(0, lim.refs);
  return compileBlockoutPrompt({ beats, refs, target: lim.tag, sound: lim.tag === "seedance" && input.audio !== false, ...words });
}

/** What a filmed blockout's take remembers. */
export function blockoutTake(input: Pick<CinemaGenerateInput, "blockout">, plan: CinemaPlan): CinemaTakeInfo["blockout"] {
  const b = input.blockout;
  if (!b) return undefined;
  const parts = plan.steps.filter((s) => /^(shot|win)\d+$/.test(s.key)).length;
  return { seconds: Math.round(b.seconds * 100) / 100, parts, beats: normalizeBeats(b.beats, b.seconds).map((x) => x.label).slice(0, BLOCKOUT.maxMarkers) };
}


// ---------------------------------------------------------------------------
// World mode (nm10-hy-nomas-world; research #10 §6.14): a world described once, then steered turn by turn

/** Said where World mode is offered on the cloud engine: Hy-Nomas is hosted on neither fal nor Replicate. */
export const WORLD_OPEN_ONLY = "World mode runs on your GPU (open source): switch to Open source to use it";
/** Said after a turn: Hy-Nomas makes no sound. */
export const WORLD_SOUND = "Hy-Nomas makes no sound: add it afterwards with Sound for video or Music";

/**
 * A World take. One turn: Hy-Nomas continues the world from the turns before it and films this turn (1280 × 704 at
 * 24 fps). Export: the turns' clips joined into one film, packet by packet (they share one size, rate and codec). Open
 * engine only: no stand-in model on the cloud.
 */
function planWorld(input: CinemaGenerateInput, ctx: CinemaContext): CinemaPlan {
  const has = ctx.has ?? ((id: string) => !!getModel(id));
  const model = getModel(WORLD_MODEL)!;
  const run = input.world;
  const script = normalizeWorld(run?.script);
  const notes: string[] = [];
  if (input.engine !== "open") return finish(model, [], notes, WORLD_OPEN_ONLY);
  if (!has(WORLD_MODEL)) return finish(model, [], notes, "World mode needs the Hy-Nomas workflow on your GPU");
  if (run?.join) {
    const join = getModel(WORLD_JOIN);
    const clips = run.join.filter(Boolean);
    if (!join || !has(WORLD_JOIN)) return finish(model, [], notes, "Joining the turns needs the join workflow on your GPU");
    notes.push(`Joins the ${clips.length} turns into one ${Math.round(worldSeconds(script))} s film on your GPU, without re-encoding them`, WORLD_SOUND);
    const step: CinemaStep = { key: "main", request: { feature: "cinema-world", modelId: join.id, op: "concat", prompt: "World film", inputs: { videos: clips }, params: { numOutputs: 1 } } };
    return finish(join, [step], notes, clips.length < 2 ? "Run at least two turns to export a film" : undefined);
  }
  const k = Math.max(0, Math.min(script.turns.length, Math.round(run?.turn ?? 0)));
  const t = turnAt(script, k)!;
  const total = script.turns.length + 1;
  notes.push(
    k === 0
      ? `The opening on your GPU: Hy-Nomas starts the world from your words, ${clipSeconds(t)} s at 1280 × 704, 24 fps`
      : `Turn ${k} of ${total - 1} on your GPU: Hy-Nomas continues the world from the turns before it, then films this one (${clipSeconds(t)} s at 1280 × 704, 24 fps)`,
  );
  if (k > 0) notes.push("While your GPU still holds the earlier turns, only this one is made; after another job it makes them again first (the same world), which takes longer");
  notes.push(WORLD_SOUND);
  const prompt = (k === 0 ? script.opening.words : [t.words, t.action].filter(Boolean).join(" · ")) || "Camera move";
  const request: GenerationRequest = {
    feature: "cinema-world",
    modelId: model.id,
    op: "world-turn",
    prompt: prompt.slice(0, WORLD_LIMITS.maxScene),
    params: { numOutputs: 1, seed: script.seed, duration: clipSeconds(t), extra: { world: script, turn: k } },
  };
  return finish(model, [{ key: "main", request }], notes);
}

/**
 * A whole World film in one go (Assist's world_film): every turn in order, each after the one before (so ComfyUI still
 * holds the turns it continues from), then the turns joined into one film. Throws what stops it.
 */
export function worldFilmSteps(script: WorldScript, engine: Engine): CinemaStep[] {
  if (engine !== "open") throw new Error(WORLD_OPEN_ONLY);
  const s = normalizeWorld(script);
  const steps: CinemaStep[] = [];
  for (let k = 0; k <= s.turns.length; k++) {
    const plan = planWorld({ engine, mode: "video", action: "world", prompt: "", settings: {}, world: { script: s, turn: k } }, {});
    if (plan.blocker) throw new Error(plan.blocker);
    steps.push({ key: `turn${k}`, ...(k ? { after: [`turn${k - 1}`] } : {}), request: plan.steps[0].request });
  }
  if (steps.length > 1) {
    const keys = steps.map((x) => x.key);
    steps.push({ key: "join", after: keys, request: { feature: "cinema-world", modelId: WORLD_JOIN, op: "concat", prompt: "World film", params: { numOutputs: 1 }, chain: keys.map(() => ({ slot: "videos" as const })) } });
  }
  return steps;
}

/** What a World take remembers: its turn, the script up to it and that part's key; or that it is the joined film. */
export function worldTake(input: Pick<CinemaGenerateInput, "world">): CinemaTakeInfo["world"] {
  const run = input.world;
  if (!run) return undefined;
  const script = normalizeWorld(run.script);
  if (run.join) return { turn: script.turns.length, script, made: scriptKey(script, script.turns.length), joined: true };
  const k = Math.max(0, Math.min(script.turns.length, Math.round(run.turn)));
  const upTo = { ...script, turns: script.turns.slice(0, k) };
  return { turn: k, script: upTo, made: scriptKey(script, k) };
}

/** Everything a Generate press would run, priced, without running it (the browser shows it live). */
export function planCinema(input: CinemaGenerateInput, ctx: CinemaContext): CinemaPlan {
  if (input.engine === "cloud" && ctx.imagineart) {
    const list = CINEMA_MODELS[input.mode].cloud.filter((id) => getModel(id)?.imagineart && (!ctx.has || ctx.has(id)));
    const refs = input.videos?.length || input.audios?.length || (input.images?.length ?? 0) > 1;
    const first = refs ? list.find((id) => getModel(id)?.routes.some((r) => r.provider === "imagineart" && r.op === "ref2v")) : undefined;
    input = { ...input, imagineart: true, modelId: input.modelId ?? first ?? list[0] };
  }
  return withRouteNotes(planCinemaSteps(input, ctx));
}

/**
 * A plan with what its steps' routes make differently from what they ask (fitted.ts: a model whose hosted route makes up to
 * 1080p, a length its route rounds), said under the prompt bar before Generate.
 */
function withRouteNotes(plan: CinemaPlan): CinemaPlan {
  const notes = [...plan.notes];
  for (const s of plan.steps) {
    const found = getModel(s.request.modelId);
    if (!found || found.engine === "open") continue;
    const m = imagineArtView(found, s.request.prefer === "imagineart");
    const op = s.request.op ?? inferOperation(m, s.request);
    for (const c of fittedSettings(m, op, { ...m.defaults, ...s.request.params }, { negativePrompt: s.request.negativePrompt }).changes) if (!notes.includes(c.note)) notes.push(c.note);
  }
  return notes.length === plan.notes.length ? plan : { ...plan, notes };
}

function planCinemaSteps(input: CinemaGenerateInput, ctx: CinemaContext): CinemaPlan {
  const i = { ...input, settings: input.settings ?? {}, prompt: input.prompt ?? "" };
  switch (i.action) {
    case "grid":
      return planGrid(i, ctx);
    case "cast":
      return planCast(i, ctx);
    case "location":
    case "location-view":
      return planLocation(i, ctx);
    case "extend-forward":
    case "extend-backward":
      return planExtend(i, ctx);
    case "edit":
      return planEdit(i, ctx);
    case "scene":
      return planScene(i);
    case "recompose":
      return planRecompose(i);
    case "path":
      return planPath(i, ctx);
    case "turnaround":
      return planTurnaroundTake(i, ctx);
    case "blockout":
      return planBlockout(i, ctx);
    case "world":
      return planWorld(i, ctx);
    default:
      return i.mode === "image" ? planStill(i) : planVideo(i, ctx);
  }
}

export { feature as cinemaFeature };
