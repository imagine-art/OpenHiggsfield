// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { browserSpeech, inputFor, missing, providerById } from '@openhiggsfield/providers';
import { asset, creations, sources } from '@openhiggsfield/studio-core';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { sourceDialog } from '../../kit/studio.ts';
import { parse } from '../../kit/router.ts';
import AudioPage from './index.tsx';
import { cloneModel, multilingualModel, portraitModel, syncModel } from './voice-models.ts';

beforeEach(() => {
  URL.createObjectURL = vi.fn(() => 'blob:' + crypto.randomUUID());
  URL.revokeObjectURL = vi.fn();
});
afterEach(() => {
  cleanup();
  sources.set({});
  sourceDialog.set({ open: false, reason: '' });
  vi.restoreAllMocks();
});

const audio = { name: 'voice.wav', blob: new Blob(['sample'], { type: 'audio/wav' }) };
const send = async (m: typeof audio | { name?: string }) => 'file-' + m.name;
function page(slug: string) {
  const {path, query} = parse(slug);
  expect(path[0]).toBe('audio');
  return render(<AudioPage path={path.slice(1)} query={query}/>);
}
function drop(label: string, filename: string, type: string) {
  const el = screen.getByRole('button', { name: new RegExp("^" + label) }).closest('.slot');
  fireEvent.drop(el!, { dataTransfer: { files: [new File(['media'], filename, { type })] } });
}
function metadata(seconds: number) {
  const player = document.querySelector('audio')!;
  Object.defineProperty(player, 'duration', { configurable: true, value: seconds });
  fireEvent.loadedMetadata(player);
}

test('narrow adapters send the documented field names, numbers and files', async () => {
  expect(missing({ model: cloneModel, prompt: 'Hi' })).toMatch(/sound file/);
  expect(await inputFor({ model: cloneModel, prompt: '  Rain  ', audio, seed: 17,
    extras: { exaggeration: '0.25', temperature: '0.7', cfg: '0.5' } }, send))
    .toEqual({ text: 'Rain', audio_url: 'file-voice.wav', seed: 17, exaggeration: .25, temperature: .7, cfg: .5 });
  expect(await inputFor({ model: multilingualModel, prompt: 'Salut', audio,
    extras: { custom_audio_language: 'french', cfg_scale: '0' } }, send))
    .toEqual({ text: 'Salut', voice: 'file-voice.wav', custom_audio_language: 'french', cfg_scale: 0 });
  expect(await inputFor({ model: portraitModel, prompt: '', start: { ...audio, name: 'face.jpg' }, audio }, send))
    .toEqual({ image_url: 'file-face.jpg', audio_url: 'file-voice.wav' });
  expect(await inputFor({ model: syncModel, prompt: '', video: { ...audio, name: 'clip.mp4' }, audio,
    extras: { loop_mode: 'loop', guidance_scale: '1.35' } }, send))
    .toEqual({ video_url: 'file-clip.mp4', audio_url: 'file-voice.wav', loop_mode: 'loop', guidance_scale: 1.35 });
});

test('audition is cancellable and does not add a library entry', async () => {
  const provider = providerById(browserSpeech.provider)!;
  const before = creations.items.get().length;
  const render = vi.spyOn(provider, 'generate').mockImplementation((request, context) => {
    context.onStatus?.('Rendering the selected words');
    return new Promise((_, reject) => context.signal!.addEventListener('abort', () => reject(Error(request.prompt))));
  });
  page('text-to-speech');
  fireEvent.click(screen.getByText('Use example'));
  fireEvent.click(screen.getByText('Preview voice'));
  expect(render.mock.calls[0]![0].prompt).toContain('harbour');
  fireEvent.click(screen.getByText('Stop preview'));
  await screen.findByText('Preview stopped.');
  expect(creations.items.get().length).toBe(before);
});

test('saved sample is reused only after permission and paid approval, then two generated takes enter Library', async () => {
  const provider = providerById('fal')!;
  const generate = vi.spyOn(provider, 'generate').mockResolvedValue([{ kind: 'audio', blob: audio.blob }]);
  const approve = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValue(true);
  sources.set({ fal: { key: '', url: '', on: true, remember: false } });
  const view = page('voice-cloning');
  drop('Choose a voice sample', 'first.wav', 'audio/wav');
  metadata(9);
  fireEvent.change(screen.getByLabelText('Voice name'), { target: { value: 'Narrator' } });
  fireEvent.click(screen.getByRole('checkbox'));
  const save = screen.getByText('Save sample for reuse') as HTMLButtonElement;
  expect(save.disabled).toBe(true);
  metadata(11);
  fireEvent.click(save);
  await screen.findByText(/Voice sample saved/);
  view.unmount();
  page('voice-cloning');
  const choice = screen.getByText('Narrator') as HTMLOptionElement;
  fireEvent.change(screen.getByLabelText('Saved voices'), { target: { value: choice.value } });
  await screen.findByLabelText('Sample playback');
  metadata(11);
  fireEvent.click(screen.getByText('Use example'));
  fireEvent.change(screen.getByLabelText('Takes'), { target: { value: '2' } });
  const submit = screen.getByText('Generate 2 paid takes') as HTMLButtonElement;
  expect(submit.disabled).toBe(true);
  fireEvent.click(screen.getByRole('checkbox'));
  fireEvent.click(submit);
  expect(approve).toHaveBeenCalledOnce();
  expect(generate).not.toHaveBeenCalled();
  fireEvent.click(submit);
  await screen.findByText(/Saved 2 of 2 takes/);
  expect(generate).toHaveBeenCalledTimes(2);
  const made = creations.items.get().filter(c => c.from === 'audio/clone');
  expect(made).toHaveLength(2);
  expect(made[0]!.sourceIds).toEqual([choice.value]);
  expect((await asset(made[0]!.assetId))?.size).toBe(audio.blob.size);
});

test('lip sync keeps the selected recording across model changes and resets permission', async () => {
  const provider = providerById('fal')!;
  const generate = vi.spyOn(provider, 'generate').mockResolvedValue([{ kind: 'video', blob: new Blob(['clip'], { type: 'video/mp4' }) }]);
  vi.spyOn(window, 'confirm').mockReturnValue(true);
  sources.set({ fal: { key: '', url: '', on: true, remember: false } });
  page('lipsync-studio');
  drop('Choose a portrait', 'avatar.png', 'image/png');
  drop('Choose a recording', 'voice.wav', 'audio/wav');
  metadata(2);
  expect(screen.getByRole('alert').textContent).toContain('too short');
  metadata(5);
  fireEvent.click(screen.getByRole('checkbox', { name: /permission to animate/ }));
  fireEvent.click(screen.getByText('Video'));
  drop('Choose a video', 'clip.mp4', 'video/mp4');
  expect(screen.getByLabelText('Selected recording')).toBeTruthy();
  const submit = screen.getByText('Make paid clip') as HTMLButtonElement;
  expect(submit.disabled).toBe(true);
  fireEvent.click(screen.getByRole('checkbox', { name: /permission to animate/ }));
  await act(async () => { fireEvent.click(submit); });
  await waitFor(() => expect(generate).toHaveBeenCalledOnce());
  expect(generate.mock.calls[0]![0].model.id).toEqual(syncModel.id);
  expect(generate.mock.calls[0]![0].start).toBeUndefined();
  await screen.findByText('Edit latest clip');
});

test('disconnected sources open the exact setup and preserve media and text', () => {
  const clone = page('voice-cloning');
  fireEvent.change(screen.getByLabelText('Script'), {target: {value: 'Keep this draft'}});
  fireEvent.click(screen.getByText('Set up fal with your key'));
  expect(sourceDialog.get()).toMatchObject({ open:true, provider:'fal' });
  expect((screen.getByLabelText('Script') as HTMLTextAreaElement).value).toBe('Keep this draft');
  expect((screen.getByText('Generate paid take') as HTMLButtonElement).disabled).toBe(true);
  clone.unmount();
  const sync = page('lipsync-studio');
  fireEvent.click(screen.getByText('Set up ComfyUI on this computer'));
  expect(sourceDialog.get()).toMatchObject({ open:true, provider:'comfyui' });
  fireEvent.click(screen.getByText('Video'));
  fireEvent.click(screen.getByText('Set up fal with your key'));
  expect(sourceDialog.get()).toMatchObject({ open:true, provider:'fal' });
  sync.unmount();
  page('audio/translate');
  fireEvent.click(screen.getByText('Paid translation'));
  fireEvent.click(screen.getByText('Set up ElevenLabs with your key'));
  expect(sourceDialog.get()).toMatchObject({ open:true, provider:'elevenlabs' });
});
