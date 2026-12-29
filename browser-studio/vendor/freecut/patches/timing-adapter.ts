/// <reference path="./timing-signalsmith.d.ts" />
import createStretch, { type Stretch } from 'signalsmith-stretch'

type Transfer = (planes: Float32Array[], start: number, count: number) => void

// Keep one WASM instance per clip, with a shared clock for all channels.
// Read ahead by Signalsmith's input latency and discard its output pre-roll.
// Silence after the last input frame drains the tail into the requested length.
class Clip {
  private readonly engine: Stretch
  private readonly sampleRate: number
  readonly capacity: number
  private readonly offset: number
  private readonly input: Float32Array[]
  private readonly output: Float32Array[]
  private speed = 0
  private pitch = 0
  private origin = 0
  private emitted = 0

  constructor(engine: Stretch, channels: number, sampleRate: number) {
    this.engine = engine
    this.sampleRate = sampleRate
    engine._presetDefault(channels, sampleRate)
    this.capacity = Math.max(4096, engine._inputLatency())
    this.offset = engine._setBuffers(channels, this.capacity)
    this.input = new Array(channels)
    this.output = new Array(channels)
    this.refreshViews()
  }

  private refreshViews() {
    const memory = this.engine.HEAP8.buffer
    if (this.input[0]?.buffer === memory) return
    const bytes = this.capacity * Float32Array.BYTES_PER_ELEMENT
    for (let i = 0; i < this.input.length; i++) {
      this.input[i] = new Float32Array(memory, this.offset + bytes * i, this.capacity)
      this.output[i] = new Float32Array(memory, this.offset + bytes * (i + this.input.length), this.capacity)
    }
  }

  seek(frame: number) {
    this.origin = frame
    this.emitted = 0
    this.speed = 0
  }

  render(count: number, speed: number, pitch: number, read: Transfer, write: Transfer) {
    if (!Number.isFinite(speed) || speed <= 0 || speed > this.capacity) throw new RangeError('Invalid clip speed')
    const engine = this.engine
    const latency = engine._inputLatency()
    const lookahead = engine._outputLatency()
    let discard = 0
    if (this.speed !== speed) {
      this.origin += this.emitted * this.speed
      this.emitted = 0
      this.speed = speed
      engine._reset()
      this.pitch = 0
      discard = lookahead
    }
    if (this.pitch !== pitch) {
      engine._setTransposeFactor(pitch, 8000 / this.sampleRate)
      this.pitch = pitch
    }
    if (discard) {
      this.refreshViews()
      read(this.input, Math.round(this.origin), latency)
      engine._seek(latency, speed)
    }
    const block = Math.floor(this.capacity / Math.max(1, speed))
    for (let sent = 0; sent < count;) {
      const frames = Math.min(block, discard || count - sent)
      // Round positions instead of lengths so fractional speeds stay in sync.
      const cursor = this.emitted + sent + lookahead - discard
      const start = Math.round(this.origin + cursor * speed)
      const consumed = Math.round(this.origin + (cursor + frames) * speed) - start
      this.refreshViews()
      read(this.input, start + latency, consumed)
      engine._process(consumed, frames)
      if (discard) {
        discard -= frames
      } else {
        this.refreshViews()
        write(this.output, sent, frames)
        sent += frames
      }
    }
    this.emitted += count
  }
}

export async function renderAudio(
  channels: Float32Array[], sampleRate: number, speed: number, pitch: number, signal?: AbortSignal,
): Promise<Float32Array[]> {
  const clip = new Clip(await createStretch(), channels.length, sampleRate)
  signal?.throwIfAborted()
  const length = Math.round(channels[0]!.length / speed)
  const result = channels.map(() => new Float32Array(length))
  const read: Transfer = (input, start, count) => {
    for (let i = 0; i < input.length; i++) {
      const data = channels[i]!.subarray(start, start + count)
      input[i]!.set(data)
      input[i]!.fill(0, data.length, count)
    }
  }
  let offset = 0
  const write: Transfer = (output, start, count) => {
    for (let i = 0; i < output.length; i++) result[i]!.set(output[i]!.subarray(0, count), offset + start)
  }
  // Let the render worker or the editor receive cancellation on long clips.
  let lastYield = performance.now()
  for (; offset < length; offset += 16384) {
    if (performance.now() - lastYield > 32) {
      await new Promise(resolve => setTimeout(resolve, 0))
      signal?.throwIfAborted()
      lastYield = performance.now()
    }
    clip.render(Math.min(16384, length - offset), speed, pitch, read, write)
  }
  return result
}

interface StereoSource {
  extract(buffer: Float32Array, frames: number, position: number): number
}

// FreeCut's queue owns chunk overlap, seek direction and reverse playback.
// The worklet exchanges interleaved stereo, Signalsmith uses planar buffers.
export class PreviewFilter {
  tempo = 1
  pitch = 1
  private readonly source: StereoSource
  private scratch: Float32Array = new Float32Array(0)
  private target: Float32Array = new Float32Array(0)
  private clip?: Clip
  private position = 0
  private error?: unknown

  constructor(source: StereoSource, sampleRate: number) {
    this.source = source
    void createStretch().then(engine => {
      this.clip = new Clip(engine, 2, sampleRate)
      this.scratch = new Float32Array(2 * this.clip.capacity)
      this.clip.seek(this.position)
    }).catch(error => { this.error = error })
  }

  set sourcePosition(frame: number) {
    this.position = frame
    this.clip?.seek(frame)
  }

  private read: Transfer = (input, start, count) => {
    const n = this.source.extract(this.scratch, count, start)
    for (let i = 0; i < n; i++) {
      input[0]![i] = this.scratch[2 * i]!
      input[1]![i] = this.scratch[2 * i + 1]!
    }
    input[0]!.fill(0, n, count)
    input[1]!.fill(0, n, count)
  }

  private write: Transfer = (output, start, count) => {
    for (let i = 0; i < count; i++) {
      this.target[2 * (start + i)] = output[0]![i]!
      this.target[2 * (start + i) + 1] = output[1]![i]!
    }
  }

  extract(target: Float32Array, frames: number): number {
    if (this.error) throw this.error
    if (!this.clip) {
      this.position += frames * this.tempo
      return 0
    }
    this.target = target
    this.clip.render(frames, this.tempo, this.pitch, this.read, this.write)
    return frames
  }
}
