import { afterEach, describe, expect, it, vi } from 'vitest';
import { speak } from '../src/voice/client.ts';
import { normalize, readDictionary, sentences } from '../src/voice/english.ts';
import { kokoro, voices } from '../src/voice/files.ts';
import { speakLine, speakPhrases, tokens, wave } from '../src/voice/kokoro.ts';
import { fetchVerified } from '../src/vendor/massless/model-runtime.js';

const words = readDictionary(`hello HH AH0 L OW1
hello(2) HH EH0 L OW1
world W ER1 L D
don't D OW1 N T
camera K AE1 M ER0 AH0 # noun
film F IH1 L M
church CH ER1 CH
judge JH AH1 JH
sound S AW1 N D
toy T OY1
green G R IY1 N
tonight T AH0 N AY1 T
tomorrow T AH0 M AA1 R OW2`);

describe('English speech', () => {
  it.each([
    ['Dr. Green & Mr. Grey', 'doctor Green and mister Grey'],
    ['e.g. 2 films, i.e. 2.', 'for example two films, that is two.'],
    ['3:05 p.m. Tomorrow', 'three oh five PM. Tomorrow'],
    ['at 7:00', "at seven o'clock"],
    ['U.S.A. today', 'USA today'],
    ['1,002,015', 'one million two thousand fifteen'],
    ['9,000,000,000,000', 'nine trillion'],
    ['-13.04% + 0', 'minus thirteen point zero four percent plus zero'],
    ['$1.01 and $23.50', 'one dollar and one cent and twenty three dollars and fifty cents'],
    ['1st 2nd 3rd 8th 12th 20th 101st', 'first second third eighth twelfth twentieth one hundred first'],
    ['007 1234567890123456', 'zero zero seven one two three four five six seven eight nine zero one two three four five six'],
    ['Café — don’t', "Cafe, don't"],
    ['COVID-19, F-16 and mid-2024', 'COVID nineteen, F sixteen and mid two thousand twenty four'],
    ['from -5 to -$2', 'from minus five to minus two dollars'],
    ['$3 million, $1.5 Billion and $20 each', 'three million dollars, one point five Billion dollars and twenty dollars each'],
    ['$5M, $20k and $1.5bn', 'five million dollars, twenty thousand dollars and one point five billion dollars'],
    ['Only $1m. Was $3B', 'Only one million dollars. Was three billion dollars'],
    ['$5 more for a 10m cable', 'five dollars more for a ten m cable'],
    ['9:00am, 12:30 pm, 7:05 p.m. or 10AM', 'nine AM, twelve thirty PM, seven oh five PM or ten AM'],
    ['the 1990s, 1920’s, 1900s, 2000s and 2010s', 'the nineteen nineties, nineteen twenties, nineteen hundreds, two thousands and twenty tens'],
  ])('normalizes %s', (text, expected) => expect(normalize(text)).toBe(expected));

  it('uses the first pronunciation, stress, rhotic vowels, single-token affricates and diphthongs', () => {
    expect(sentences('Hello, world! Camera. Church judge, sound toy green? Tonight… Tomorrow.', words))
      .toEqual(['həlˈO, wˈɜɹld!', 'kˈæməɹə.', 'ʧˈɜɹʧ ʤˈʌʤ, sˈWnd tˈY ɡɹˈin?', 'tənˈIt…', 'təmˈɑɹˌO.']);
  });
  it('handles contractions, possessives, initialisms and unknown names', () => {
    expect(sentences("Don’t! Film's. Church’s. U.S. AI. Phozink.", words))
      .toEqual(['dˈOnt!', 'fˈɪlmz.', 'ʧˈɜɹʧɪz.', 'jˈu ˈɛs ˈA ˈI.', 'fˈɑzɪnk.']);
    expect(sentences('blave. shayling. zzt.', words)).toEqual(['blˈAv.', 'ʃˈAlɪŋ.', 'zˈi zˈi tˈi.']);
  });
  it('keeps all the words in long input and handles an oversized word', () => {
    const lines = sentences('Hello.\n' + 'film '.repeat(400) + 'world!', words);
    expect(lines[0]).toBe('həlˈO.');
    expect(lines.slice(1).join(' ')).toBe('fˈɪlm '.repeat(400) + 'wˈɜɹld!');
    for (const line of [...lines, ...sentences('z'.repeat(800), words)]) expect(tokens(line).length).toBeLessThanOrEqual(512);
  });
  it('rejects empty or unsupported text, unknown tokens and oversized input', () => {
    for (const text of ['', ' ... ?', '💡', '你好']) expect(() => sentences(text, words)).toThrow(/English/);
    for (const text of ['', 'g', 'x'.repeat(511)]) expect(() => tokens(text)).toThrow();
  });
  it('uses the pinned token IDs and both boundary pads', () => {
    expect(Array.from(tokens('həlˈO, wˈɜɹld!'), Number)).toEqual([0, 50, 83, 54, 156, 31, 3, 16, 65, 156, 87, 123, 54, 46, 5, 0]);
    expect(Array.from(tokens('ɡʧʤŋðθʃʒˌAIWY'), Number)).toEqual([0, 92, 133, 82, 112, 81, 119, 131, 147, 157, 24, 25, 39, 41, 0]);
  });
});

afterEach(() => vi.unstubAllGlobals());
it('selects the style by unpadded length, forwards speed and rejects silent or invalid output', async () => {
  class Tensor {
    data: Float32Array;
    constructor(publicType: string, data: Float32Array | BigInt64Array, dims: number[]) {
      expect(data.length).toBe(dims.reduce((a, b) => a * b));
      expect(publicType).toBe(data instanceof BigInt64Array ? 'int64' : 'float32');
      this.data = data as Float32Array;
    }
    dispose() {}
  }
  const output = new Tensor('float32', Float32Array.of(-1.1, 0, 1.1), [1, 3]);
  const run = vi.fn(async (input: Record<string, Tensor>) => {
    expect(input.style!.data[0]).toBe(509);
    expect(input.speed!.data[0]).toBe(1.25);
    expect(input.input_ids!.data).toHaveLength(512);
    return { waveform: output };
  });
  const voice = Float32Array.from({ length: 510 * 256 }, (_, i) => Math.floor(i / 256));
  const line = () => speakLine({ ort: { Tensor }, session: { outputNames: ['waveform'], run }, backend: 'wasm' }, 'i'.repeat(510), voice, 1.25);
  expect(await line()).toEqual(Int16Array.of(-32767, 0, 32767));
  output.data.fill(0); await expect(line()).rejects.toThrow(/no usable sound/);
  output.data.set([1, NaN]); await expect(line()).rejects.toThrow(/no usable sound/);
});

it('retries a bad waveform at punctuation, preserves each phrase and fails if a part stays silent', async () => {
  class Tensor {
    data: Float32Array;
    constructor(_type: string, data: Float32Array | BigInt64Array) { this.data = data as Float32Array; }
    dispose() {}
  }
  const calls: number[][] = [];
  const result = [NaN, .5, .25];
  const run = vi.fn(async (input: Record<string, Tensor>) => {
    calls.push(Array.from(input.input_ids!.data, Number));
    return { waveform: new Tensor('float32', Float32Array.of(result.shift() ?? 0)) };
  });
  const entry = { ort: { Tensor }, session: { outputNames: ['waveform'], run }, backend: 'wasm' as const };
  const retry = vi.fn();
  const voice = new Float32Array(510 * 256);
  const line = 'həlˈO, wˈɜɹld ɡɹˈin.';
  const parts = await speakPhrases(entry, line, voice, 1, retry);
  expect(parts.map(part => part[0])).toEqual([16384, 8192]);
  expect(calls).toEqual([line, 'həlˈO,', 'wˈɜɹld ɡɹˈin.'].map(part => Array.from(tokens(part), Number)));
  expect(retry).toHaveBeenCalledOnce();
  await expect(speakPhrases(entry, line, voice, 1, retry)).rejects.toThrow(/no usable sound/);
});

it('writes 24 kHz mono PCM with a short gap only between parts', async () => {
  const blob = wave([Int16Array.of(-2, 3), Int16Array.of(4)]);
  const data = await blob.arrayBuffer(); const header = new DataView(data); const samples = new Int16Array(data, 44);
  expect(blob.type).toBe('audio/wav');
  expect(new TextDecoder().decode(data.slice(0, 4))).toBe('RIFF');
  expect(new TextDecoder().decode(data.slice(8, 16))).toBe('WAVEfmt ');
  expect(header.getUint32(4, true)).toBe(blob.size - 8);
  expect(header.getUint16(22, true)).toBe(1);
  expect(header.getUint32(24, true)).toBe(24000);
  expect(header.getUint16(34, true)).toBe(16);
  expect(header.getUint32(40, true)).toBe(samples.byteLength);
  expect(samples).toEqual(Int16Array.of(-2, 3, ...new Int16Array(3840), 4));
});

it('checks the cached bytes and the download before use, even when sizes agree', async () => {
  vi.stubGlobal('self', { location: { origin: 'https://example.org' } });
  const file = { url: 'https://example.org/test', size: 3, sha256: 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad' };
  const cache = { match: vi.fn(async () => new Response('bad')), delete: vi.fn(), put: vi.fn() };
  const load = vi.fn(async () => new Response('abc')); const progress = vi.fn();
  vi.stubGlobal('caches', { open: async () => cache }); vi.stubGlobal('fetch', load);
  const read = () => fetchVerified(file, 'file', progress);
  expect(new TextDecoder().decode(await read())).toBe('abc');
  expect(cache.delete).toHaveBeenCalledWith(file.url);
  expect(cache.put).toHaveBeenCalledTimes(1);
  expect(progress).toHaveBeenCalledWith(1, expect.stringContaining('file'));
  cache.match.mockResolvedValueOnce(new Response('abc'));
  await read(); expect(load).toHaveBeenCalledTimes(1);
  for (const bad of ['xyz', 'a', 'abcd']) {
    load.mockResolvedValueOnce(new Response(bad)); await expect(read()).rejects.toThrow(/verify/);
  }
  expect(cache.put).toHaveBeenCalledTimes(1);
  for (const file of [kokoro.files.wasm, ...Object.values(voices)]) {
    expect(file.url).toMatch(/\/resolve\/[a-f0-9]{40}\//);
    expect(file.sha256).toMatch(/^[a-f0-9]{64}$/);
  }
});

it('serializes speech, stops queued jobs immediately and terminates an active worker on abort', async () => {
  const sent: string[] = []; const terminate = vi.fn();
  let reply: (data: object) => void;
  vi.stubGlobal('Worker', class {
    onmessage!: (e: { data: object }) => void;
    terminate = terminate;
    postMessage({ text }: { text: string }) { sent.push(text); reply = (data) => this.onmessage({ data }); }
  });
  const onStatus = vi.fn(); const opts = { speed: 1, voice: 'af_heart', onStatus };
  const stop = new AbortController(); const skip = new AbortController();
  const first = speak({ ...opts, text: 'first' });
  const second = speak({ ...opts, text: 'second', signal: skip.signal });
  const third = speak({ ...opts, text: 'third', signal: stop.signal });
  skip.abort(); await expect(second).rejects.toMatchObject({ name: 'AbortError' });
  expect(sent).toEqual(['first']);
  reply!({ status: 'Speaking' }); expect(onStatus).toHaveBeenCalledWith('Speaking');
  const blob = new Blob(['audio']); reply!({ blob }); expect(await first).toBe(blob);
  await vi.waitFor(() => expect(sent).toEqual(['first', 'third']));
  stop.abort(); await expect(third).rejects.toMatchObject({ name: 'AbortError' });
  expect(terminate).toHaveBeenCalledOnce();
});

it('checks launcher files in place and falls back only for a missing file', async () => {
  vi.stubGlobal('self', { location: { origin: 'http://127.0.0.1:4002' } });
  const { speechFiles } = await import('../src/voice/files.ts');
  const speech = speechFiles('af_heart', true);
  expect(speech.voice).toMatchObject({ localPath: '/__models/kokoro/voices/af_heart.bin' });
  expect(speech.kokoro.files.wasm).toMatchObject({
    localPath: '/__models/kokoro/onnx/model_quantized.onnx',
    size: 92361116, sha256: 'fbae9257e1e05ffc727e951ef9b9c98418e6d79f1c9b6b13bd59f5c9028a1478'
  });
  expect(speech.kokoro.files.webgpu).toBe(speech.kokoro.files.wasm);
  expect(speechFiles('af_heart').voice).not.toHaveProperty('localPath');
  const cache = { match: vi.fn(), put: vi.fn() };
  const load = vi.fn(async () => new Response('abc'));
  vi.stubGlobal('fetch', load);
  vi.stubGlobal('caches', { open: async () => cache });
  const file = { ...speech.dictionary, size: 3, sha256: 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad' };
  await fetchVerified(file, 'word list', vi.fn());
  expect(load).toHaveBeenCalledExactlyOnceWith('http://127.0.0.1:4002/__models/kokoro/cmudict.dict', expect.objectContaining({
    cache: 'no-store', credentials: 'omit', redirect: 'error'
  }));
  expect(cache.put).not.toHaveBeenCalled();
  load.mockResolvedValueOnce(new Response('bad'));
  await expect(fetchVerified(file, 'word list', vi.fn())).rejects.toThrow('verify');
  expect(load).toHaveBeenCalledTimes(2);
  load.mockResolvedValueOnce(new Response(null, { status: 404 }));
  await fetchVerified(file, 'word list', vi.fn());
  expect(load).toHaveBeenLastCalledWith(file.url, { credentials: 'omit' });
  expect(cache.put).toHaveBeenCalledOnce();
});

it('sets a WAV peak without clipping or overwriting the original and applies short fades', async () => {
  const { levelSpeech } = await import('../src/voice/kokoro.ts');
  const raw = wave([new Int16Array(2400).fill(-1000)]);
  const edited = await levelSpeech(raw, -6);
  const pcm = new Int16Array(await edited.arrayBuffer(), 44);
  expect(pcm.length).toBe(2400);
  expect(pcm[0]).toBe(0);
  expect(pcm.at(-1)).toBe(0);
  expect(pcm[1200]).toBe(Math.round(-32767 * 10 ** (-6 / 20)));
  expect(new Int16Array(await raw.arrayBuffer(), 44)[0]).toBe(-1000);
  await expect(levelSpeech(new Blob(['wrong']), -6)).rejects.toThrow('Make speech');
  await expect(levelSpeech(wave([new Int16Array(2400)]), -6)).rejects.toThrow('silent');
  await expect(levelSpeech(raw, NaN)).rejects.toThrow('peak');
});
