// Adapted from OpenHiggsfield for this studio (Apache-2.0). See CREDITS.md.
import { addClip, newEdit, setTransition, type TransitionKind } from "@/components/editor/edit";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { drawFrame, mixSound, Pictures } from "@/components/editor/film";
const picture = { name: "Picture", assetId: "", kind: "image" as const, full: 4, length: 4 };
const pair = () => addClip(addClip(newEdit(), picture), picture);
function surface() {
  return {
    canvas: { width: 1280, height: 720 },
    save: vi.fn(),
    restore: vi.fn(),
    translate: vi.fn(),
    scale: vi.fn(),
    drawImage: vi.fn(),
    fillRect: vi.fn(),
    fillText: vi.fn(),
    strokeText: vi.fn(),
    measureText: () => ({ width: 20 }),
    beginPath: vi.fn(),
    rect: vi.fn(),
    clip: vi.fn(),
    globalAlpha: 1,
    filter: "none",
  };
}
let g: ReturnType<typeof surface>;
beforeEach(() => {
  g = surface();
  const layer = surface();
  vi.stubGlobal("document", {
    createElement: () => ({
      dataset: {},
      getContext() {
        return (this.dataset as { main?: string }).main ? g : layer;
      },
    }),
  });
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

test.each<TransitionKind>(["fade", "black", "left", "right", "up", "down", "slide", "push", "zoom", "blur"])(
  "draws %s and burns captions only inside the cue",
  async (kind) => {
    const e = setTransition(pair(), 0, kind, 1);
    e.captions = [{ id: "a", start: 3.5, length: 0.5, text: "Hello" }];
    const canvas = document.createElement("canvas");
    canvas.width = 1280;
    canvas.dataset.main = "true";
    const pictures = new Pictures();
    const image = vi.spyOn(pictures, "image").mockResolvedValue({ width: 640, height: 360 } as ImageBitmap);
    await drawFrame(canvas, e, 3.5, pictures, true);
    expect(image.mock.calls.map(([c]) => c.id)).toEqual(e.clips.map((c) => c.id));
    expect(g.fillText).toHaveBeenCalledOnce();
    if (kind === "fade") expect(g.globalAlpha).toBe(0.5);
    if (kind === "black") expect(g.globalAlpha).toBe(1);
    if (kind === "left") expect(g.rect).toHaveBeenCalledWith(640, 0, 640, 720);
    if (kind === "push") expect(g.translate).toHaveBeenCalledWith(-640, 0);
    if (kind === "zoom") expect(g.scale).toHaveBeenCalledWith(1.2, 1.2);
    await drawFrame(canvas, e, 4, pictures, false);
    expect(image).toHaveBeenCalledTimes(3);
    expect(g.fillText).toHaveBeenCalledOnce();
  },
);
test("mixes trimmed video with matching ramps in mono and stereo", async () => {
  vi.stubGlobal("fetch", async () => new Response(new Blob()));
  const assetId = "blob:video";
  const video = { ...picture, assetId, kind: "video" as const };
  const e = setTransition(addClip(addClip(newEdit(), video), video), 0, "fade", 1);
  const ramps = vi.fn();
  const starts = vi.fn();
  const contexts = vi.fn();
  vi.stubGlobal(
    "OfflineAudioContext",
    class {
      constructor(...args: number[]) {
        contexts(...args);
      }
      decodeAudioData = async () => ({ duration: 4 });
      createBufferSource = () => ({ start: starts, connect: () => ({ connect() {} }) });
      createGain = () => ({ gain: { setValueAtTime() {}, linearRampToValueAtTime: ramps } });
      startRendering = async () => ({});
    },
  );
  await mixSound(e, 7, true);
  await mixSound(e, 7);
  expect(contexts.mock.calls).toEqual([
    [1, 112000, 16000],
    [2, 336000, 48000],
  ]);
  expect(starts.mock.calls.slice(0, 2)).toEqual([
    [0, 0, 4],
    [3, 0, 4],
  ]);
  expect(ramps.mock.calls).toEqual([
    [0, 4],
    [1, 4],
    [0, 4],
    [1, 4],
  ]);
});
test("preview follows both source offsets and fades both video players", async () => {
  const e = setTransition(pair(), 0, "push", 2);
  const players = e.clips.map((c, i) => {
    c.kind = "video";
    c.from = i + 1;
    c.full = 8;
    return { currentTime: 0, volume: 1, paused: true, play: vi.fn(async () => {}) };
  });
  const pictures = new Pictures();
  vi.spyOn(pictures, "video").mockImplementation(async (c) => players[e.clips.indexOf(c)] as unknown as HTMLVideoElement);
  pictures.play(e, 2.5);
  await Promise.resolve();
  expect(players.map((v) => [v.currentTime, v.volume])).toEqual([
    [3.5, 0.75],
    [2.5, 0.25],
  ]);
  for (const player of players) expect(player.play).toHaveBeenCalledOnce();
});

test("the movie writer muxes both encoded tracks into MP4", async () => {
  class Chunk {
    type = "key";
    byteLength = 4;
    duration = 41667;
    constructor(public timestamp: number) {}
    copyTo(bytes: Uint8Array) {
      bytes.fill(1);
    }
  }
  class Frame {
    timestamp: number;
    constructor(data: { timestamp: number }, init = data) {
      this.timestamp = init.timestamp;
    }
    close() {}
  }
  class Encoder {
    static async isConfigSupported() {
      return { supported: true };
    }
    constructor(private callbacks: { output: (chunk: Chunk, meta: unknown) => void }) {}
    configure() {}
    encode(frame: Frame) {
      this.callbacks.output(new Chunk(frame.timestamp), { decoderConfig: { description: new Uint8Array([1, 2, 3]) } });
    }
    async flush() {}
    close() {}
  }
  for (const name of ["EncodedVideoChunk", "EncodedAudioChunk"]) vi.stubGlobal(name, Chunk);
  for (const name of ["VideoEncoder", "AudioEncoder"]) vi.stubGlobal(name, Encoder);
  for (const name of ["VideoFrame", "AudioData"]) vi.stubGlobal(name, Frame);
  const { writeMovie } = await import("@/components/editor/movie");
  const canvas = document.createElement("canvas");
  canvas.width = 1280;
  canvas.height = 720;
  const sound = { sampleRate: 48000, numberOfChannels: 2, length: 4800, getChannelData: () => new Float32Array(4800) } as unknown as AudioBuffer;
  const movie = await writeMovie({ canvas: { ...canvas, getContext: () => null } as unknown as HTMLCanvasElement, sound, seconds: 0.1, draw: () => {} });
  const data = await movie.text();
  for (const atom of ["ftyp", "moov", "vide", "soun", "mdat"]) expect(data).toContain(atom);
});
