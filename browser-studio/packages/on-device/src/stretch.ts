/**
 * Plays sound faster or slower without changing its pitch. Short overlapping pieces are copied from the source,
 * each taken from nearby where its waves line up best with the piece before (WSOLA).
 */
export async function stretch(channels: Float32Array[], rate: number, speed: number, length: number, signal?: AbortSignal) {
  const half = Math.round(rate * 0.02); const size = half * 2; const reach = Math.round(rate * 0.01);
  // Waves are compared at about 12 kHz, which is plenty to line up a voice or music.
  const step = Math.max(1, Math.round(rate / 12000));
  const total = channels[0]?.length ?? 0;
  const mono = new Float32Array(total);
  for (const channel of channels) for (let i = 0; i < total; i++) mono[i]! += channel[i]!;
  const fade = Float32Array.from({ length: size }, (_, i) => 0.5 - 0.5 * Math.cos(Math.PI * i / half));
  const out = channels.map(() => new Float32Array(length));
  /** How well a piece at `at` continues from `next`, whatever their loudness. */
  const match = (at: number, next: number, by: number) => {
    let sum = 0, power = 1e-9;
    for (let i = 0; i < half; i += by) { const v = mono[at + i] ?? 0; sum += v * (mono[next + i] ?? 0); power += v * v; }
    return sum / Math.sqrt(power);
  };
  let before = 0;
  for (let piece = 0; piece * half < length + half; piece++) {
    if (piece % 500 === 0) { signal?.throwIfAborted(); await new Promise(done => setTimeout(done)); }
    // The first piece only fades out, so the sound begins at full level and at the right place.
    const start = (piece - 1) * half; const ideal = piece ? Math.round(start * speed) : -half;
    let at = ideal;
    if (piece > 1) {
      const next = before + half; let best = -Infinity;
      const search = (from: number, to: number, by: number, coarse: number) => {
        for (let n = from; n <= to; n += by) { const score = match(n, next, coarse); if (score > best) { best = score; at = n; } }
      };
      search(ideal - reach, ideal + reach, step, step);
      const near = at; best = -Infinity;
      search(near - step, near + step, 1, step);
    }
    before = at;
    for (const [c, channel] of channels.entries()) {
      const target = out[c]!;
      for (let i = Math.max(0, -start); i < size && start + i < length; i++) target[start + i]! += (channel[at + i] ?? 0) * fade[i]!;
    }
  }
  return out;
}
