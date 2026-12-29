/**
 * The sampler, text encoders, VAE and output chain come from the existing
 * freefield/Cheapsfield effects workflow (see licenses/). Replace its I2V LoRA
 * branch with Wan 2.1 VACE conditioning. The remote ComfyUI server owns the
 * nodes and weights. See github.com/Wan-Video/Wan2.1 and the WanVaceToVideo
 * input/output schema in Comfy-Org/ComfyUI, comfy_extras/nodes_wan.py.
 */
import { PlainError, type GenerateRequest, type MediaInput, type ModelSpec, type Slot } from '@openhiggsfield/contracts';

type Graph = Record<string, { class_type: string; inputs: Record<string, unknown> }>;
type Send = (media?: MediaInput) => Promise<string>;
const shapes: Record<string, [number, number]> = {
  '16:9': [512, 288], '9:16': [288, 512], '1:1': [384, 384], '4:3': [448, 336], '3:4': [336, 448],
};
const image = (key: string): Slot => ({ key, accept: 'image', list: false, max: 1, required: false });
const base = {
  provider: 'comfyui', maker: 'Wan', output: 'video', promptKey: 'text', promptRequired: true,
  seed: 'seed', aspect: { key: 'aspect', values: Object.keys(shapes), initial: '16:9' },
  duration: { key: 'seconds', values: ['3', '4', '5'], initial: '3' }, extras: []
} satisfies Partial<ModelSpec>;
export const wanVace: ModelSpec = {
  ...base, extras: [], id: 'wan-vace', name: 'Wan 2.1 VACE · Frame control',
  about: 'Make a short shot with optional first and last frames or one reference. Attach your own soundtrack to include sound. Needs Wan 2.1 VACE 1.3B on this computer.',
  slots: {
    start: image('start'), end: image('end'), references: image('reference_image'),
    audio: { key: 'audio', accept: 'audio', max: 1, required: false, list: false },
  },
};
export const wanEdit: ModelSpec = {
  ...base, id: 'wan-vace-edit', name: 'Wan 2.1 VACE · Edit a clip',
  about: 'Reimagine up to the first 81 frames at 16 frames per second. An optional picture guides the look. This version makes silent footage.',
  extras: [{ key: 'strength', label: 'Follow the original', values: ['0.25', '0.5', '0.75', '1'], initial: '1',
    labels: { '0.25': 'Lightly', '0.5': 'Somewhat', '0.75': 'Closely', '1': 'Strongly' } }],
  slots: { references: image('reference_image'), video: { key: 'control_video', accept: 'video', max: 1, required: true, list: false } },
};

export async function fillWan(graph: Graph, request: GenerateRequest, seed: number, send: Send) {
  const editing = request.model.id === wanEdit.id;
  const settings = editing ? request.extras : undefined;
  const size = shapes[request.aspect ?? '16:9'];
  if (!size) throw new PlainError('Choose a listed video shape.');
  const width = Number(settings?.width ?? size[0]), height = Number(settings?.height ?? size[1]);
  const frames = Number(settings?.frames ?? Number(request.duration ?? 3) * 16 + 1);
  const strength = Number(settings?.strength ?? 1);
  if (![width, height].every(value => Number.isInteger(value) && value >= 64 && value <= 2048 && value % 16 === 0))
    throw new PlainError('Use a video between 64 and 2048 pixels on both sides, in steps of 16.');
  if (!(frames >= 1 && frames <= 81 && frames % 4 === 1) || (!editing && frames < 5))
    throw new PlainError('Choose a shorter shot, up to five seconds.');
  if (!(strength >= 0 && strength <= 1)) throw new PlainError('Choose how closely to follow the original.');
  if ((request.references?.length ?? 0) > 1) throw new PlainError('Keep one reference picture or choose another model.');
  if (!editing && request.end && !request.start) throw new PlainError('Choose a first picture before the last one.');

  // Keep the original sampler connections. The VACE node also returns the
  // exact number of latent frames to remove when a reference is prepended.
  for (const key of ['49', '51', '52', 'ff_effect', 'ff_lora_fast']) delete graph[key];
  const node = (key: string, class_type: string, inputs: Graph[string]['inputs']) => {
    graph[key] = { class_type, inputs };
    return [key, 0];
  };
  graph['37']!.inputs.unet_name = 'wan2.1_vace_1.3B_fp16.safetensors';
  graph['54']!.inputs.model = ['37', 0];
  graph['6']!.inputs.text = request.prompt.trim();
  graph['7']!.inputs.text = 'frozen scene, distortion, flicker, subtitles, watermark';
  graph['3']!.inputs.seed = seed;
  const guide: Record<string, unknown> = {
    positive: ['6', 0], negative: ['7', 0], vae: ['39', 0],
    width, height, length: frames, strength, batch_size: 1,
  };
  node('50', 'WanVaceToVideo', guide);
  const reference = request.references?.[0];
  if (reference) guide.reference_image = node('reference', 'LoadImage', { image: await send(reference) });

  const clip = async (id: string, media?: MediaInput) => node(id + 'Frames', 'GetVideoComponents', {
    video: node(id, 'LoadVideo', { file: await send(media) }),
  });
  const picture = async (id: string, media: MediaInput) => node(id + 'Size', 'ImageScale', {
    image: node(id + 'Still', 'ImageFromBatch', {
      image: node(id, 'LoadImage', { image: await send(media) }), batch_index: 0, length: 1,
    }),
    width, height, upscale_method: 'lanczos', crop: 'center',
  });
  const solid = (id: string, color: number, count: number) => node(id, 'EmptyImage', { width, height, color, batch_size: count });
  const batch = (id: string, image1: unknown, image2: unknown) => node(id, 'ImageBatch', { image1, image2 });
  const mask = (image: unknown) => node('whiteAreas', 'ImageToMask', { image, channel: 'red' });
  if (editing) {
    guide.control_video = await clip('source', request.video);
    if (request.mask) guide.control_masks = mask(await clip('mask', request.mask));
  } else if (request.start) {
    const first = await picture('first', request.start);
    const black = solid('keep', 0, 1);
    if (request.end) {
      const last = await picture('last', request.end);
      guide.control_video = batch('pictures', batch('begin', first, solid('between', 0x808080, frames - 2)), last);
      guide.control_masks = mask(batch('limits', batch('beginMask', black, solid('synthesize', 0xffffff, frames - 2)), black));
    } else {
      // VACE pads missing control frames with neutral gray and missing masks with white.
      guide.control_video = first;
      guide.control_masks = mask(black);
    }
  }
  graph['8']!.inputs.samples = node('trimGuide', 'TrimVideoLatent', { samples: ['3', 0], trim_amount: ['50', 3] });
  // Sampling needs 4n+1 frames. Keep window edits at that exact length.
  // Ordinary generations export exactly the chosen number of seconds.
  const count = settings?.frames ? frames : frames - 1;
  const firstLocked = !editing && !!request.start, lastLocked = !editing && !!request.end;
  let pictures = node('rendered', 'ImageFromBatch', {
    image: ['8', 0], batch_index: firstLocked ? 1 : 0, length: count - Number(firstLocked) - Number(lastLocked),
  });
  if (firstLocked) pictures = batch('lockFirst', ['firstSize', 0], pictures);
  if (lastLocked) pictures = batch('lockLast', pictures, ['lastSize', 0]);
  graph['55']!.inputs.images = pictures;
  if (!editing && request.audio) {
    graph['55']!.inputs.audio = node('trimSound', 'TrimAudioDuration', {
      audio: node('sound', 'LoadAudio', { audio: await send(request.audio) }), start_index: 0, duration: count / 16,
    });
  }
  Object.assign(graph['56']!.inputs, { filename_prefix: 'OpenHiggsfield/wan', format: 'mp4', 'format.codec': 'h264' });
  return graph;
}
