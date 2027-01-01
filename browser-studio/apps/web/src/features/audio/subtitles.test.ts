import { expect, it } from 'vitest';
import { subtitles } from './subtitles.ts';
import type { Line } from './translate-track.ts';

const line: Line = { id: 'a', start: 0.375, length: 1.5, source: '  雨 & 風 ', text: 'Rain < wind', speaker: 0 };

it('keeps the edited times and puts both languages in one cue', async () => {
  const srt = subtitles([line], 3, 'both', 'srt');
  expect(srt.type).toBe('application/x-subrip');
  expect(await srt.text()).toBe('1\n00:00:00,375 --> 00:00:01,875\n雨 & 風\nRain < wind\n');
  const vtt = subtitles([line], 3, 'both', 'vtt');
  expect(vtt.type).toBe('text/vtt');
  expect(await vtt.text()).toBe('WEBVTT\n\n00:00:00.375 --> 00:00:01.875\n雨 &amp; 風\nRain &lt; wind\n');
});

it('checks only the requested languages and rejects invalid timing', async () => {
  const original = { ...line, text: '' };
  const translation = { ...line, source: ' ' };
  expect(await subtitles([original], 3, 'original', 'srt').text()).toContain('雨 & 風');
  expect(await subtitles([translation], 3, 'translation', 'srt').text()).toContain('Rain < wind');
  expect(() => subtitles([original], 3, 'both', 'srt')).toThrow('Line 1');
  expect(() => subtitles([translation], 3, 'both', 'vtt')).toThrow('Line 1');
  expect(() => subtitles([line], 1, 'original', 'vtt')).toThrow('inside the video');
});
