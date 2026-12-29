import { CROSSFADE_MAX, JOIN_MAX_CLIPS } from "@/lib/av/audio-tools";
import { crossfadeProblem, fadeGains, type CurveShape } from "@/lib/av/crossfade";
import { encodeWav } from "@/lib/av/split";
import { storedPath } from "@/lib/share";

export type JoinSource = { ref: string; duration?: number; name?: string };
export type JoinDraft = { clips: JoinSource[]; seconds: number; curve: CurveShape };
export const MAX_LOCAL_SECONDS = 180;
const MAX_BYTES = 64 * 1024 * 1024;
const RATE = 48000;

export function localAudioPath(value: unknown): value is string {
  if (typeof value !== "string" || value.length > 320) return false;
  const path = storedPath(value);
  return !!path && value === "/api/files/" + path;
}

export function parseJoinDraft(value: unknown): JoinDraft | null {
  if (!value || typeof value !== "object") return null;
  const { clips, seconds, curve } = value as Partial<JoinDraft>;
  if (!Array.isArray(clips) || !clips.length || clips.length > JOIN_MAX_CLIPS ||
      typeof seconds !== "number" || !(seconds >= 0 && seconds <= CROSSFADE_MAX) ||
      (curve !== "equal-power" && curve !== "linear")) return null;
  const sources: JoinSource[] = [];
  for (const clip of clips) {
    if (!localAudioPath(clip?.ref)) return null;
    sources.push({ ref: clip.ref, name: typeof clip.name === "string" ? clip.name.slice(0, 150) : undefined });
  }
  return { clips: sources, seconds, curve };
}

export function joinSamples(clips: Float32Array[][], rate: number, seconds: number, curve: CurveShape) {
  if (clips.length < 2 || clips.length > JOIN_MAX_CLIPS) throw Error("Choose between two and ten recordings.");
  if (!Number.isInteger(rate) || rate < 1 || rate > RATE || !Number.isFinite(seconds) || seconds < 0 || seconds > CROSSFADE_MAX) {
    throw Error("Choose a shorter crossfade.");
  }
  if (clips.some((c) => c.length < 1 || c.length > 2 || !c[0].length || c.some((a) => a.length !== c[0].length))) {
    throw Error("Use a mono or stereo recording for every clip.");
  }
  const total = clips.reduce((n, c) => n + c[0].length, 0);
  if (total > rate * MAX_LOCAL_SECONDS) throw Error("For longer audio, use the other join option.");
  const overlap = Math.round(seconds * rate);
  if (overlap) {
    const reason = crossfadeProblem(clips.map((c) => c[0].length / rate), overlap / rate, "join");
    if (reason) throw Error(reason);
  }
  const length = total - (clips.length - 1) * overlap;
  const output = Array.from({ length: Math.max(...clips.map((c) => c.length)) }, () => new Float32Array(length));
  let start = 0;
  for (const [i, clip] of clips.entries()) {
    const seam = i === 0 ? 0 : overlap;
    for (let j = 0; j < seam; j++) {
      const [inGain, outGain] = fadeGains(seam === 1 ? 0.5 : j / (seam - 1), curve);
      for (const [channel, samples] of output.entries()) {
        samples[start + j] = samples[start + j] * outGain + (clip[channel] ?? clip[0])[j] * inGain;
      }
    }
    for (const [channel, samples] of output.entries()) {
      samples.set((clip[channel] ?? clip[0]).subarray(seam), start + seam);
    }
    start += clip[0].length - overlap;
  }
  let peak = 1;
  for (const samples of output) for (const x of samples) peak = Math.max(Math.abs(x), peak);
  if (peak > 1) for (const samples of output) for (let i = 0; i < samples.length; i++) samples[i] /= peak;
  return { output, reduced: peak > 1 };
}

// Studio storage may stream or compress a file. The transport length is optional
// and does not bound the number of bytes handed to the audio decoder.
export async function readRecording(response: Response, number: number, limit = MAX_BYTES) {
  const tooLarge = () => Error(`Add clip ${number} again as a file under 64 MB.`);
  if (!response.ok || !response.body) throw Error(`Clip ${number} is unavailable. Add it again from Library.`);
  if (Number(response.headers.get("content-length")) > limit) {
    await response.body.cancel();
    throw tooLarge();
  }
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > limit) {
        await reader.cancel();
        throw tooLarge();
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  if (!size) throw Error(`Clip ${number} is empty. Add another recording.`);
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.length;
  }
  return bytes.buffer;
}

export async function renderJoin({ clips, seconds, curve }: JoinDraft, signal: AbortSignal) {
  if (clips.length < 2 || clips.length > JOIN_MAX_CLIPS || clips.some((c) => !localAudioPath(c.ref))) {
    throw Error("Finish uploading each recording before joining it.");
  }
  if (clips.some((c) => !c.duration || !Number.isFinite(c.duration) || c.duration <= 0)) {
    throw Error("Check that each recording plays before joining it.");
  }
  if (clips.reduce((s, c) => s + c.duration!, 0) > MAX_LOCAL_SECONDS) {
    throw Error("The browser joins up to three minutes. For longer recordings, use the other join option.");
  }
  const decoder = new OfflineAudioContext(2, 1, RATE);
  const decoded: Float32Array[][] = [];
  let frames = 0;
  for (const [index, clip] of clips.entries()) {
    const response = await fetch(clip.ref, { signal, redirect: "error", credentials: "same-origin" });
    const bytes = await readRecording(response, index + 1);
    const buffer = await decoder.decodeAudioData(bytes).catch(() => {
      throw Error(`Clip ${index + 1} could not be read. Try a WAV or MP3 recording.`);
    });
    signal.throwIfAborted();
    frames += buffer.length;
    if (buffer.numberOfChannels > 2 || frames > RATE * MAX_LOCAL_SECONDS) throw Error("Use mono or stereo recordings up to three minutes in total.");
    decoded.push(Array.from({ length: buffer.numberOfChannels }, (_, i) => buffer.getChannelData(i)));
  }
  const { output, reduced } = joinSamples(decoded, RATE, seconds, curve);
  const bytes = encodeWav(output, RATE);
  return { file: new File([new Uint8Array(bytes)], "Joined recordings.wav", { type: "audio/wav" }), reduced };
}
