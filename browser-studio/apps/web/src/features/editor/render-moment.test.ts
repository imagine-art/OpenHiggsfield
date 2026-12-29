import 'fake-indexeddb/auto';
import { afterEach, expect, it, vi } from 'vitest';
import {
  addClip, asset, exportEditBundle, keep, momentClip, newEdit, readEditBundle, renderedMoment, trimMoment,
} from '@openhiggsfield/studio-core';
import { inputFor, missing } from '@openhiggsfield/providers';
import { drawFrame, Pictures } from '../../kit/edit-renderer/film.ts';
import { detectSplits, momentModel, rangeIssue, renderPlan, type RangeDraft } from './render-moment.ts';

const d: RangeDraft = {
  mode: 'edit', start: 535, end: 540, provider: 'comfyui', prompt: 'Rain on the square', move: 'arc-left', strength: 75,
};
const source = { assetId: 'source', kind: 'video' as const, name: 'Town square', full: 600, length: 600 };
const render = { assetId: 'result', label: 'Replacement', full: 5, from: 0, box: { left: .2, top: .3, width: .5, height: .6 } };
afterEach(() => vi.restoreAllMocks());

it('uses native Wan frame groups, keeps the last selected frame and validates model bounds', () => {
  expect(renderPlan(d, '16:9')).toEqual({ width: 512, height: 288, frames: 81, fps: 16, seconds: 81 / 16 });
  expect(renderPlan({ ...d, end: 536.1 }, '9:16').frames).toEqual(21);
  expect(rangeIssue(d, 600)).toEqual('');
  expect(rangeIssue({ ...d, end: 540.01 }, 600)).toMatch(/5 seconds/);
  expect(rangeIssue({ ...d, mode: 'replace' }, 600)).toMatch(/picture/);
  expect(momentModel('comfyui').slots.video?.required).toBe(true);
  expect(momentModel('comfyui').slots.references?.max).toBe(1);
});
it('uses the paid edit endpoint with only the marked section and replacement image slots', async () => {
  const cloud = { ...d, provider: 'fal' as const };
  expect(rangeIssue({ ...cloud, end: 537 }, 600)).toMatch(/3 to 10/);
  expect(renderPlan(cloud, '21:9')).toMatchObject({ width: 1680, height: 720, fps: 24 });
  const model = momentModel('fal');
  expect(model.id).toBe('fal-ai/kling-video/o1/standard/video-to-video/edit');
  const request = { model, prompt: 'Use @Image1', video: { blob: new Blob(), name: 'selection' }, references: [{ blob: new Blob(), name: 'replacement' }] };
  expect(missing(request)).toBe('');
  expect(await inputFor(request, async f => f.name!)).toEqual({ video_url: 'selection', image_urls: ['replacement'], prompt: 'Use @Image1' });
});
it('splits only the visible part of the selected file, preserving source and sound timing', () => {
  const edit = addClip(addClip(newEdit(), source), { ...source, kind: 'audio' });
  const clip = edit.clips[0]!;
  clip.from = 20; clip.length = 580;
  const split = detectSplits(edit, clip, [3.25, 15, 569.5]);
  expect(split.clips.map(c => c.from)).toEqual([20, 23.25, 35, 589.5]);
  expect(split.clips.map(c => c.length)).toEqual([3.25, 11.75, 554.5, 10.5]);
  expect(split.sounds).toEqual(edit.sounds);
  expect(edit.clips).toHaveLength(1);
});
it('trims a rendered layer against the existing source frames and never exposes its audio', () => {
  const m = renderedMoment(535, 5, render);
  const head = trimMoment(m, 'start', 536.25, 600);
  expect(momentClip(head)).toMatchObject({ volume: 0, start: 536.25, length: 3.75, from: 1.25 });
  expect(trimMoment(head, 'end', 600, 600).length).toBe(3.75);
  expect(trimMoment(head, 'start', 0, 600)).toEqual(m);
  expect(() => renderedMoment(535, 5.1, render)).toThrow(/shorter/);
});
it('saves the full source and patch once, remaps both IDs and preserves the crop across a remix', async () => {
  const file = (s: string) => new Blob([s], { type: 'video/mp4' });
  const edit = addClip(newEdit(), { ...source, assetId: await keep(file('original')) });
  const m = renderedMoment(535, 5, { ...render, assetId: await keep(file('patch')) });
  edit.moments = [m, { ...m, id: 'second', start: 540 }];
  const bundle = await exportEditBundle(edit);
  expect(await bundle.text()).not.toContain(m.render!.assetId);
  const review = await readEditBundle(bundle);
  expect(review.files).toBe(2);
  const copy = await review.importCopy();
  const result = copy.moments![0]!.render!;
  expect(result.assetId).not.toEqual(m.render!.assetId);
  expect(result.box).toEqual(render.box);
  expect(copy.moments![1]!.render!.assetId).toBe(result.assetId);
  expect(await (await asset(result.assetId))!.text()).toBe('patch');
  expect(await (await asset(copy.clips[0]!.assetId))!.text()).toBe('original');
});
it('composites the marked area only on [start,end) and never in Original view', async () => {
  const edit = addClip(newEdit(), source);
  edit.moments = [renderedMoment(535, 5, render)];
  const film = new Pictures();
  const base = { videoWidth: 160, videoHeight: 90 };
  const patch = { ...base };
  vi.spyOn(film, 'video').mockImplementation(async c => (c.assetId === 'source' ? base : patch) as HTMLVideoElement);
  const g = { canvas: { width: 160, height: 90 }, fillRect() {}, save() {}, restore() {}, drawImage: vi.fn(), beginPath() {}, rect: vi.fn(), clip() {} };
  const canvas = { ...g.canvas, getContext: () => g } as unknown as HTMLCanvasElement;
  for (const at of [534.99, 535, 538, 540]) await drawFrame(canvas, edit, at, film, false);
  await drawFrame(canvas, edit, 536, film, false, true);
  expect(g.drawImage.mock.calls.map(args => args[0])).toEqual([base, base, patch, base, patch, base, base]);
  expect(g.rect).toHaveBeenCalledTimes(2);
  expect(g.rect).toHaveBeenCalledWith(32, 27, 80, 54);
});
