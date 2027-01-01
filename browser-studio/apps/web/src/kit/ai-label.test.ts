import { readFile } from 'node:fs/promises';
import { createFile, MP4BoxBuffer } from 'mp4box';
import { describe, expect, it } from 'vitest';
import { addAiLabel } from './ai-label.ts';

// A 6 × 4 picture in each format.
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAYAAAAECAIAAAAiZtkUAAAAFElEQVR4nGM8EaXBgAqY0PhECwEAYYABUhq5sQIAAAAASUVORK5CYII=';
const JPEG = '/9j/4AAQSkZJRgABAQAAAQABAAD/4QAiRXhpZgAATU0AKgAAAAgAAQESAAMAAAABAAEAAAAAAAD/2wBDABQODxIPDRQSEBIXFRQYHjIhHhwcHj0sLiQySUBMS0dARkVQWnNiUFVtVkVGZIhlbXd7gYKBTmCNl4x9lnN+gXz/2wBDARUXFx4aHjshITt8U0ZTfHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHz/wAARCAAEAAYDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAP/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFAEBAAAAAAAAAAAAAAAAAAAABf/EABQRAQAAAAAAAAAAAAAAAAAAAAD/2gAMAwEAAhEDEQA/AJgDiz//2Q==';
const WEBP = 'UklGRjQAAABXRUJQVlA4ICgAAACQAQCdASoGAAQAA4BaJaACdLoAA5gA/sTv+N5vNaUf/wQVzMvZgAAA';
const LOSSLESS = 'UklGRh4AAABXRUJQVlA4TBEAAAAvBcAAEAdQrSIXpXiBiOh/AAA=';
const bytes = (base64: string) => Uint8Array.from(atob(base64), c => c.charCodeAt(0));
const read = async (blob: Blob) => new Uint8Array(await blob.arrayBuffer());
const text = async (blob: Blob) => new TextDecoder('latin1').decode(await blob.arrayBuffer());
const be = (n: number) => [n >>> 24, n >>> 16 & 255, n >>> 8 & 255, n & 255];
const ascii = (s: string) => [...s].map(c => c.charCodeAt(0));
const box = (name: string, ...body: number[]) => [...be(body.length + 8), ...ascii(name), ...body];
const movie = (...boxes: number[][]) => new Blob([Uint8Array.from([box('ftyp', ...ascii('isom'), 0, 0, 0, 0), ...boxes].flat())], { type: 'video/mp4' });
const without = (all: Uint8Array, from: number, length: number) => [...all.slice(0, from), ...all.slice(from + length)];
const count = (all: string, part: string) => all.split(part).length - 1;
const MADE = 'digitalsourcetype/trainedAlgorithmicMedia"', MIXED = 'digitalsourcetype/compositeWithTrainedAlgorithmicMedia"';

describe('pictures', () => {
  it.each([['PNG', PNG, 'image/png'], ['JPEG', JPEG, 'image/jpeg'], ['WebP', WEBP, 'image/webp'], ['transparent WebP', LOSSLESS, 'image/webp']])('labels a %s and keeps its type', async (_name, data, type) => {
    const made = await addAiLabel(new Blob([bytes(data)], { type }), 'generated');
    expect(made.result).toBe('added'); expect(made.blob.type).toBe(type);
    expect(count(await text(made.blob), MADE)).toBe(1);
    // A second download of the same file does not add another.
    expect(await addAiLabel(made.blob, 'edited')).toEqual({ blob: made.blob, result: 'present' });
  });
  it('leaves every other byte of a PNG and a JPEG alone', async () => {
    const png = await read((await addAiLabel(new Blob([bytes(PNG)]), 'edited')).blob);
    expect(new TextDecoder('latin1').decode(png)).toContain(MIXED);
    expect(without(png, 33, png.length - bytes(PNG).length)).toEqual([...bytes(PNG)]);
    const jpeg = await read((await addAiLabel(new Blob([bytes(JPEG)]), 'edited')).blob), added = jpeg.length - bytes(JPEG).length;
    const at = new TextDecoder('latin1').decode(jpeg).indexOf('http://ns.adobe.com/xap/1.0/') - 4;
    expect(at).toBeGreaterThan(new TextDecoder('latin1').decode(jpeg).indexOf('Exif'));
    expect(without(jpeg, at, added)).toEqual([...bytes(JPEG)]);
  });
  it('gives a simple WebP the right size, transparency and length', async () => {
    for (const [data, flags] of [[WEBP, 4], [LOSSLESS, 20]] as const) {
      const b = await read((await addAiLabel(new Blob([bytes(data)]), 'generated')).blob), v = new DataView(b.buffer);
      expect(new TextDecoder().decode(b.slice(12, 16))).toBe('VP8X');
      expect([b[20], b[24]! + 1, b[27]! + 1]).toEqual([flags, 6, 4]);
      expect(v.getUint32(4, true)).toBe(b.length - 8);
    }
  });
  it('keeps the metadata a file already has', async () => {
    const own = '<x:xmpmeta><rdf:RDF xmlns:rdf="r"><rdf:Description title="Léa"/></rdf:RDF></x:xmpmeta>';
    const body = [...ascii('http://ns.adobe.com/xap/1.0/'), 0, ...new TextEncoder().encode(own)];
    const file = new Blob([Uint8Array.from([0xff, 0xd8, 0xff, 0xe1, 0, body.length + 2, ...body, ...bytes(JPEG).slice(2)])]);
    const made = await (await addAiLabel(file, 'generated')).blob.text();
    expect(made).toContain('title="Léa"'); expect(made).toContain(MADE); expect(count(made, '<rdf:RDF')).toBe(1);
  });
  it.each([
    ['JPEG', [0xff, 0xd8, 0xff, 0xeb, 0, 14, ...ascii('JP'), 0, 1, 0, 0, 0, 1, ...ascii('jumb'), ...bytes(JPEG).slice(2)]],
    ['PNG', [...bytes(PNG).slice(0, 33), ...be(1), ...ascii('caBX'), 0, 0, 0, 0, 0, ...bytes(PNG).slice(33)]],
  ])('never changes a %s with signed Content Credentials', async (_name, data) => {
    const file = new Blob([Uint8Array.from(data)]);
    const made = await addAiLabel(file, 'generated');
    expect(made.result).toBe('signed'); expect(made.blob).toBe(file);
  });
  it('returns broken and other files as they are', async () => {
    for (const data of [bytes(PNG).slice(0, 40), bytes(JPEG).slice(0, 20), bytes(WEBP).slice(0, 24), Uint8Array.from(ascii('GIF89a')), new Uint8Array()]) {
      const file = new Blob([data]);
      expect(await addAiLabel(file, 'generated')).toEqual({ blob: file, result: 'unsupported' });
    }
  });
});

describe('clips', () => {
  const C2PA = [0xd8, 0xfe, 0xc3, 0xd6, 0x1b, 0x0e, 0x48, 0x3c, 0x92, 0x97, 0x58, 0x28, 0x87, 0x7e, 0xc4, 0x81];
  it('adds the label after a real movie, which still opens', async () => {
    const source = new Blob([await readFile(new URL('../../public/reel/after-hours.mp4', import.meta.url))], { type: 'video/mp4' });
    const made = await addAiLabel(source, 'generated');
    expect(made.result).toBe('added');
    const all = await read(made.blob);
    expect(Buffer.from(all.slice(0, source.size)).equals(Buffer.from(await source.arrayBuffer()))).toBe(true);
    const file = createFile(); let ready: any;
    file.onReady = info => { ready = info; };
    file.appendBuffer(MP4BoxBuffer.fromArrayBuffer(all.buffer, 0)); file.flush();
    expect(ready.videoTracks).toHaveLength(1);
    expect(file.boxes.at(-1)!.type).toBe('uuid');
    expect((await addAiLabel(made.blob, 'generated')).result).toBe('present');
  });
  it('keeps the index of a fragmented movie last', async () => {
    const last = box('mfra', 1, 2, 3);
    const made = await addAiLabel(movie(box('moov'), box('moof'), box('mdat', 9), last), 'edited');
    expect([...(await read(made.blob)).slice(-last.length)]).toEqual(last);
    expect(await text(made.blob)).toContain(MIXED);
  });
  it('leaves signed, open-ended, cut off and QuickTime movies alone', async () => {
    const open = box('mdat', 1, 2); open[3] = 0;
    const cut = box('mdat', 1, 2); cut[3] = 99;
    const files: [Blob, string][] = [
      [movie(box('uuid', ...C2PA, 0), box('moov')), 'signed'], [movie(box('moov'), open), 'unsupported'], [movie(box('moov'), cut), 'unsupported'],
      [new Blob([Uint8Array.from([...box('ftyp', ...ascii('qt  ')), ...box('moov')])], { type: 'video/quicktime' }), 'unsupported'],
      [new Blob([Uint8Array.of(0x1a, 0x45, 0xdf, 0xa3)], { type: 'video/webm' }), 'unsupported'],
    ];
    for (const [file, result] of files) expect(await addAiLabel(file, 'generated')).toEqual({ blob: file, result });
  });
});
