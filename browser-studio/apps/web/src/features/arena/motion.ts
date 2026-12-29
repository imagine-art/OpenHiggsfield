import type { Provider } from '@openhiggsfield/contracts';
import { contextOf, isOn } from '../../kit/studio.ts';

// Only the declared attributes are passed to Konva. Never evaluate text from
// a model, import resources, or deserialize arbitrary nodes from its reply.
export const instructions = `Write a five-second original animated short as JSON for a 960 by 540 stage.
Reply with only {"background":"#152341","layers":[{"kind":"circle","color":"#FF5522","size":45,"from":[0,150],"to":[800,320],"turn":180,"start":0,"end":5}]}.
Use your own design and a rich composition of up to 50 layers. Allowed kinds are circle, square, star, triangle, text. For text set "text" under 90 characters. Six-digit hex colors only. Sizes in pixels, centers measured from top left, turn in degrees. Each layer moves between two positions over its start/end seconds, holding still outside the interval. Use foreground and background depth. No URLs or scripts.`;
const validHex = (x: unknown): x is string => typeof x === 'string' && /^#[\da-f]{6}$/i.test(x);
const validPoint = (x: unknown): x is [number, number] => Array.isArray(x) && x.length === 2 && x.every(n => Number.isFinite(n) && Math.abs(n) <= 2000);
const invalid = () => Error('A model sent an unreadable animation. Try a simpler idea or a different model.');
export function parseFilm(source: string) {
  if (typeof source !== 'string' || source.length > 48_000) throw invalid();
  let data;
  try { data = JSON.parse(source.trim().replace(/^```(?:json)?/i, '').replace(/```$/, '')); } catch { throw invalid(); }
  if (!validHex(data?.background) || !Array.isArray(data.layers) || !data.layers.length || data.layers.length > 50) throw invalid();
  const layers = data.layers.map((layer: Record<string, unknown>) => {
    if (!layer || !validPoint(layer.from) || !validPoint(layer.to) || !validHex(layer.color) ||
        typeof layer.kind !== 'string' || !['circle','square','star','triangle','text'].includes(layer.kind) ||
        typeof layer.size !== 'number' || !(layer.size > 0 && layer.size <= 2000)) throw invalid();
    const { start = 0, end = 5, turn = 0, text = '' } = layer;
    if (typeof start !== 'number' || typeof end !== 'number' || !(0 <= start && start < end && end <= 5) ||
        typeof turn !== 'number' || Math.abs(turn) > 3600 || typeof text !== 'string' || text.length > 90 || (layer.kind === 'text' && !text.trim())) throw invalid();
    return { kind: layer.kind, color: layer.color, size: layer.size, from: layer.from, to: layer.to, text, start, end, turn };
  });
  return { background: String(data.background), layers: layers as {
    kind: string; color: string; size: number; from: [number, number]; to: [number, number]; text: string; start: number; end: number; turn: number;
  }[] };
}
export async function renderFilm(film: ReturnType<typeof parseFilm>, signal: AbortSignal, progress: (n: number) => void) {
  const [{ default: Konva }, { writeMovie }] = await Promise.all([import('konva'), import('@openhiggsfield/on-device')]);
  signal.throwIfAborted();
  const stage = new Konva.Stage({ container: document.createElement('div'), width: 960, height: 540 });
  try {
    const layer = new Konva.Layer({ listening: false });
    stage.add(layer);
    layer.getCanvas().setPixelRatio(1);
    layer.add(new Konva.Rect({ width: 960, height: 540, fill: film.background }));
    const sprites = film.layers.map(({ kind, color: fill, size, text }) => {
      const radius = size / 2;
      const sprite = kind === 'circle' ? new Konva.Circle({ radius, fill }) :
        kind === 'square' ? new Konva.Rect({ width: size, height: size, offsetX: radius, offsetY: radius, fill }) :
        kind === 'triangle' ? new Konva.RegularPolygon({ radius, sides: 3, fill }) :
        kind === 'star' ? new Konva.Star({ numPoints: 5, innerRadius: radius / 2, outerRadius: radius, fill }) :
        new Konva.Text({ text, fontSize: size, width: 960, align: 'center', offsetX: 480, offsetY: radius, fill, fontStyle: 'bold' });
      layer.add(sprite);
      return sprite;
    });
    const canvas = document.createElement('canvas');
    canvas.width = 960;
    canvas.height = 540;
    const context = canvas.getContext('2d')!;
    return await writeMovie({ canvas, seconds: 5, fps: 24, signal, onProgress: progress, draw(t) {
      film.layers.forEach(({ from, to, start, end, turn }, i) => {
        const u = Math.max(0, Math.min(1, (5 * t - start) / (end - start)));
        const phase = u * u * (3 - 2 * u);
        sprites[i]!.position({ x: from[0] + phase * (to[0] - from[0]), y: from[1] + phase * (to[1] - from[1]) });
        sprites[i]!.rotation(phase * turn);
      });
      layer.draw();
      context.drawImage(layer.getNativeCanvasElement(), 0, 0);
    } });
  } finally { stage.destroy(); }
}

export async function direct(provider: Provider, model: string, brief: string, signal: AbortSignal, progress: (n: number) => void) {
  if (!isOn(provider.id) || !provider.chat) throw Error('Connect your text model in Sources and try again.');
  const reply = await provider.chat([{ role: 'system', content: instructions }, { role: 'user', content: brief }], [], model,
    { ...contextOf(provider.id), signal });
  signal.throwIfAborted();
  const film = parseFilm(reply.content);
  return { script: JSON.stringify(film, null, 2), blob: await renderFilm(film, signal, progress) };
}
