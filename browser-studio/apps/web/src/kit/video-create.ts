import type { ModelSpec } from '@openhiggsfield/contracts';

/** Only the video workspace can supply a previous generation instead of a brief. */
export function finishesDraft(model: ModelSpec) {
  return model.provider === 'imagineart' && model.id === 'kling-4.5-final';
}

/** A video brief starts with text or pictures. Lip sync, edit and upscale have separate tools. */
export function makesVideo(model: ModelSpec) {
  return model.output === 'video' && model.id !== 'upscale-video' && !finishesDraft(model)
    && !model.slots.video?.required && !model.slots.audio?.required;
}
