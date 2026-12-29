import { mp3FromPcm } from "./glint";

/** Keep 16-bit interleaved blocks until the worker can encode one continuous stream.
 * Encoding blocks as independent songs would insert padding between them. */
export class Mp3Stream {
  private blocks: Int16Array[] = [];
  private frames = 0;
  private ended = false;

  constructor(private channels: number, private sampleRate: number, private kbps: number) {
    if (channels !== 1 && channels !== 2) throw new Error("No sound to convert");
    if (![32000, 44100, 48000].includes(sampleRate) || ![32,40,48,56,64,80,96,112,128,160,192,224,256,320].includes(kbps)) {
      throw new Error("Choose a supported MP3 sample rate and bit rate.");
    }
  }

  push(block: Float32Array[]) {
    if (this.ended || block.length !== this.channels || block.some(c => c.length !== block[0].length)) {
      throw new Error("The sound data is incomplete. Choose another file.");
    }
    const count = block[0].length;
    if (this.frames + count > this.sampleRate * 901) throw new Error("Choose a clip up to 15 minutes long.");
    const data = new Int16Array(count * this.channels);
    for (let c = 0; c < this.channels; c++) {
      const channel = block[c];
      for (let i = 0; i < count; i++) {
        data[i * this.channels + c] = Math.max(-32768, Math.min(32767, channel[i] * 32768));
      }
    }
    this.frames += count;
    this.blocks.push(data);
  }

  async end(): Promise<Uint8Array[]> {
    if (this.ended || !this.frames) throw new Error("No sound to convert");
    this.ended = true;
    return [await mp3FromPcm(this.blocks, this.frames, this.channels, this.sampleRate, this.kbps)];
  }
}

export const MP3_BLOCK = 1152 * 32;

export async function encodeMp3(channels: Float32Array[], sampleRate: number, kbps: number, breathe?: () => void | Promise<void>): Promise<Uint8Array[]> {
  const s = new Mp3Stream(Math.min(2, channels.length), sampleRate, kbps);
  for (let at = 0; at < channels[0].length; at += MP3_BLOCK) {
    s.push(channels.slice(0, 2).map((c) => c.subarray(at, at + MP3_BLOCK)));
    if (breathe) await breathe();
  }
  return s.end();
}
