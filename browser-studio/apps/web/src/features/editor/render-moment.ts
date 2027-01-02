import type { GenerateRequest, ModelSpec } from '@openhiggsfield/contracts';
import { LOCAL_MODELS, specFrom } from '@openhiggsfield/providers';
import {
  addCreation, asset, renderedMoment, sourceIds,
  type Edit, type MomentBox,
} from '@openhiggsfield/studio-core';
import { lengthOfMedia } from '../../kit/duration.ts';
import { drawFrame, Pictures } from '../../kit/edit-renderer/film.ts';
import { ratioOf } from '../../kit/local.ts';
import { run } from '../../kit/studio.ts';
export { splitScenes as detectSplits } from './scene-cuts.tsx';

export interface RangeDraft {
  start: number;
  end: number;
  mode: 'edit' | 'replace' | 'camera' | 'upscale';
  provider: 'comfyui' | 'fal';
  prompt: string;
  reference?: string;
  box?: MomentBox;
  move: 'arc-left' | 'arc-right' | 'dolly-in' | 'dolly-out';
  strength: number;
}
export const names = {
  edit: 'Edit by prompt', replace: 'Replace a subject', camera: '3D camera', upscale: 'Upscale 2×',
};
export const durationOf = (draft: RangeDraft) => Math.round((draft.end - draft.start) * 1000) / 1000;
export const isModelEdit = (d: RangeDraft) => d.mode === 'edit' || d.mode === 'replace';
export const lengthLimit = (d: RangeDraft) => isModelEdit(d) ? (d.provider === 'fal' ? 10 : 5) : 10;

export function rangeIssue(d: RangeDraft, total: number) {
  const length = durationOf(d);
  const min = isModelEdit(d) && d.provider === 'fal' ? 3 : .25;
  if (!Number.isFinite(length) || d.start < 0 || d.end > total + .001 || length < min || length > lengthLimit(d))
    return 'Choose ' + min + ' to ' + lengthLimit(d) + ' seconds inside the picture track.';
  if (isModelEdit(d) && !d.prompt.trim()) return 'Describe the change you want.';
  if (d.mode === 'replace' && !d.reference) return 'Add a picture of the replacement.';
  if (isModelEdit(d) && d.provider === 'fal' && promptFor(d).length > 2500) return 'Shorten the description to fit the model.';
  return '';
}

// https://fal.ai/models/fal-ai/kling-video/o1/standard/video-to-video/edit/api
const cloud = specFrom({
  id: 'fal-ai/kling-video/o1/standard/video-to-video/edit', provider: 'fal', maker: 'Kling',
  name: 'Kling O1 Edit', output: 'video', about: 'Edit a short section with a description and optional reference.',
}, [
  { name: 'prompt', kind: 'text', required: true, maxLength: 2500 },
  { name: 'video_url', kind: 'url', required: true },
  { name: 'image_urls', kind: 'urls', maxItems: 4 },
]);

function promptFor(d: RangeDraft) {
  if (d.mode !== 'replace') return d.prompt.trim();
  return d.provider === 'fal'
    ? 'Replace ' + d.prompt.trim() + ' with the subject in @Image1. Keep the original movement, surroundings and camera path.'
    : 'Use the subject from the reference picture in place of ' + d.prompt.trim() + '. Keep the surrounding scene and original motion.';
}
export function momentModel(provider: RangeDraft['provider']): ModelSpec {
  const model = provider === 'fal' ? cloud : LOCAL_MODELS.find(m => m.id === 'wan-vace-edit');
  if (!model) throw new Error('The video editor could not be loaded. Reload the studio and try again.');
  return model;
}

export function renderPlan(d: RangeDraft, aspect: string) {
  const ratio = ratioOf(aspect);
  const seconds = durationOf(d);
  const local = isModelEdit(d) && d.provider === 'comfyui';
  const fps = local ? 16 : 24;
  // Include a full last frame, holding the last selected picture when Wan needs
  // a padded group. Neither adjacent shot nor title text is sent to the model.
  const frames = local ? Math.ceil(seconds * 4) * 4 + 1 : Math.ceil(seconds * fps);
  const quantize = local ? 16 : 2;
  const align = (n: number) => Math.max(64, Math.round(n / quantize) * quantize);
  const side = local ? 512 : d.mode === 'upscale' ? 960 : 1280;
  let width = align(side * Math.min(1, ratio)), height = align(side * Math.min(1, 1 / ratio));
  if (!local && isModelEdit(d) && Math.min(width, height) < 720) {
    width = align(720 * Math.max(1, ratio));
    height = align(720 * Math.max(1, 1 / ratio));
    if (Math.max(width, height) > 2160) throw new Error('Choose a less extreme shape for this model.');
  }
  return { width, height, frames, fps, seconds: frames / fps };
}

type Status = (note: string) => void;
const canvasOf = (width: number, height: number) => Object.assign(document.createElement('canvas'), { width, height });
export const picturesOnly = (edit: Edit): Edit => ({ ...edit, sounds: [], captions: [], titles: [], layers: [] });

async function renderSelection(edit: Edit, d: RangeDraft, signal: AbortSignal, status: Status) {
  const kit = await import('@openhiggsfield/on-device');
  const plan = renderPlan(d, edit.aspect);
  const { width, height, frames, fps, seconds } = plan;
  const source = canvasOf(width, height);
  const canvas = d.mode === 'upscale' ? canvasOf(width * 2, height * 2) : d.mode === 'camera' ? canvasOf(width, height) : source;
  const player = new Pictures();
  player.exporting = true;
  const film = picturesOnly(edit);
  const stage = d.mode === 'camera' ? new kit.PhotoStage(canvas) : undefined;
  try {
    stage?.resize(width, height);
    const blob = await kit.writeMovie({
      canvas, seconds, fps, signal, requireFrameEncoding: true,
      draw: async (p, time) => {
        const number = Math.round(time * fps) + 1;
        const progress = (_fraction: number, note: string) => status(number + ' / ' + frames + ' · ' + note);
        progress(0, 'Reading frames');
        await drawFrame(source, film, Math.min(d.end - .001, d.start + time), player, true);
        signal.throwIfAborted();
        if (stage) {
          const depth = await kit.measureDepth(source, progress, signal);
          stage.load(source, depth);
          stage.drawMove(d.move, p, { strength: d.strength / 100, time });
        } else if (d.mode === 'upscale') {
          const pixels = source.getContext('2d')!.getImageData(0, 0, width, height);
          const { data, w, h } = await kit.enlargeFrame(pixels, 2, progress, signal);
          canvas.getContext('2d')!.putImageData(new ImageData(data, w, h), 0, 0);
        }
      },
    });
    return { blob, plan };
  } finally { stage?.dispose(); player.dispose(); }
}

export async function makeMoment(edit: Edit, d: RangeDraft, signal: AbortSignal, status: Status) {
  const last = edit.clips.at(-1);
  const issue = rangeIssue(d, last ? last.start + last.length : 0);
  if (issue) throw new Error(issue);
  signal.throwIfAborted();
  const { blob, plan } = await renderSelection(edit, d, signal, status);
  signal.throwIfAborted();
  const box = d.mode === 'replace' ? d.box : undefined;
  let assetId: string | undefined;
  if (isModelEdit(d)) {
    const model = momentModel(d.provider);
    const request: GenerateRequest = { model, prompt: promptFor(d), video: { blob, name: 'selection.mp4' } };
    if (d.mode === 'replace') {
      const photo = await asset(d.reference);
      if (!photo) throw new Error('That picture is missing. Add it again.');
      request.references = [{ blob: photo, name: 'reference.' + (photo.type.split('/')[1] || 'png'), assetId: d.reference }];
    }
    if (d.provider === 'comfyui') {
      const { width, height, frames, seconds, fps } = plan;
      request.extras = { width: String(width), height: String(height), frames: String(frames), strength: String(d.strength / 100) };
      if (box) {
        status('Preparing the marked area');
        const canvas = canvasOf(width, height);
        const g = canvas.getContext('2d')!;
        g.fillStyle = '#000'; g.fillRect(0, 0, width, height);
        g.fillStyle = '#fff'; g.fillRect(box.left * width, box.top * height, box.width * width, box.height * height);
        const { writeMovie } = await import('@openhiggsfield/on-device');
        request.mask = { blob: await writeMovie({ canvas, seconds, fps, signal, requireFrameEncoding: true, draw() {} }), name: 'selection-mask.mp4' };
      }
    }
    signal.throwIfAborted();
    const result = await run(request, 'editor', { signal, onStatus: status });
    signal.throwIfAborted();
    if (!result) throw new Error('Nothing was sent. Check the connection or try again.');
    if (result.status !== 'done' || !result.assetId) throw new Error(result.error || 'The model did not finish. Check Library before retrying.');
    assetId = result.assetId;
  } else {
    status('Saving the rendered section');
    const result = await addCreation(blob, {
      kind: 'video', prompt: edit.name + ' · ' + names[d.mode], from: 'editor', editId: edit.id,
      modelName: d.mode === 'upscale' ? 'Real-ESRGAN' : 'Depth Anything V2',
      sourceIds: sourceIds(...edit.clips.filter(c => c.start < d.end && c.start + c.length > d.start).map(c => c.assetId)),
    });
    assetId = result.assetId;
  }
  signal.throwIfAborted();
  const output = await asset(assetId);
  if (!assetId || !output?.size) throw new Error('The rendered section could not be saved. Check browser storage.');
  const full = await lengthOfMedia(output, 'video');
  signal.throwIfAborted();
  return renderedMoment(d.start, durationOf(d), { assetId, full, from: 0, label: names[d.mode], box });
}
