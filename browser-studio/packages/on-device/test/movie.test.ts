import { afterEach, expect, test, vi } from 'vitest';
import { writeMovie } from '../src/movie.ts';

vi.mock('mp4-muxer', () => ({ ArrayBufferTarget: class { buffer = new ArrayBuffer(8); }, StreamTarget: class {}, Muxer: class { addVideoChunk() {} finalize() {} } }));
afterEach(() => vi.unstubAllGlobals());

/** Like a real canvas: the first kind of context asked for is the only one it will ever give. */
function fakeCanvas() {
  let kind = '';
  return { width: 64, height: 36, getContext: (want: string) => { kind ||= want; return kind === want ? { fillStyle: '', readPixels() {} } : null; } } as unknown as HTMLCanvasElement;
}
function fakeEncoder() {
  const frames: number[] = [];
  vi.stubGlobal('VideoEncoder', class { static isConfigSupported = async () => ({ supported: true }); state = 'configured'; encodeQueueSize = 0; configure() {} encode() { frames.push(1); } async flush() {} close() { this.state = 'closed'; } });
  vi.stubGlobal('VideoFrame', class { close() {} });
  return frames;
}

test.each(['2d', 'webgl2'])('a film drawn with a %s canvas is written', async (kind) => {
  const frames = fakeEncoder(); const canvas = fakeCanvas();
  const film = await writeMovie({ canvas, seconds: 0.5, fps: 24, draw: () => { (canvas.getContext(kind) as CanvasRenderingContext2D).fillStyle = '#000'; } });
  expect(film.type).toBe('video/mp4'); expect(frames).toHaveLength(12);
});

test('an error while drawing reaches the caller', async () => {
  fakeEncoder();
  await expect(writeMovie({ canvas: fakeCanvas(), seconds: 0.5, draw: () => { throw new Error('broken picture'); } })).rejects.toThrow('broken picture');
});
