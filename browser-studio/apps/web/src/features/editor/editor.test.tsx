// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { addClip, edits, keep, newEdit, setTransition, type TransitionKind } from '@openhiggsfield/studio-core';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { drawFrame, mixSound, Pictures } from '../../kit/edit-renderer/film.ts';
import Editor from './index.tsx';

const picture = { name: 'Picture', assetId: '', kind: 'image' as const, full: 4, length: 4 };
const pair = () => addClip(addClip(newEdit(), picture), picture);
function surface() {
  return { canvas: { width: 1280, height: 720 }, save: vi.fn(), restore: vi.fn(), translate: vi.fn(), scale: vi.fn(), drawImage: vi.fn(), fillRect: vi.fn(), fillText: vi.fn(), strokeText: vi.fn(), measureText: () => ({ width: 20 }), beginPath: vi.fn(), rect: vi.fn(), clip: vi.fn(), globalAlpha: 1, filter: 'none' };
}
let g: ReturnType<typeof surface>;
beforeEach(() => {
  edits.ready.set(true);
  g = surface(); const layer = surface();
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (this: HTMLCanvasElement) { return (this.width === 1280 && this.dataset.main ? g : layer) as unknown as CanvasRenderingContext2D; });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

test('a broken clip stops export before a blank replacement frame is written', async () => {
  const pictures = new Pictures();
  pictures.exporting = true;
  const canvas = document.createElement('canvas');
  const lost = addClip(newEdit(), { ...picture, assetId: 'asset_missing', name: 'Dunes' });
  await expect(drawFrame(canvas, lost, 0, pictures, true)).rejects.toThrow('Dunes');
  const missingVideo = addClip(newEdit(), { ...picture, kind: 'video', assetId: 'asset_gone', name: 'Sailboat' });
  await expect(drawFrame(canvas, missingVideo, 0, pictures, true)).rejects.toThrow('Sailboat');
  pictures.dispose();
});

test.each<TransitionKind>(['fade', 'black', 'left', 'right', 'up', 'down', 'slide', 'push', 'zoom', 'blur'])('draws %s and burns captions only inside the cue', async (kind) => {
  const e = setTransition(pair(), 0, kind, 1); e.captions = [{ id: 'a', start: 3.5, length: 0.5, text: 'Hello' }];
  const canvas = document.createElement('canvas'); canvas.width = 1280; canvas.dataset.main = 'true';
  const pictures = new Pictures(); const image = vi.spyOn(pictures, 'image').mockResolvedValue({ width: 640, height: 360 } as ImageBitmap);
  await drawFrame(canvas, e, 3.5, pictures, true);
  expect(image.mock.calls.map(([c]) => c.id)).toEqual(e.clips.map((c) => c.id)); expect(g.fillText).toHaveBeenCalledOnce();
  if (kind === 'fade') expect(g.globalAlpha).toBe(0.5);
  if (kind === 'black') expect(g.globalAlpha).toBe(1);
  if (kind === 'left') expect(g.rect).toHaveBeenCalledWith(640, 0, 640, 720);
  if (kind === 'push') expect(g.translate).toHaveBeenCalledWith(-640, 0);
  if (kind === 'zoom') expect(g.scale).toHaveBeenCalledWith(1.2, 1.2);
  await drawFrame(canvas, e, 4, pictures, false);
  expect(image).toHaveBeenCalledTimes(3); expect(g.fillText).toHaveBeenCalledOnce();
});
test('mixes trimmed video with matching ramps in mono and stereo', async () => {
  const assetId = await keep(new Blob()); const video = { ...picture, assetId, kind: 'video' as const };
  const e = setTransition(addClip(addClip(newEdit(), video), video), 0, 'fade', 1);
  const ramps = vi.fn(); const starts = vi.fn(); const contexts = vi.fn();
  vi.stubGlobal('OfflineAudioContext', class {
    constructor(...args: number[]) { contexts(...args); }
    decodeAudioData = async () => ({ duration: 4 });
    createBufferSource = () => ({ start: starts, connect: () => ({ connect() {} }) });
    createGain = () => ({ gain: { setValueAtTime() {}, linearRampToValueAtTime: ramps } });
    startRendering = async () => ({});
  });
  await mixSound(e, 7, true); await mixSound(e, 7);
  expect(contexts.mock.calls).toEqual([[1, 112000, 16000], [2, 336000, 48000]]);
  expect(starts.mock.calls.slice(0, 2)).toEqual([[0, 0, 4], [3, 0, 4]]);
  expect(ramps.mock.calls).toEqual([[0, 4], [1, 4], [0, 4], [1, 4]]);
});
test('edits a legacy timeline with keyboard controls, including undo and caption deletion', async () => {
  const e = pair(); await edits.save(e);
  render(<Editor path={[e.id]} query={new URLSearchParams()} />);
  const join = await screen.findByLabelText('Transition 1 · Cut', {}, { timeout: 4000 });
  expect(fireEvent.keyDown(join, { key: ' ' })).toBe(true);
  fireEvent.click(join);
  fireEvent.change(screen.getByLabelText('Transition'), { target: { value: 'push' } });
  fireEvent.change(screen.getByLabelText('Overlap'), { target: { value: '1' } });
  expect(edits.find(e.id)!.clips[1]!.start).toBe(3);
  fireEvent.click(screen.getByText('Done'));
  fireEvent.click(screen.getByLabelText('Add caption'));
  fireEvent.change(screen.getByLabelText('Caption text'), { target: { value: 'A word' } });
  const start = screen.getByLabelText('Start (s)'); fireEvent.change(start, { target: { value: '3.05' } }); fireEvent.keyDown(start, { key: 'Enter' }); fireEvent.blur(start);
  expect(edits.find(e.id)!.captions?.[0]).toMatchObject({ text: 'A word', start: 3.05, length: 2.45 });
  const cue = screen.getByRole('button', { name: 'A word' }); fireEvent.keyDown(cue, { key: 'Delete' });
  expect(edits.find(e.id)!.captions).toEqual([]); fireEvent.click(screen.getByLabelText('Undo'));
  expect(edits.find(e.id)!.captions?.[0]?.text).toBe('A word'); expect(edits.find(e.id)!.titles).toEqual([]);
});

test('preview follows both source offsets and fades both video players', async () => {
  const e = setTransition(pair(), 0, 'push', 2);
  const players = e.clips.map((c, i) => {
    c.kind = 'video'; c.from = i + 1; c.full = 8;
    return { currentTime: 0, volume: 1, paused: true, play: vi.fn(async () => {}) };
  });
  const pictures = new Pictures();
  vi.spyOn(pictures, 'video').mockImplementation(async (c) => players[e.clips.indexOf(c)] as unknown as HTMLVideoElement);
  pictures.play(e, 2.5); await Promise.resolve();
  expect(players.map((v) => [v.currentTime, v.volume])).toEqual([[3.5, 0.75], [2.5, 0.25]]);
  for (const player of players) expect(player.play).toHaveBeenCalledOnce();
});

test('turns the edit mix into editable caption lines and preserves titles', async () => {
  const local = await import('@openhiggsfield/on-device');
  const transcribe = vi.spyOn(local, 'transcribe').mockResolvedValue([{ start: 0.7, length: 1.2, text: 'Hello' }]);
  const samples = new Float32Array([0.02, -0.2, 0.06]);
  vi.stubGlobal('OfflineAudioContext', class {
    decodeAudioData = async () => ({ duration: 4 });
    createBufferSource = () => ({ start() {}, connect: () => ({ connect() {} }) });
    createGain = () => ({ gain: { setValueAtTime() {} } });
    startRendering = async () => ({ getChannelData: () => samples });
  });
  const e = addClip(pair(), { ...picture, kind: 'audio', assetId: await keep(new Blob()) });
  e.titles = [{ id: 'title', start: 0, length: 2, text: 'Credits' }]; await edits.save(e);
  render(<Editor path={[e.id]} query={new URLSearchParams()} />);
  fireEvent.click(await screen.findByText('Transcribe English', {}, { timeout: 4000 }));
  expect(await screen.findByDisplayValue('Hello')).toBeTruthy();
  expect(transcribe).toHaveBeenCalledWith(samples, expect.any(Function));
  expect(edits.find(e.id)?.captions?.[0]).toMatchObject({ start: 0.7, length: 1.2, text: 'Hello' });
  expect(edits.find(e.id)?.titles).toEqual(e.titles);
});

test('a blocked playback request reports an actionable error and replaced sources use a fresh player', async () => {
  const pictures = new Pictures();
  const clip = { ...picture, kind: 'video' as const, assetId: 'first' };
  const edit = addClip(newEdit(), clip);
  const first = edit.clips[0]!;
  expect(pictures.video(first)).not.toBe(pictures.video({...first, assetId:'replacement'}));
  const blocked = { currentTime:0, paused:true, play:vi.fn().mockRejectedValue(new DOMException('blocked','NotAllowedError')) };
  vi.spyOn(pictures, 'video').mockResolvedValue(blocked as unknown as HTMLVideoElement);
  const fail = vi.fn();
  pictures.play(edit, 0, false, fail);
  await vi.waitFor(() => expect(fail).toHaveBeenCalledWith(expect.stringContaining('Allow sound')));
  pictures.dispose();
});

test('an unreadable recording is never exported as silent without an explicit mute', async () => {
  const assetId = await keep(new Blob(['bad recording']));
  const edit = addClip(newEdit(), {...picture, name:'Narration', assetId, kind:'audio'});
  vi.stubGlobal('OfflineAudioContext', class {
    decodeAudioData = async () => { throw Error('unreadable'); };
  });
  await expect(mixSound(edit, 4)).rejects.toThrow('Narration');
  edit.sounds[0]!.volume = 0;
  expect(await mixSound(edit, 4)).toBeNull();
});
