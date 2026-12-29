// Sponge v2 subset of imhols/minecraft-glasspixel-generator src/core/nbtWriter.ts.
// MIT, see glassPixel in notices.ts. Use an IntArray offset and WorldEdit's paste origin.
import { gzipSync } from 'fflate';

class NbtWriter {
  buf: number[] = [];

  byte(v: number): this {
    this.buf.push(v & 0xff);
    return this;
  }

  short(v: number): this {
    this.buf.push((v >> 8) & 0xff, v & 0xff);
    return this;
  }

  int(v: number): this {
    this.buf.push((v >> 24) & 0xff, (v >> 16) & 0xff, (v >> 8) & 0xff, v & 0xff);
    return this;
  }

  tag(typeId: number, name: string): this {
    const bytes = new TextEncoder().encode(name);
    this.byte(typeId).short(bytes.length);
    for (const b of bytes) this.buf.push(b);
    return this;
  }

  varIntByteArray(indices: Uint8Array): this {
    const encoded: number[] = [];
    for (let value of indices) {
      do {
        let byte = value & 0x7f;
        value >>>= 7;
        if (value !== 0) byte |= 0x80;
        encoded.push(byte);
      } while (value !== 0);
    }
    this.int(encoded.length);
    for (const b of encoded) this.buf.push(b);
    return this;
  }
}

export function writeSchemNbt(width: number, height: number, palette: string[], blocks: Uint8Array) {
  const w = new NbtWriter();
  w.tag(10, 'Schematic');
  w.tag(3, 'Version').int(2);
  w.tag(3, 'DataVersion').int(3465); // Java Edition 1.20.1
  w.tag(2, 'Width').short(width);
  w.tag(2, 'Height').short(height);
  w.tag(2, 'Length').short(1);
  w.tag(11, 'Offset').int(3).int(0).int(0).int(0);
  // A vertical wall two blocks north of the player so the paste won't trap them.
  w.tag(10, 'Metadata');
  w.tag(3, 'WEOffsetX').int(0);
  w.tag(3, 'WEOffsetY').int(0);
  w.tag(3, 'WEOffsetZ').int(-2);
  w.byte(0);
  w.tag(3, 'PaletteMax').int(palette.length);
  w.tag(10, 'Palette');
  palette.forEach((id, index) => w.tag(3, id).int(index));
  w.byte(0);
  w.tag(7, 'BlockData').varIntByteArray(blocks);
  w.tag(9, 'BlockEntities').byte(10).int(0);
  w.tag(9, 'Entities').byte(10).int(0);
  w.byte(0);
  return gzipSync(Uint8Array.from(w.buf), { mtime: 0 });
}
