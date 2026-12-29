import { readFileSync } from 'node:fs';
import { Muxer, StreamTarget } from 'mp4-muxer';
import { expect, it, vi } from 'vitest';
import { movieSource } from '../src/movie-source.ts';
import { MovieParts } from '../src/movie-parts.ts';

it('keeps the 96 source presentation times without a whole-file allocation', async () => {
  const file = new Blob([Uint8Array.from(readFileSync(new URL('../../../apps/web/public/reel/after-hours.mp4', import.meta.url)))]);
  const read = vi.spyOn(file, 'arrayBuffer');
  const source = await movieSource(file);
  expect(read).not.toHaveBeenCalled();
  expect(source?.duration).toBeCloseTo(4);
  expect(source?.times).toHaveLength(96);
  expect(source?.hasAudio).toBe(false);
  const control = new AbortController();
  control.abort();
  await expect(movieSource(file, control.signal)).rejects.toMatchObject({ name: 'AbortError' });
});

it('joins chunks and honours random MP4 header rewrites without flattening the output', async () => {
  const parts = new MovieParts();
  parts.write(new Uint8Array([1, 0, 3]), 0);
  parts.write(new Uint8Array([4, 5]), 3);
  parts.write(new Uint8Array([2, 3, 4]), 1);
  expect([...new Uint8Array(await parts.finish().arrayBuffer())]).toEqual([1, 2, 3, 4, 5]);
});

it('reads a ten-minute stream, including unaltered AAC packets, from a trailing MP4 index', async () => {
  const parts = new MovieParts();
  const target = new StreamTarget({ chunked: true, chunkSize: 65536, onData: (chunk, position) => parts.write(chunk, position) });
  const muxer = new Muxer({ target, fastStart: false, video: { codec: 'avc', width: 320, height: 240, frameRate: 24 },
    audio: { codec: 'aac', sampleRate: 48000, numberOfChannels: 2 } });
  const meta = { decoderConfig: { codec: 'avc1.42001f', codedWidth: 320, codedHeight: 240, description: Uint8Array.of(1, 66, 0, 31, 255, 224, 0) } };
  const chunk = new Uint8Array(256);
  for (let i = 0; i < 14400; i++) muxer.addVideoChunkRaw(chunk, i % 24 === 0 ? 'key' : 'delta', Math.round(i * 1e6 / 24), 41667, i === 0 ? meta : undefined);
  const sound = { decoderConfig: { codec: 'mp4a.40.2', sampleRate: 48000, numberOfChannels: 2, description: Uint8Array.of(17, 144) } };
  for (let i = 0; i < 4; i++) muxer.addAudioChunkRaw(Uint8Array.of(i, 43), 'key', Math.round(i * 1024e6 / 48000), 21333, i === 0 ? sound : undefined);
  muxer.finalize();
  const video = parts.finish();
  const reads = vi.spyOn(video, 'slice');
  const source = await movieSource(video);
  expect(source?.times).toHaveLength(14400);
  expect(source?.duration).toBeCloseTo(600);
  expect(source?.audio?.sampleRate).toBe(48000);
  const packets: number[][] = [];
  for await (const p of source!.audio!.packets()) packets.push([...p.bytes]);
  expect(packets).toEqual([[0,43], [1,43], [2,43], [3,43]]);
  expect(reads.mock.calls.every(([a, b]) => b! - a! <= 1048576)).toBe(true);
});
