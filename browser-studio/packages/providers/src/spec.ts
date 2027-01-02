/** Turns a service's own list of input fields into the controls this app can draw. */
import type { Choice, GenerateRequest, MediaInput, MediaKind, ModelSpec, Slot } from '@openhiggsfield/contracts';

/** One input field as a service describes it, before anyone decided what it is for. */
export interface Field {
  name: string;
  kind: 'text' | 'enum' | 'int' | 'bool' | 'url' | 'urls';
  required?: boolean;
  values?: (string | number)[];
  min?: number; max?: number; maxItems?: number; maxLength?: number;
  initial?: string;
}

const NAMES: Record<string, RegExp> = {
  prompt: /^(prompt|text|input_text)$/,
  aspect: /^(aspect_ratio|image_size|ratio)$/,
  resolution: /^(resolution|video_quality|quality)$/,
  duration: /^(duration|duration_seconds|video_length)$/,
  sound: /^(generate_audio|with_audio|enable_audio|sound)$/,
  seed: /^seed$/,
  voice: /^(voice|voice_id)$/,
  start: /^(image_url|start_image_url|first_frame_url|first_frame_image|start_image|input_image|image)$/,
  end: /^(end_image_url|tail_image_url|last_frame_url|last_frame_image|last_frame|end_image)$/,
  references: /^(image_urls|reference_image_urls|reference_image_url|reference_images|input_image_urls|input_images|image_input|images|character_image)$/,
  video: /^(video_url|input_video_url|source_video_url|reference_video_urls|video_urls|video|reference_videos)$/,
  audio: /^(audio_url|driving_audio_url|reference_audio_urls|audio_urls|audio|reference_audios)$/,
};
const role = (name: string) => Object.keys(NAMES).find((key) => NAMES[key]!.test(name));
/** Some services use the same names for switches, such as `audio` for a soundtrack on or off. */
const holdsFiles = (field: Field) => field.kind === 'url' || field.kind === 'urls' || field.kind === 'text';
const label = (name: string) => { const words = name.replace(/_/g, ' '); return words[0]!.toUpperCase() + words.slice(1); };

function choice(field: Field): Choice | undefined {
  const values = field.values?.map(String) ?? (field.kind === 'int' && field.min != null && field.max != null && field.max - field.min <= 120
    ? Array.from({ length: field.max - field.min + 1 }, (_, i) => String(field.min! + i)) : undefined);
  if (!values?.length) return undefined;
  const numeric = field.kind === 'int' || typeof field.values?.[0] === 'number';
  const initial = field.initial != null && values.includes(field.initial) ? field.initial : undefined;
  return { key: field.name, values, ...(initial ? { initial } : {}), ...(numeric ? { numeric } : {}) };
}
const slot = (field: Field, accept: MediaKind): Slot => ({ key: field.name, accept, max: field.kind === 'urls' ? field.maxItems ?? 8 : 1, required: Boolean(field.required), list: field.kind === 'urls' });

export function specFrom(base: Pick<ModelSpec, 'id' | 'provider' | 'name' | 'maker' | 'output' | 'about'>, fields: Field[]): ModelSpec {
  const spec: ModelSpec = { ...base, promptRequired: false, extras: [], slots: {} };
  /** The first field gets the slot, unless a later one is what the model cannot run without. */
  const take = (key: keyof ModelSpec['slots'], field: Field, accept: MediaKind) => { if (!spec.slots[key] || (field.required && !spec.slots[key].required)) spec.slots[key] = slot(field, accept); };
  for (const field of fields) {
    const found = role(field.name);
    if (found === 'prompt') {
      // Speech models can take the words in `text` and an optional style in `prompt`. What the user writes goes to the required one.
      if (spec.promptKey && (spec.promptRequired || !field.required)) continue;
      spec.promptKey = field.name;
      spec.promptRequired = Boolean(field.required);
      if (field.maxLength) spec.promptMax = field.maxLength; else delete spec.promptMax;
    }
    else if (found === 'sound') spec.sound = field.name;
    else if (found === 'seed') spec.seed = field.name;
    else if (found === 'aspect' || found === 'resolution' || found === 'duration' || found === 'voice') {
      const c = choice(field);
      if (c && !spec[found]) spec[found] = c;
      else if (c) spec.extras.push({ ...c, label: label(field.name) });
    } else if (found && holdsFiles(field)) {
      // For pictures the single image is what gets edited, so it belongs with the references. A list of images never is one start frame.
      if (found === 'start') take(base.output === 'image' || field.kind === 'urls' ? 'references' : 'start', field, 'image');
      else if (found === 'end' || found === 'references') take(found, field, 'image');
      else if (found === 'video' || found === 'audio') take(found, field, found);
    }
    else if (field.kind === 'enum') { const c = choice(field); if (c && c.values.length > 1) spec.extras.push({ ...c, label: label(field.name) }); }
  }
  return spec;
}

/** Builds the service's own request body. `send` turns a file into whatever that service takes: a link or inline data. */
export async function inputFor(request: GenerateRequest, send: (media: MediaInput) => Promise<string>): Promise<Record<string, unknown>> {
  const { model } = request;
  const input: Record<string, unknown> = {};
  if (model.promptKey && request.prompt.trim()) input[model.promptKey] = request.prompt.trim();
  const put = (c: Choice | undefined, value: string | undefined) => { if (c && value && c.values.includes(value)) input[c.key] = c.numeric ? Number(value) : value; };
  put(model.aspect, request.aspect); put(model.resolution, request.resolution); put(model.duration, request.duration); put(model.voice, request.voice);
  for (const extra of model.extras) put(extra, request.extras?.[extra.key]);
  if (model.sound && request.sound !== undefined) input[model.sound] = request.sound;
  if (model.seed && request.seed !== undefined) input[model.seed] = request.seed;
  const { start, end, references, video, audio } = model.slots;
  const one = async (s: Slot | undefined, media: MediaInput | undefined) => { if (s && media) { const url = await send(media); input[s.key] = s.list ? [url] : url; } };
  await one(start, request.start); await one(end, request.end); await one(video, request.video); await one(audio, request.audio);
  if (references && request.references?.length) {
    const urls = await Promise.all(request.references.slice(0, references.max).map(send));
    input[references.key] = references.list ? urls : urls[0];
  }
  return input;
}

/** What still has to be filled in before this can be sent, in plain words. Empty when it is ready. */
export function missing(request: GenerateRequest): string {
  const { model } = request;
  if (model.draftKey && !request.extras?.[model.draftKey]?.trim()) return 'Choose a completed draft to render.';
  if (model.promptRequired && !request.prompt.trim()) return 'Write a prompt first.';
  if (model.promptMax && request.prompt.length > model.promptMax) return `${model.name} takes up to ${model.promptMax} characters. This prompt has ${request.prompt.length}.`;
  const s = model.slots;
  if (s.start?.required && !request.start) return `${model.name} needs a start image.`;
  if (s.end?.required && !request.end) return `${model.name} needs an end image.`;
  if (s.references?.required && !request.references?.length) return `${model.name} needs an image to work from.`;
  if (s.video?.required && !request.video) return `${model.name} needs a video to work from.`;
  if (s.audio?.required && !request.audio) return `${model.name} needs a sound file.`;
  return mediaConflict(model, request);
}

/** Preflight the user's attachments before adapting them to model-specific slots. */
export function mediaConflict(model: ModelSpec, request: Pick<GenerateRequest, 'start' | 'end' | 'audio' | 'video' | 'references'>): string {
  const s = model.slots;
  if (request.end && !request.start && model.provider === 'comfyui') return 'Add a start frame to use the end frame with ComfyUI.';
  if (request.end && !s.end) return `${model.name} does not take an end frame. Choose another model or remove the frame.`;
  if (request.start && !s.start && !s.references) return `${model.name} does not take a start image. Pick a model that does, or remove the image.`;
  if (request.references?.length && !s.references && !s.start) return `${model.name} does not take reference images. Pick a model that does, or remove them.`;
  if (request.video && !s.video) return `${model.name} does not take a video. Pick a model that does, or remove it.`;
  if (request.audio && !s.audio) return `${model.name} does not take a sound file. Pick a model that does, or remove it.`;
  const count = request.references?.length ?? 0;
  const room = s.references ? s.references.max - (request.start && !s.start ? 1 : 0) : s.start && !request.start ? 1 : 0;
  if (count > room) return `${model.name} has room for ${room} reference${room === 1 ? '' : 's'}. Remove ${count - room} or change models.`;
  return '';
}
