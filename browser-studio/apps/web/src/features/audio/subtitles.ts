import { writeCaptions } from '@openhiggsfield/studio-core';
import { checked, type Line } from './translate-track.ts';

export type SubtitleWords = 'original' | 'translation' | 'both';

export function subtitles(lines: Line[], seconds: number, words: SubtitleWords, format: 'srt' | 'vtt') {
  if (words !== 'translation') checked(lines, seconds, 'source');
  if (words !== 'original') checked(lines, seconds);
  const cues = lines.map(({ id, start, length, source, text }) => ({
    id, start, length,
    text: words === 'original' ? source : words === 'translation' ? text : source.trim() + '\n' + text.trim(),
  }));
  return new Blob([writeCaptions(cues, format)], { type: format === 'vtt' ? 'text/vtt' : 'application/x-subrip' });
}
