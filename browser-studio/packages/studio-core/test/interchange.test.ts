import { describe, expect, it } from 'vitest';
import { pack } from '../src/edit.ts';
import { interchange, type InterchangeMedia } from '../src/interchange.ts';
import type { Clip, Edit, TransitionKind } from '../src/library.ts';

const size = { width: 1920, height: 1080 };
const clip = (id: string, length: number, more: Partial<Clip> = {}): Clip =>
  ({ id, assetId: 'a-' + id, kind: 'video', name: id, start: 0, from: 0, length, full: length + 5, volume: 1, ...more });
const join = (to: string, length: number, kind: TransitionKind = 'fade') => ({ to, length, kind });
const edit = (more: Partial<Edit> = {}): Edit =>
  ({ id: 'e', name: 'Cut', aspect: '16:9', clips: [], sounds: [], titles: [], updatedAt: 0, ...more });
function sources(e: Edit, silent: string[] = []) {
  return new Map<string, InterchangeMedia>([...e.clips, ...e.sounds].map(c => [c.assetId,
    { path: `media/${c.id}.bin`, width: c.kind === 'audio' ? 0 : 1280, height: c.kind === 'audio' ? 0 : 720, hasAudio: c.kind === 'audio' || (c.kind === 'video' && !silent.includes(c.id)) }]));
}
type Item = { OTIO_SCHEMA: string; name: string; enabled?: boolean; source_range?: { start_time: { value: number }; duration: { value: number } }; in_offset?: { value: number }; out_offset?: { value: number } };
const tracks = (otio: string) => (JSON.parse(otio).tracks.children as { name: string; children: Item[] }[]);
/** `[what, frames on the timeline, first source frame]`, or `['T', before, after]`. */
const shape = (items: Item[]) => items.map(i => i.OTIO_SCHEMA === 'Transition.1' ? ['T', i.in_offset!.value, i.out_offset!.value]
  : [i.OTIO_SCHEMA === 'Gap.1' ? 'gap' : i.name, i.source_range!.duration.value, i.source_range!.start_time.value]);

describe('timeline interchange', () => {
  it('turns an overlap into a centred transition without moving anything', () => {
    const e = edit({ clips: pack([clip('one', 4, { from: 1, transition: join('two', 1) }), clip('two', 3, { from: 2 })]) });
    const out = interchange(e, sources(e), size);
    const [picture, sound] = tracks(out.otio);
    // Studio: one runs 0–4 s, two runs 3–6 s. The cut falls at 3.5 s and each side keeps half a second of handle.
    expect(shape(picture!.children)).toEqual([['one', 105, 30], ['T', 15, 15], ['two', 75, 75]]);
    expect(shape(sound!.children)).toEqual(shape(picture!.children));
    // Final Cut XML keeps full source extents and marks the edges under the transition with -1.
    expect(out.xml).toMatch(/<start>0<\/start><end>-1<\/end><in>30<\/in><out>150<\/out>/);
    expect(out.xml).toMatch(/<transitionitem><start>90<\/start><end>120<\/end><alignment>center<\/alignment>/);
    expect(out.xml).toMatch(/<start>-1<\/start><end>180<\/end><in>60<\/in><out>150<\/out>/);
  });

  it('carries a clip speed without moving the cut or reading past the file', () => {
    const e = edit({ clips: pack([clip('slow', 4, { from: 1, full: 3, speed: .5 }), clip('next', 2)]) });
    const out = interchange(e, sources(e), size);
    const [slow, next] = tracks(out.otio)[0]!.children as (Item & { effects: { time_scalar: number }[]; media_references: { DEFAULT_MEDIA: { available_range: { duration: { value: number } } } } })[];
    expect(shape([slow!, next!])).toEqual([['slow', 120, 30], ['next', 60, 0]]);
    expect(slow!.effects).toMatchObject([{ OTIO_SCHEMA: 'LinearTimeWarp.1', time_scalar: .5 }]); expect(next!.effects).toEqual([]);
    expect(slow!.media_references.DEFAULT_MEDIA.available_range.duration.value).toBe(90);
    // Half speed: frame 30 of the file is frame 60 of the slowed clip, which is 180 frames long.
    expect(out.xml).toMatch(/<duration>180<\/duration>.{0,80}<start>0<\/start><end>120<\/end><in>60<\/in><out>180<\/out>/);
    expect(out.xml.match(/<effectid>timeremap<\/effectid>/g)).toHaveLength(2);
    expect(out.xml).toContain('Speed: 50%'); expect(out.notes.join()).toContain('speed');
  });

  it('keeps every track exactly as long as the timeline says, across awkward times', () => {
    let seed = 7;
    const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
    for (let round = 0; round < 200; round++) {
      const clips = Array.from({ length: 2 + Math.floor(random() * 5) }, (_, i) => clip('c' + i, Math.round((0.2 + random() * 4) * 1000) / 1000,
        { from: Math.round(random() * 3000) / 1000, transition: random() < 0.7 ? join('c' + (i + 1), Math.round(random() * 1500) / 1000) : undefined }));
      const e = edit({ clips: pack(clips) });
      const out = interchange(e, sources(e, clips.filter(() => random() < 0.4).map(c => c.id)), size);
      for (const track of tracks(out.otio)) {
        let at = 0;
        for (const item of track.children) if (item.OTIO_SCHEMA !== 'Transition.1') {
          expect(item.source_range!.duration.value).toBeGreaterThan(0);
          expect(item.source_range!.start_time.value).toBeGreaterThanOrEqual(0);
          at += item.source_range!.duration.value;
        }
        const end = Math.round((e.clips.at(-1)!.start + e.clips.at(-1)!.length) * 30);
        if (track.name === 'Picture') expect(at).toBe(end); else expect(at).toBeLessThanOrEqual(end);
      }
    }
  });

  it('fades sound by itself beside a silent neighbour', () => {
    const e = edit({ clips: pack([clip('quiet', 4, { transition: join('loud', 1) }), clip('loud', 3)]) });
    const sound = tracks(interchange(e, sources(e, ['quiet']), size).otio)[1]!;
    expect(shape(sound.children)).toEqual([['gap', 90, 0], ['T', 0, 30], ['loud', 90, 0]]);
  });

  it('puts overlapping sounds on separate tracks and keeps level and mute', () => {
    const e = edit({ sounds: [
      clip('music', 8, { kind: 'audio', volume: 0.25 }), clip('voice', 2, { kind: 'audio', start: 1 }),
      clip('sting', 1, { kind: 'audio', start: 8.5, volume: 0 }),
    ] });
    const out = interchange(e, sources(e), size);
    expect(tracks(out.otio).map(t => t.children.map(c => c.name || 'gap'))).toEqual([['music', 'gap', 'sting'], ['gap', 'voice']]);
    expect(tracks(out.otio)[0]!.children[2]!.enabled).toBe(false);
    expect(out.xml).toContain('<parameterid>level</parameterid><name>Level</name><valuemin>0</valuemin><valuemax>3.98107</valuemax><value>0.25</value>');
    expect(out.xml.match(/<audio>\n/g)).toHaveLength(1);
  });

  it('writes a file once, and keeps text and effects it cannot translate', () => {
    const still = clip('still', 2, { kind: 'image', assetId: 'same' });
    const e = edit({ name: 'A & <B>\u0000', clips: pack([still, { ...still, id: 'again', transition: join('end', 0.5, 'zoom') }, clip('end', 2, { framing: { mode: 'fill', x: 0, y: 0, zoom: 2 } })]),
      titles: [{ id: 't', text: 'Hello\nthere', start: 0, length: 2 }], captions: [{ id: 'c', text: 'Said "so"', start: 1, length: 1 }] });
    const out = interchange(e, sources(e), size);
    expect(out.xml).toContain('<name>A &amp; &lt;B&gt;</name>');
    expect(out.xml.match(/<pathurl>media\/again\.bin<\/pathurl>/g)).toHaveLength(1);
    expect(out.xml).toContain('<file id="file-1"/>');
    expect(out.captions).toContain('00:00:01,000 --> 00:00:02,000\nSaid "so"');
    expect(out.titles).toContain('Hello\nthere');
    expect(JSON.parse(out.otio).tracks.markers.map((m: { name: string }) => m.name)).toEqual(['Title: Hello there', 'Transition: zoom']);
    expect(out.notes.join(' ')).toMatch(/dissolve.*Titles.*captions\.srt.*Framing/);
  });

  it('refuses what it cannot export faithfully', () => {
    expect(() => interchange(edit(), new Map(), size)).toThrow(/Add a clip/);
    expect(() => interchange(edit({ room: { id: 'r', clips: 1, duration: 1 } }), new Map(), size)).toThrow(/multitrack/);
    expect(() => interchange(edit({ clips: pack([clip('gone', 1)]) }), new Map(), size)).toThrow(/gone is missing/);
  });
});
