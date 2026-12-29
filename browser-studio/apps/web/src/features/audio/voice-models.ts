import type { ModelSpec, Slot } from '@openhiggsfield/contracts';

// Narrow adapters to hosted models. Keep the shared fal uploader, approval,
// queue polling, cancellation, resume handle and file storage in one place.
// https://fal.ai/models/fal-ai/chatterbox/text-to-speech/api
// https://fal.ai/models/fal-ai/chatterbox/text-to-speech/multilingual/api
// Chatterbox © 2025 Resemble AI, MIT https://github.com/resemble-ai/chatterbox/blob/master/LICENSE
const file = (key: string, accept: Slot['accept']): Slot => ({ key, accept, max: 1, required: true, list: false });
const number = (key: string, label: string, min: number, max: number) => ({
  key, label, numeric: true,
  values: Array.from({ length: Math.round((max - min) / .05) + 1 }, (_, i) => String(Number((min + i * .05).toFixed(2)))),
});

export const languageCodes: Record<string, string> = {
  english: 'en', arabic: 'ar', danish: 'da', german: 'de', greek: 'el', spanish: 'es', finnish: 'fi', french: 'fr',
  hebrew: 'he', hindi: 'hi', italian: 'it', japanese: 'ja', korean: 'ko', malay: 'ms', dutch: 'nl', norwegian: 'no',
  polish: 'pl', portuguese: 'pt', russian: 'ru', swedish: 'sv', swahili: 'sw', turkish: 'tr', chinese: 'zh',
};
export const languages = Object.keys(languageCodes);

export const cloneModel: ModelSpec = {
  id: 'fal-ai/chatterbox/text-to-speech', provider: 'fal', name: 'Chatterbox', maker: 'Resemble AI',
  output: 'audio', about: 'Read an English script in a voice from a recording.',
  promptKey: 'text', promptRequired: true, promptMax: 5000, seed: 'seed',
  slots: { audio: file('audio_url', 'audio') },
  extras: [number('exaggeration', 'Expression', 0, 1), number('temperature', 'Variation', .05, 2), number('cfg', 'Guidance', .1, 1)],
};

export const multilingualModel: ModelSpec = {
  ...cloneModel, id: 'fal-ai/chatterbox/text-to-speech/multilingual', name: 'Chatterbox Multilingual',
  about: 'Read a short script in the language of a reference recording.', promptMax: 300,
  slots: { audio: file('voice', 'audio') },
  extras: [
    { key: 'custom_audio_language', label: 'Language of the recording', values: languages },
    number('exaggeration', 'Expression', .25, 2), number('temperature', 'Variation', .05, 2), number('cfg_scale', 'Guidance', 0, 1),
  ],
};

// https://fal.ai/models/fal-ai/latentsync/api
// LatentSync, Apache-2.0 https://github.com/bytedance/LatentSync/blob/main/LICENSE
export const syncModel: ModelSpec = {
  id: 'fal-ai/latentsync', provider: 'fal', name: 'LatentSync', maker: 'ByteDance',
  output: 'video', about: 'Match a speaker in a clip to a new voice track.',
  promptRequired: false, seed: 'seed', slots: { video: file('video_url', 'video'), audio: file('audio_url', 'audio') },
  extras: [{ key: 'loop_mode', label: 'Repeat video', values: ['pingpong', 'loop'] }, number('guidance_scale', 'Guidance', 1, 2)],
};

// Optional hosted alternative to the local LTX graph. No hosted model code or weights are bundled.
// https://fal.ai/models/fal-ai/sync-lipsync/v3/image-to-video/api
export const portraitModel: ModelSpec = {
  id: 'fal-ai/sync-lipsync/v3/image-to-video', provider: 'fal', name: 'Sync 3', maker: 'Sync',
  output: 'video', about: 'Animate one photo for the length of the voice track.',
  promptRequired: false, slots: { start: file('image_url', 'image'), audio: file('audio_url', 'audio') }, extras: [],
};
