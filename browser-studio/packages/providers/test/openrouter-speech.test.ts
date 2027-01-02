import { describe, expect, it, vi } from 'vitest';
import type { ProviderContext } from '@openhiggsfield/contracts';
import { providerById } from '../src/index.ts';
import { readSpeechModel } from '../src/adapters/openrouter.ts';

const samples = new Uint8Array([1, 0, 2, 0]);
async function speak(id: string, formats?: string[]) {
  const sent: any[] = [];
  const fetch = vi.fn(async (_url: string, init: RequestInit) => { sent.push(JSON.parse(String(init.body))); return new Response(samples); });
  const model = readSpeechModel({ id, name: 'Maker: Voice', output_modalities: [{ type: 'speech', supported_parameters: {
    voice: { type: 'enum', values: ['one'] }, ...(formats ? { response_format: { type: 'enum', values: formats } } : {}),
  } }] });
  const [result] = await providerById('openrouter')!.generate({ model, prompt: 'Hello' }, { key: 'test-key', url: '', pause: 0, fetch } as unknown as ProviderContext);
  return { asked: sent[0].response_format, type: result!.blob.type, bytes: new Uint8Array(await result!.blob.arrayBuffer()) };
}

describe('OpenRouter speech files', () => {
  it.each([[['mp3', 'pcm', 'wav']], [undefined]])('asks for an MP3 where the model makes one', async (formats) => {
    expect(await speak('elevenlabs/eleven-v4', formats)).toEqual({ asked: 'mp3', type: 'audio/mpeg', bytes: samples });
  });
  it('asks Gemini for a WAV, because it refuses MP3', async () => {
    expect(await speak('google/gemini-3.8-flash-tts', ['pcm', 'wav'])).toEqual({ asked: 'wav', type: 'audio/wav', bytes: samples });
  });
  it.each([['heygen/heygen-voice-1', 44100], ['maker/other', 24000]])('makes the raw samples of %s playable', async (id, rate) => {
    const { asked, type, bytes } = await speak(id, ['pcm']);
    expect([asked, type]).toEqual(['pcm', 'audio/wav']);
    const view = new DataView(bytes.buffer); const text = (at: number) => String.fromCharCode(...bytes.slice(at, at + 4));
    expect([text(0), text(8), text(12), text(36)]).toEqual(['RIFF', 'WAVE', 'fmt ', 'data']);
    expect([view.getUint32(4, true), view.getUint32(40, true)]).toEqual([bytes.length - 8, samples.length]);
    expect([view.getUint16(22, true), view.getUint32(24, true), view.getUint32(28, true), view.getUint16(34, true)]).toEqual([1, rate, rate * 2, 16]);
    expect(bytes.slice(44)).toEqual(samples);
  });
});
