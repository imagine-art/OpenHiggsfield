import { MOVES } from '@openhiggsfield/catalog';
import type { StoryDraft } from './draft.ts';
import { picture } from '../../kit/media.ts';
import { seconds } from './beat-cuts.tsx';

const WIDTH = 1440, MARGIN = 36, GAP = 24, HEADER = 104, CARD_W = (WIDTH - 2 * MARGIN - GAP) / 2, CARD_H = 520;

export function sheetLayout(count: number) {
  if (!Number.isInteger(count) || count < 1 || count > 8) throw new Error('A contact sheet needs one to eight shots.');
  return { width: WIDTH, height: HEADER + Math.ceil(count / 2) * CARD_H + (Math.ceil(count / 2) - 1) * GAP + MARGIN,
    cards: Array.from({length: count}, (_, i) => ({x: MARGIN + (i % 2) * (CARD_W + GAP), y: HEADER + Math.floor(i / 2) * (CARD_H + GAP)})) };
}

export function contain(width: number, height: number, boxWidth: number, boxHeight: number) {
  if (!(width > 0 && height > 0 && boxWidth > 0 && boxHeight > 0)) throw Error('Invalid picture dimensions.');
  const scale = Math.min(boxWidth / width, boxHeight / height);
  const w = width * scale, h = height * scale;
  return { x: (boxWidth - w) / 2, y: (boxHeight - h) / 2, width: w, height: h };
}

/** Wrap in available width, including scripts without spaces and very long words. */
export function lines(text: string, measure: (value: string) => number, width: number, limit: number): string[] {
  const output: string[] = [];
  let current = '';
  const glyphs = Array.from(new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(text.replace(/\s+/gu, ' ').trim()), s => s.segment);
  for (let i = 0; i < glyphs.length; i++) {
    const glyph = glyphs[i]!;
    if (current && measure(current + glyph) > width) {
      const boundary = current.lastIndexOf(' ');
      if (boundary > 0) {
        output.push(current.slice(0, boundary));
        current = current.slice(boundary + 1) + glyph;
      } else {
        output.push(current);
        current = glyph;
      }
      if (output.length === limit) {
        let last = output.at(-1)!;
        const parts = Array.from(new Intl.Segmenter(undefined, {granularity: 'grapheme'}).segment(last), s => s.segment);
        while (parts.length && measure(parts.join('') + '…') > width) parts.pop();
        last = parts.join('').trimEnd() + '…';
        output[limit - 1] = last;
        return output;
      }
    } else current += glyph;
  }
  if (current) output.push(current);
  return output;
}

export async function contactSheet(board: Pick<StoryDraft, 'title' | 'aspect' | 'shots' | 'images'>): Promise<Blob> {
  const layout = sheetLayout(board.shots.length);
  const canvas = document.createElement('canvas');
  canvas.width = layout.width;
  canvas.height = layout.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw Error('Could not create the contact sheet.');
  const label = (text: string, x: number, y: number, size: number, width: number, maxLines: number, color = '#17212a') => {
    ctx.fillStyle = color;
    ctx.font = `${size}px sans-serif`;
    ctx.textBaseline = 'top';
    lines(text, value => ctx.measureText(value).width, width, maxLines).forEach((line, i) => ctx.fillText(line, x, y + i * (size + 5)));
  };
  ctx.fillStyle = '#eef0f2';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  label(board.title.trim() || 'Storyboard', MARGIN, 24, 30, WIDTH - MARGIN * 2, 1);
  label(`${board.shots.length} shots · ${seconds(board.shots.reduce((total, shot) => total + shot.durationSec, 0))}s · ${board.aspect}`, MARGIN, 63, 20, WIDTH - MARGIN * 2, 1);
  for (const [i, shot] of board.shots.entries()) {
    const {x, y} = layout.cards[i]!;
    const inset = 18, inner = CARD_W - 2 * inset, imageH = 320;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(x, y, CARD_W, CARD_H);
    ctx.fillStyle = '#dce1e5';
    ctx.fillRect(x + inset, y + inset, inner, imageH);
    const still = board.images[shot.id];
    if (still) {
      const bitmap = await picture(still.blob);
      try {
        const fitted = contain(bitmap.width, bitmap.height, inner, imageH);
        ctx.drawImage(bitmap, x + inset + fitted.x, y + inset + fitted.y, fitted.width, fitted.height);
      } finally { bitmap.close(); }
    } else label('No still assigned', x + inset + 16, y + inset + 16, 21, inner - 32, 1, '#4b5563');
    const move = MOVES.find(m => m.id === shot.move)?.name ?? shot.move;
    label(`${String(i + 1).padStart(2, '0')}. ${shot.title.trim() || 'Untitled shot'}`, x + inset, y + 351, 24, inner, 1);
    label(`${shot.framing} · ${move} · ${shot.durationSec}s`, x + inset, y + 386, 20, inner, 1, '#4b5563');
    label(shot.action.trim() || 'No action described', x + inset, y + 423, 20, inner, 3);
  }
  return new Promise((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(Error('PNG encoding failed.')), 'image/png'));
}
