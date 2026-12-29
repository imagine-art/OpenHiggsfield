/** Metadata and raw AAC from MP4Box.js (BSD-3-Clause). Read only the table and
 * packet windows, including when a large mdat comes before the movie header. */
import { createFile, MP4BoxBuffer } from 'mp4box';

export type AudioPacket = { bytes: Uint8Array; timestamp: number; duration: number };
export interface AudioCopy {
  sampleRate: number;
  numberOfChannels: number;
  description: Uint8Array<ArrayBuffer>;
  packets(signal?: AbortSignal): AsyncGenerator<AudioPacket>;
}
const chunkSize = 1024 * 1024;

export async function movieSource(blob: Blob, signal?: AbortSignal) {
  signal?.throwIfAborted();
  if (blob.size < 12 || new DataView(await blob.slice(0, 12).arrayBuffer()).getUint32(4) !== 0x66747970) return;
  const mp4 = createFile(false);
  let offset = 0;
  try {
    while (offset < blob.size) {
      signal?.throwIfAborted();
      const buffer = await blob.slice(offset, offset + chunkSize).arrayBuffer();
      const next = mp4.appendBuffer(MP4BoxBuffer.fromArrayBuffer(buffer, offset), offset + buffer.byteLength === blob.size);
      // appendBuffer can point back to an unfinished box. Supply the next
      // contiguous chunk unless MP4Box asks us to skip media payload.
      offset = Math.max(offset + buffer.byteLength, next || 0);
    }
    mp4.flush();
    const info = mp4.getInfo();
    const video = info.videoTracks[0];
    if (!video?.timescale) return;
    const frames = mp4.getTrackSamplesInfo(video.id);
    if (!frames.length) return;
    const times = frames.map(s => s.cts / video.timescale).sort((a, b) => a - b);
    const first = times[0]!;
    const duration = frames.reduce((t, s) => Math.max(t, (s.cts + s.duration) / video.timescale), first) - first;
    if (!Number.isFinite(duration) || duration <= 0) return;
    const track = info.audioTracks[0];
    const base = { duration, times: times.map(t => t - first), hasAudio: !!track, audio: undefined as AudioCopy | undefined };
    if (!track?.audio || track.codec !== 'mp4a.40.2' || !track.timescale || info.audioTracks.length !== 1) return base;
    if (track.edits && (track.edits.length > 1 || (track.edits[0]?.media_time ?? 0) < 0)) return base;
    const samples = mp4.getTrackSamplesInfo(track.id);
    const head = samples[0];
    if (!head || samples.some(s => s.description_index !== head.description_index || !s.size || s.offset < 0 ||
        s.size > chunkSize || s.offset + s.size > blob.size || s.duration <= 0 || s.cts !== s.dts)) return base;
    const esds = mp4.getBox('esds');
    if (!esds || !('esds' in head.description) || esds !== head.description.esds) return base;
    const description: Uint8Array | undefined = esds.esd?.findDescriptor(4)?.findDescriptor(5)?.data;
    if (!description?.length || !track.audio.sample_rate || !track.audio.channel_count) return base;
    const skip = track.edits?.[0]?.media_time ?? head.cts;
    // AAC packets are indivisible. Only copy without decoding when the
    // original edit list starts on a packet boundary.
    const start = samples.findIndex(s => s.cts === skip);
    if (start < 0) return base;
    const us = (units: number) => Math.round(units * 1e6 / track.timescale);
    const audio: AudioCopy = {
      sampleRate: track.audio.sample_rate, numberOfChannels: track.audio.channel_count,
      description: Uint8Array.from(description),
      async *packets(stop) {
        let chunk: Uint8Array | undefined, position = 0;
        for (let i = start; i < samples.length; i++) {
          stop?.throwIfAborted();
          const s = samples[i]!;
          const timestamp = us(s.cts - skip);
          if (timestamp >= Math.round(duration * 1e6)) break;
          if (!chunk || s.offset < position || s.offset + s.size > position + chunk.byteLength) {
            position = s.offset;
            chunk = new Uint8Array(await blob.slice(position, position + chunkSize).arrayBuffer());
          }
          const bytes = chunk.subarray(s.offset - position, s.offset - position + s.size);
          if (bytes.length !== s.size) throw Error('The audio track is incomplete. Add the original video again.');
          yield { bytes, timestamp, duration: Math.min(us(s.duration), Math.round(duration * 1e6) - timestamp) };
        }
      },
    };
    return { ...base, audio };
  } catch {
    signal?.throwIfAborted();
    return;
  }
}

/** Mixing needs sound only. Extract the small compressed track first, so
 * decodeAudioData never owns a second copy of a large video. */
export async function audioForMix(blob: Blob, signal?: AbortSignal) {
  const source = await movieSource(blob, signal);
  if (source?.hasAudio === false) return null;
  if (!source?.audio) {
    if (blob.size > 100 * 1024 * 1024)
      throw Error('Use a large MP4 with AAC sound, or mute this video and add a separate soundtrack.');
    return { bytes: await blob.arrayBuffer(), required: source?.hasAudio };
  }
  const { Muxer, ArrayBufferTarget } = await import('mp4-muxer');
  const target = new ArrayBufferTarget();
  const { numberOfChannels, sampleRate, description } = source.audio;
  const muxer = new Muxer({ target, fastStart: false, audio: { codec: 'aac', numberOfChannels, sampleRate } });
  for await (const p of source.audio.packets(signal)) {
    muxer.addAudioChunkRaw(p.bytes, 'key', p.timestamp, p.duration, p.timestamp === 0 ? {
      decoderConfig: { codec: 'mp4a.40.2', numberOfChannels, sampleRate, description },
    } : undefined);
  }
  muxer.finalize();
  return { bytes: target.buffer, required: true };
}
