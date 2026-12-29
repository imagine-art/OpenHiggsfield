// web/emscripten/main.cpp at 222093b4cc13ddb4d07c826bc3c1559326091731.
// timing.mjs exports the factory before the package registers its own worklet.
declare module 'signalsmith-stretch' {
  export interface Stretch {
    HEAP8: Int8Array
    _presetDefault(channels: number, sampleRate: number): void
    _setBuffers(channels: number, frames: number): number
    _inputLatency(): number
    _outputLatency(): number
    _setTransposeFactor(ratio: number, tonalityLimit: number): void
    _reset(): void
    _seek(inputFrames: number, speed: number): void
    _process(inputFrames: number, outputFrames: number): void
  }
  export default function createStretch(): Promise<Stretch>
}
