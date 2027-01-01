/**
 * Writes the IPTC "digital source type" into a copy of a picture or clip, so other programs can tell that AI was used.
 * Only this one fact is added. The picture and sound data stay exactly as they were.
 */
import type { AiUse } from '@openhiggsfield/contracts';

const TYPES: Record<Exclude<AiUse, 'none'>, string> = {
  generated: 'http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia',
  edited: 'http://cv.iptc.org/newscodes/digitalsourcetype/compositeWithTrainedAlgorithmicMedia',
};
/**
 * added: the copy has the label. present: the file already names its source type. signed: it carries Content
 * Credentials, and a change would break their signature. unsupported: this file cannot take the label.
 */
export type Labelled = { blob: Blob; result: 'added' | 'present' | 'signed' | 'unsupported' };
type Outcome = Uint8Array<ArrayBuffer>[] | Exclude<Labelled['result'], 'added'>;

const utf8 = new TextEncoder();
const latin = (b: Uint8Array, from = 0, to = b.length) => String.fromCharCode(...b.subarray(from, Math.min(to, from + 4096)));
const join = (...parts: Uint8Array[]) => {
  const all = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let at = 0;
  for (const p of parts) { all.set(p, at); at += p.length; }
  return all;
};
const u32 = (n: number, little = false) => { const b = new Uint8Array(4); new DataView(b.buffer).setUint32(0, n, little); return b; };
const view = (b: Uint8Array) => new DataView(b.buffer, b.byteOffset, b.byteLength);

const description = (type: string) => `<rdf:Description rdf:about="" xmlns:Iptc4xmpExt="http://iptc.org/std/Iptc4xmpExt/2008-02-29/" Iptc4xmpExt:DigitalSourceType="${type}"/>`;
/** A new XMP packet, or the file's own packet with the label added. */
function packet(type: string, own?: string): string | 'present' | 'unsupported' {
  if (own === undefined) return `<?xpacket begin="\ufeff" id="W5M0MpCehiHzreSzNTczkc9d"?><x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">${description(type)}</rdf:RDF></x:xmpmeta><?xpacket end="w"?>`;
  if (own.includes('DigitalSourceType')) return 'present';
  const end = own.lastIndexOf('</rdf:RDF>');
  return end < 0 ? 'unsupported' : own.slice(0, end) + description(type) + own.slice(end);
}
const settled = (text: string): text is 'present' | 'unsupported' => text === 'present' || text === 'unsupported';

const XMP = 'http://ns.adobe.com/xap/1.0/\0';
function jpeg(b: Uint8Array<ArrayBuffer>, type: string): Outcome {
  let at = 2, after = 2, picture = false, own: { from: number; to: number; text: string } | undefined;
  while (at + 4 <= b.length) {
    if (b[at] !== 0xff) return 'unsupported';
    const mark = b[at + 1]!;
    if (mark === 0xff) { at++; continue; }
    if (mark === 0xda) { picture = true; break; }
    const end = at + 2 + view(b).getUint16(at + 2);
    if (end > b.length || end < at + 4) return 'unsupported';
    // Content Credentials travel in APP11 as JUMBF boxes.
    if (mark === 0xeb && latin(b, at + 4, end).includes('jumb')) return 'signed';
    if (mark === 0xe1 && latin(b, at + 4, at + 4 + XMP.length) === XMP) own = { from: at, to: end, text: new TextDecoder().decode(b.subarray(at + 4 + XMP.length, end)) };
    // JFIF and Exif have to stay first.
    if (mark === 0xe0 || mark === 0xe1 && latin(b, at + 4, at + 8) === 'Exif') after = end;
    at = end;
  }
  if (!picture) return 'unsupported';
  const text = packet(type, own?.text);
  if (settled(text)) return text;
  const body = utf8.encode(XMP + text);
  if (body.length + 2 > 0xffff) return 'unsupported';
  const segment = join(Uint8Array.of(0xff, 0xe1, body.length + 2 >> 8, body.length + 2 & 255), body);
  return [b.subarray(0, own?.from ?? after), segment, b.subarray(own?.to ?? after)];
}

const crcTable = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ n >>> 1 : n >>> 1; return n; });
const crc = (b: Uint8Array) => { let c = -1; for (const x of b) c = crcTable[(c ^ x) & 255]! ^ c >>> 8; return ~c >>> 0; };
const KEYWORD = 'XML:com.adobe.xmp\0';
function png(b: Uint8Array<ArrayBuffer>, type: string): Outcome {
  let at = 8, after = 0, whole = false, own: { from: number; to: number; text: string } | undefined;
  while (at + 12 <= b.length) {
    const size = view(b).getUint32(at), name = latin(b, at + 4, at + 8), end = at + 12 + size;
    if (end > b.length) return 'unsupported';
    if (name === 'caBX') return 'signed';
    if (name === 'IHDR') after = end;
    if (name === 'iTXt' && latin(b, at + 8, at + 8 + KEYWORD.length) === KEYWORD) {
      const data = b.subarray(at + 8, end - 4); let from = KEYWORD.length;
      if (data[from]) return 'unsupported'; // Compressed.
      from += 2; for (let zeros = 0; zeros < 2 && from < data.length; from++) if (!data[from]) zeros++;
      own = { from: at, to: end, text: new TextDecoder().decode(data.subarray(from)) };
    }
    at = end;
    if (name === 'IEND') { whole = true; break; }
  }
  if (!after || !whole) return 'unsupported';
  const text = packet(type, own?.text);
  if (settled(text)) return text;
  const body = utf8.encode('iTXt' + KEYWORD + '\0\0\0\0' + text);
  const chunk = join(u32(body.length - 4), body, u32(crc(body)));
  return [b.subarray(0, own?.from ?? after), chunk, b.subarray(own?.to ?? after)];
}

function webp(b: Uint8Array<ArrayBuffer>, type: string): Outcome {
  const parts: Uint8Array[] = []; let head: Uint8Array | undefined, size: [number, number, boolean] | undefined, own: string | undefined;
  const stop = Math.min(b.length, 8 + view(b).getUint32(4, true));
  for (let at = 12; at + 8 <= stop;) {
    const length = view(b).getUint32(at + 4, true), name = latin(b, at, at + 4), data = b.subarray(at + 8, at + 8 + length);
    if (data.length < length) return 'unsupported';
    const end = Math.min(b.length, at + 8 + length + (length & 1));
    if (name === 'C2PA') return 'signed';
    if (name === 'XMP ') own = new TextDecoder().decode(data);
    else if (name === 'VP8X') head = data.slice();
    else {
      parts.push(b.subarray(at, end));
      if (name === 'VP8 ' && length > 9) size = [view(data).getUint16(6, true) & 0x3fff, view(data).getUint16(8, true) & 0x3fff, false];
      if (name === 'VP8L' && length > 4) { const bits = view(data).getUint32(1, true); size = [(bits & 0x3fff) + 1, (bits >>> 14 & 0x3fff) + 1, Boolean(bits >>> 28 & 1)]; }
    }
    at = end;
  }
  if (!head) {
    if (!size) return 'unsupported';
    // Simple files have no room for XMP, so give them the extended header.
    const [w, h, alpha] = [size[0] - 1, size[1] - 1, size[2]];
    head = Uint8Array.of(alpha ? 16 : 0, 0, 0, 0, w & 255, w >> 8, 0, h & 255, h >> 8, 0);
  }
  const text = packet(type, own);
  if (settled(text)) return text;
  head[0]! |= 4;
  const body = utf8.encode(text);
  const chunks = join(utf8.encode('WEBPVP8X'), u32(head.length, true), head, ...parts, utf8.encode('XMP '), u32(body.length, true), body, new Uint8Array(body.length & 1));
  return [join(utf8.encode('RIFF'), u32(chunks.length, true), chunks)];
}

const uuid = (hex: string) => Uint8Array.from(hex.match(/../g)!, x => parseInt(x, 16));
const MP4_XMP = 'be7acfcb97a942e89c71999491e3afac', MP4_C2PA = 'd8fec3d61b0e483c92975828877ec481';
/** Reads only the box headers, so a long movie does not have to fit in memory. */
async function mp4(blob: Blob, type: string): Promise<{ blob: Blob } | Exclude<Labelled['result'], 'added'>> {
  let at = 0, tail = blob.size, movie = false;
  while (at < blob.size) {
    const b = new Uint8Array(await blob.slice(at, at + 32).arrayBuffer());
    if (b.length < 8) return 'unsupported';
    const name = latin(b, 4, 8); let size = view(b).getUint32(0);
    if (size === 1 && b.length >= 16) size = Number(view(b).getBigUint64(8));
    // Size 0 runs to the end of the file, so nothing can follow it.
    if (size < 8 || at + size > blob.size) return 'unsupported';
    if (!at && (name !== 'ftyp' || latin(b, 8, 12) === 'qt  ')) return 'unsupported';
    if (name === 'moov') movie = true;
    if (name === 'uuid') {
      const id = [...b.subarray(8, 24)].map(x => x.toString(16).padStart(2, '0')).join('');
      if (id === MP4_C2PA) return 'signed';
      if (id === MP4_XMP) return size < 1e6 && (await blob.slice(at, at + size).text()).includes('DigitalSourceType') ? 'present' : 'unsupported';
    }
    // The index of a fragmented movie has to stay last.
    if (name === 'mfra' && at + size === blob.size) tail = at;
    at += size;
  }
  if (!movie) return 'unsupported';
  const body = join(utf8.encode('uuid'), uuid(MP4_XMP), utf8.encode(packet(type)));
  // At the end, so no position stored in the movie changes.
  return { blob: new Blob([blob.slice(0, tail), u32(body.length + 4), body, blob.slice(tail)], { type: blob.type }) };
}

export async function addAiLabel(blob: Blob, use: Exclude<AiUse, 'none'>): Promise<Labelled> {
  const type = TYPES[use];
  const start = new Uint8Array(await blob.slice(0, 12).arrayBuffer());
  let done: Outcome | { blob: Blob } = 'unsupported';
  if (latin(start, 4, 8) === 'ftyp' && blob.type.startsWith('video/')) done = await mp4(blob, type);
  else {
    const write = start[0] === 0xff && start[1] === 0xd8 ? jpeg : latin(start, 0, 8) === '\x89PNG\r\n\x1a\n' ? png :
      latin(start, 0, 4) === 'RIFF' && latin(start, 8, 12) === 'WEBP' ? webp : undefined;
    if (write) done = write(new Uint8Array(await blob.arrayBuffer()), type);
  }
  if (typeof done === 'string') return { blob, result: done };
  return { blob: Array.isArray(done) ? new Blob(done, { type: blob.type }) : done.blob, result: 'added' };
}
