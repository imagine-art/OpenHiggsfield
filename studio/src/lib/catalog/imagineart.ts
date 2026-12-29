import { IMAGINEART_DATE, IMAGINEART_SPECS } from "./imagineart.generated";
import type { FieldMap, ModelDef, ModelOptions, ModelRoute, Operation, Pricing } from "./types";

interface Field {
  kind: "string" | "url" | "url_list" | "enum" | "int" | "bool" | "draft";
  required: boolean;
  values?: string[];
  min?: number;
  max?: number;
  min_length?: number;
  max_length?: number;
  min_items?: number;
  max_items?: number;
  measure?: { kind: string; min: number; max: number };
  from?: { models: string[]; input: { resolution: string } };
}

export interface ImagineArtSpec {
  id: string;
  name: string;
  maker: string;
  type: "image" | "video";
  fields: Partial<Record<"prompt" | "aspect_ratio" | "resolution" | "duration" | "generate_audio" | "scale" | "style" | "draft_id" |
    "image_url" | "image_urls" | "end_image_url" | "video_url" | "audio_url" | "reference_image_urls" | "reference_video_urls" | "reference_audio_urls", Field>>;
  cost: { base: number; formula?: string; factors?: Record<string, { default?: number | string; values?: Record<string, number> }> } | null;
  updated_at: string;
  deprecated_at?: string;
}

// Same weights, different wire names. Never merge adjacent versions or tiers by name similarity.
const shared: Record<string, string> = {
  "gpt-image-2.0": "gpt-image-2",
  "gpt-image-2.5-flare": "gpt-image-2-5",
  "gpt-image-2.5-sunburst": "gpt-image-2-5-sunburst",
  "grok-imagine-2.0": "grok-imagine-image-2",
  "kling-2.6-pro": "kling-2-6-pro",
  "kling-3.0-pro": "kling-3",
  "kling-4.0": "kling-4",
  "minimax-h3": "minimax-h3",
  "nano-banana-2.0": "nano-banana-2",
  "nano-banana-2.1": "nano-banana-2-1",
  "nano-banana-pro": "nano-banana-pro",
  "seedance-2.0": "seedance-2-0",
  "seedance-2.0-fast": "seedance-2-0-fast",
  "seedance-2.5": "seedance-2-5",
  "seedream-5.0-flash": "seedream-5-flash",
  "wan-3.0": "wan-3",
  "z-image-turbo": "z-image-turbo-cloud",
};

// https://docs.imagine.art/api/models. GET /cost is in credits. Never execute a remote formula.
function price({ cost, type }: ImagineArtSpec): Pricing | undefined {
  if (!cost) return;
  const { base, formula = "base", factors } = cost;
  const usd = (factor: number) => Math.round(base * factor * 3) / 1000;
  if (type === "image" && formula === "base") return { unit: "image", usd: usd(1) };
  if (formula === "base * scale" && factors?.scale.values) return { unit: "image", usd: usd(1), factors: [{ param: "scale", values: factors.scale.values }] };
  if (!/^base( \* resolution)?( \* (duration|audio_url|video_url|draft_length|\(duration \+ reference_video_urls\)))?$/.test(formula)) return;
  if (type === "video" && !/duration|_url|draft_length/.test(formula)) return;
  if (Object.entries(factors?.duration?.values ?? {}).some(([k, v]) => Number(k) !== v)) return;
  const res = factors?.resolution;
  if (formula.includes("resolution") && (!res?.values || !res.values[String(res.default)])) return;
  const rate = {
    usd: usd(res?.values?.[String(res.default)] ?? 1),
    ...(res?.values && { byResolution: Object.fromEntries(Object.entries(res.values).map(([k, v]) => [k.toLowerCase(), usd(v)])) }),
  };
  return {
    unit: type === "image" ? "image" : "second", ...rate,
    ...(formula.includes("reference_video_urls") && { clipInput: { ...rate, plain: true } }),
    ...(/ (audio|video)_url$/.test(formula) && { minSeconds: 1 }),
  };
}

function routes(spec: ImagineArtSpec): ModelRoute[] {
  const { fields: f, id: endpoint } = spec;
  const map: FieldMap = { closedFields: [] };
  if (!f.prompt) map.prompt = false;
  else {
    map.promptMax = f.prompt.max_length;
    if (!f.prompt.required) map.omitEmptyPrompt = true;
  }
  if (f.image_url) map.image = "image_url";
  if (f.end_image_url) map.endImage = "end_image_url";
  if (f.image_urls) map.images = "image_urls";
  if (f.video_url) map.video = "video_url";
  if (f.audio_url) map.audio = "audio_url";
  if (f.reference_image_urls) map.images = "reference_image_urls";
  if (f.reference_video_urls) map.videos = "reference_video_urls";
  if (f.reference_audio_urls) map.audios = "reference_audio_urls";
  if (map.image || map.images) map.maxImages = f.image_urls?.max_items ?? f.reference_image_urls?.max_items ?? 1;
  if (f.generate_audio) map.generateAudio = "generate_audio";
  if (f.draft_id) map.draftId = "draft_id";
  if (f.aspect_ratio) map.aspectRatio = { key: "aspect_ratio", accepts: f.aspect_ratio.values };
  if (f.resolution) map.resolution = { key: "resolution", accepts: f.resolution.values };
  if (f.resolution?.required) map.defaults = { resolution: spec.cost?.factors?.resolution?.default ?? f.resolution.values![0] };
  if (f.duration) {
    const d = f.duration;
    const accepts = d.values?.map(Number) ?? Array.from({ length: d.max! - d.min! + 1 }, (_, i) => d.min! + i);
    map.duration = { key: "duration", type: d.kind === "int" ? "number" : "string", accepts };
  }
  if (f.style || f.scale) map.enumControls = { style: f.style?.values, scale: f.scale?.values };
  const ops: Operation[] = f.draft_id ? ["finalize"] : f.audio_url ? ["avatar"] : f.video_url ? ["upscale-video"] :
    f.scale ? ["upscale-image"] : f.image_urls ? ["edit"] : f.reference_image_urls ? ["ref2v"] :
    f.image_url ? (f.end_image_url ? ["i2v", "flf2v"] : ["i2v"]) : [spec.type === "image" ? "t2i" : "t2v"];
  return ops.map((op) => ({
    op, provider: "imagineart", endpoint, map, maxImages: map.maxImages, pricing: price(spec) ?? null,
    promptOptional: !f.prompt?.required, requiresReferenceImage: f.reference_image_urls?.required,
    sourceSeconds: f.video_url?.measure ?? f.audio_url?.measure ?? f.draft_id?.measure,
    referenceVideoSeconds: f.reference_video_urls?.measure,
  }));
}

function model(base: ImagineArtSpec, variants: ImagineArtSpec[]): ModelDef {
  const all = variants.flatMap(routes);
  const f = base.fields;
  const refs = variants.find((v) => v.fields.reference_image_urls)?.fields;
  const ratios = [...new Set(variants.flatMap((s) => s.fields.aspect_ratio?.values ?? []))];
  const resolutions = f.resolution?.values;
  const factors = base.cost?.factors;
  const durations = all[0].map?.duration?.accepts;
  const options: ModelOptions = {
    ...(ratios.length && { aspectRatios: ratios }),
    resolutions, durations, maxImages: refs?.reference_image_urls?.max_items ?? all.find((r) => r.maxImages)?.maxImages,
    maxVideos: refs?.reference_video_urls?.max_items, maxAudios: refs?.reference_audio_urls?.max_items,
    endFrame: all.some((r) => r.op === "flf2v"), audio: all.some((r) => r.map?.generateAudio),
    promptless: !f.prompt, maxSourceSeconds: f.video_url?.measure?.max,
  };
  if (f.style) options.controls = [{ param: "style", label: "Style", values: f.style.values! }];
  if (f.scale) options.controls = [{ param: "scale", label: "Scale", values: f.scale.values!, default: String(factors?.scale?.default ?? f.scale.values![0]) }];
  const draft = variants.find((v) => v.fields.draft_id)?.fields.draft_id?.from;
  if (draft) options.resolutionLabels = { [draft.input.resolution]: "480p draft" };
  const pricing = price(base);
  const clipInput = all.find((r) => r.pricing?.clipInput)?.pricing?.clipInput;
  if (pricing && clipInput) pricing.clipInput = clipInput;
  return {
    id: shared[base.id] ?? base.id, name: base.name, vendor: base.maker, family: "imagineart",
    engine: "cloud", kind: base.type, added: IMAGINEART_DATE,
    tagline: draft ? "Make a 480p draft or a 1080p video" : "Runs on ImagineArt",
    routes: all, options, pricing,
    defaults: {
      ...(ratios.length && { aspectRatio: base.type === "image" ? "1:1" : "16:9" }),
      ...(resolutions && { resolution: String(factors?.resolution?.default ?? resolutions[0]) }),
      ...(durations && { duration: Number(factors?.duration?.default ?? durations[0]) }),
    },
  };
}

const groups = new Map<string, ImagineArtSpec[]>();
for (const spec of IMAGINEART_SPECS) {
  const id = spec.id.replace(/-(frames|references|edit|final)$/, "");
  if (!groups.has(id)) groups.set(id, []);
  groups.get(id)!.push(spec);
}
export const IMAGINEART_MODELS = Array.from(groups, ([id, specs]) => model(specs.find((s) => s.id === id) ?? specs[0], specs));

export function withImagineArt(cloud: ModelDef[]): ModelDef[] {
  const partners = new Map(IMAGINEART_MODELS.map((m) => [m.id, m]));
  const joined = cloud.map((m) => {
    const partner = partners.get(m.id);
    if (!partner) return m;
    partners.delete(m.id);
    const { options, defaults, pricing, routes } = partner;
    return { ...m, imagineart: { options, defaults, pricing }, routes: [...m.routes, ...routes] };
  });
  return [...joined, ...partners.values()];
}
