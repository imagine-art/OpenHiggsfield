/**
 * What this computer can do by itself: move a camera through a photo, run picture effects, cut out a subject,
 * enlarge, erase, transcribe English speech and write a video file. Nothing here talks to a paid service or uploads a picture.
 */
import { runJob } from './vendor/massless/image-ai.js';
import type { SpeechLine } from './speech.ts';
import type { Progress } from './stage.ts';

export { PhotoStage, measureDepth, guessDepth, FINISHES, LOCAL_EFFECTS, type Depth } from './stage.ts';
export { cutOut, enlarge, enlargeFrame, eraseArea, enlargeLimit, firstUse, clearModels, type LocalModel } from './pictures.ts';
export { writeMovie, movieSize, type Movie } from './movie.ts';
export { drawGrid, gridMoment, gridSeconds, planGrid, sideBySide, type GridEnd, type GridLayout, type GridSettings } from './side-by-side.ts';
export { MOVIE_FORMATS, movieFormats, type MovieFormat } from './formats.ts';
export { speak } from './voice/client.ts';
export { makeSprite } from './vendor/pixel/client.js';

/** Transfers mono 16 kHz PCM to the shared worker. */
export function transcribe(samples: Float32Array<ArrayBuffer>, onProgress?: Progress, signal?: AbortSignal) {
  return runJob<SpeechLine[]>('transcribe', { samples }, { transfer: [samples.buffer], onProgress, signal });
}
export { levelSpeech } from './voice/kokoro.ts';

export { convert, mediaEvent, readCadence, type Mode } from './convert.ts';
export { followSubject } from './follow.ts';
export { steadyClip, type Strength } from './steady.ts';
export { scanCuts, selectCuts, type CutAnalysis } from './cuts.ts';
export type { MixSettings } from './sound-mix.ts';
export { dialogueRenderer, type DialogueLine } from './voice/dialogue.ts';
export { enlargeClip, enlargedSize, inspectClip, processClip, type ClipInfo, type PixelSize } from './frames.ts';
export { dubMux } from './dub-mux.ts';
export { channelsOf, matchLoudness, measureLoudness, PEAK_CEILING, type Level, type LevelChange, type LoudnessGoal } from './loudness.ts';
export { movieSource, audioForMix } from './movie-source.ts';
export { pauseLevel, quietRanges, soundLevels } from './pauses.ts';
export { lowered, voiceRanges } from './lower.ts';
