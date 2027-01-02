/**
 * A linked timeline as files other video editors read: OpenTimelineIO, Final Cut Pro 7 XML and SRT.
 *
 * The studio overlaps two pictures for the length of a transition. Editors instead cut in the middle and
 * lay the transition over the cut, borrowing frames from both sides. Both describe the same frames, so
 * nothing moves: the cut goes halfway through the overlap and each side keeps its hidden half as a handle.
 */
import { writeCaptions } from './captions.ts';
import { lengthOf, speedOf } from './edit.ts';
import type { Clip, Edit, TransitionKind } from './library.ts';

export const FPS = 30;

/** What the files need to know about one original. */
export interface InterchangeMedia {
  /** Path inside the package, for example `media/01-dunes.mp4`. */
  path: string;
  /** Zero for sound. */
  width: number; height: number;
  hasAudio: boolean;
}
export interface Interchange { otio: string; xml: string; captions?: string; titles?: string; notes: string[] }

const frame = (seconds: number) => Math.round(seconds * FPS);

/** One clip on one track, in whole frames. `head` and `tail` are what its transitions cover. */
interface Placed {
  clip: Clip; media: InterchangeMedia; source: number; sourceEnd: number; full: number;
  /** Full extent on the timeline, overlaps included. */
  start: number; end: number;
  /** Where the neighbouring cuts fall. Equal to start and end without a transition. */
  from: number; to: number;
  into?: { start: number; end: number; kind: TransitionKind };
  out?: { start: number; end: number; kind: TransitionKind };
}

function place(clip: Clip, media: InterchangeMedia): Placed {
  const start = frame(clip.start); const end = frame(clip.start + clip.length);
  const still = clip.kind === 'image';
  const source = still ? 0 : frame(clip.from);
  const sourceEnd = source + Math.round((end - start) * speedOf(clip));
  return { clip, media, start, end, from: start, to: end, source, sourceEnd, full: Math.max(sourceEnd, still ? 0 : frame(clip.full)) };
}

/** The picture track is packed: neighbours meet, or overlap by exactly their transition. */
function pictureTrack(clips: Clip[], media: (clip: Clip) => InterchangeMedia) {
  const placed = clips.map(clip => place(clip, media(clip))).filter(item => item.end > item.start);
  for (let i = 0; i + 1 < placed.length; i++) {
    const a = placed[i]!; const b = placed[i + 1]!;
    if (a.end <= b.start) continue;
    const span = { start: b.start, end: a.end, kind: a.clip.transition?.kind ?? 'fade' as const };
    // Final Cut's centred alignment gives an odd frame to the incoming side.
    const cut = Math.floor((span.start + span.end) / 2);
    a.to = cut; b.from = cut; a.out = span; b.into = span;
  }
  return placed;
}

/** Free-standing sounds may overlap each other, so put each in the first track with room. */
function soundTracks(sounds: Clip[], media: (clip: Clip) => InterchangeMedia) {
  const tracks: Placed[][] = [];
  for (const item of sounds.map(clip => place(clip, media(clip))).sort((a, b) => a.start - b.start)) {
    if (item.end <= item.start) continue;
    const free = tracks.find(track => track.at(-1)!.end <= item.start);
    if (free) free.push(item); else tracks.push([item]);
  }
  return tracks;
}

interface Track { name: string; kind: 'Video' | 'Audio'; items: Placed[] }
interface Note { start: number; length: number; name: string; comment: string }

const clean = (text: string) => text.replace(/[^\t\n\r\x20-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, '');
const escape = (text: string) => clean(text).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');

/* OpenTimelineIO: items follow one another, and a transition takes no time of its own. */

const time = (value: number) => ({ OTIO_SCHEMA: 'RationalTime.1', rate: FPS, value });
const range = (start: number, duration: number) => ({ OTIO_SCHEMA: 'TimeRange.1', start_time: time(start), duration: time(duration) });
const item = (schema: string, name: string, extra: object) => ({ OTIO_SCHEMA: schema, name, metadata: {}, effects: [], markers: [], enabled: true, ...extra });

function otioTrack({ name, kind, items }: Track) {
  const children: object[] = [];
  let at = 0;
  for (const p of items) {
    if (p.from > at) children.push(item('Gap.1', '', { source_range: range(0, p.from - at) }));
    if (p.into) {
      const paired = items.some(other => other.out === p.into);
      if (!paired) children.push(otioTransition(p.into, 0, p.into.end - p.into.start));
    }
    children.push(item('Clip.2', p.clip.name, {
      enabled: kind === 'Video' || p.clip.volume > 0,
      metadata: { openhiggsfield: { volume: p.clip.volume } },
      source_range: range(p.source + Math.round((p.from - p.start) * speedOf(p.clip)), p.to - p.from),
      ...(speedOf(p.clip) !== 1 && { effects: [{ OTIO_SCHEMA: 'LinearTimeWarp.1', name: 'Speed', metadata: {}, effect_name: 'LinearTimeWarp', time_scalar: speedOf(p.clip) }] }),
      active_media_reference_key: 'DEFAULT_MEDIA',
      media_references: { DEFAULT_MEDIA: {
        OTIO_SCHEMA: 'ExternalReference.1', name: p.media.path.split('/').at(-1), metadata: {},
        target_url: p.media.path, available_range: range(0, p.full), available_image_bounds: null,
      } },
    }));
    at = p.to;
    if (p.out) {
      const paired = items.some(other => other.into === p.out);
      children.push(paired ? otioTransition(p.out, p.to - p.out.start, p.out.end - p.to) : otioTransition(p.out, p.out.end - p.out.start, 0));
    }
  }
  return item('Track.1', name, { kind, source_range: null, children });
}

function otioTransition(span: { kind: TransitionKind }, before: number, after: number) {
  return {
    OTIO_SCHEMA: 'Transition.1', name: span.kind, metadata: { openhiggsfield: { kind: span.kind } },
    transition_type: span.kind === 'fade' ? 'SMPTE_Dissolve' : 'Custom_Transition',
    in_offset: time(before), out_offset: time(after),
  };
}

function otio(name: string, tracks: Track[], notes: Note[]) {
  return JSON.stringify({
    OTIO_SCHEMA: 'Timeline.1', name, metadata: {}, global_start_time: null,
    tracks: item('Stack.1', 'tracks', {
      source_range: null,
      markers: notes.map(n => ({ OTIO_SCHEMA: 'Marker.2', name: n.name, color: 'PURPLE', metadata: { openhiggsfield: { comment: n.comment } }, marked_range: range(n.start, n.length) })),
      children: tracks.map(otioTrack),
    }),
  }, null, 2) + '\n';
}

/* Final Cut Pro 7 XML: every clip states its own place. Next to a transition that edge is -1. */

const rate = `<rate><timebase>${FPS}</timebase><ntsc>FALSE</ntsc></rate>`;
const tag = (name: string, value: string | number) => `<${name}>${typeof value === 'number' ? value : escape(value)}</${name}>`;

function xmeml(name: string, width: number, height: number, total: number, tracks: Track[], notes: Note[]) {
  const files = new Map<string, { id: string; duration: number }>();
  for (const p of tracks.flatMap(t => t.items)) {
    const file = files.get(p.media.path) ?? { id: `file-${files.size + 1}`, duration: 0 };
    file.duration = Math.max(file.duration, p.full);
    files.set(p.media.path, file);
  }
  const written = new Set<string>();
  const fileNode = (media: InterchangeMedia) => {
    const { id, duration } = files.get(media.path)!;
    if (written.has(id)) return `<file id="${id}"/>`;
    written.add(id);
    const video = media.width ? `<video><samplecharacteristics>${tag('width', media.width)}${tag('height', media.height)}</samplecharacteristics></video>` : '';
    const audio = media.hasAudio ? '<audio><channelcount>2</channelcount></audio>' : '';
    return `<file id="${id}">${tag('name', media.path.split('/').at(-1)!)}${tag('pathurl', media.path.split('/').map(encodeURIComponent).join('/'))}${rate}${tag('duration', duration)}<media>${video}${audio}</media></file>`;
  };
  let count = 0;
  const transition = (span: { start: number; end: number; kind: TransitionKind }, kind: Track['kind'], alignment: string) => {
    const effect = kind === 'Audio' ? { name: 'Cross Fade (+3dB)', category: '', media: 'audio' }
      : span.kind === 'black' ? { name: 'Dip to Color Dissolve', category: 'Dissolve', media: 'video' }
      : { name: 'Cross Dissolve', category: 'Dissolve', media: 'video' };
    return `<transitionitem>${tag('start', span.start)}${tag('end', span.end)}${tag('alignment', alignment)}${rate}`
      + `<effect>${tag('name', effect.name)}${tag('effectid', effect.name)}${effect.category && tag('effectcategory', effect.category)}<effecttype>transition</effecttype>${tag('mediatype', effect.media)}</effect></transitionitem>`;
  };
  // A clip at another speed counts its frames after the change, so they still match the timeline.
  const remap = (p: Placed, kind: Track['kind']) => {
    const parameter = (id: string, value: string | number) => `<parameter><parameterid>${id}</parameterid><name>${id}</name>${tag('value', value)}</parameter>`;
    return speedOf(p.clip) === 1 ? '' : `<filter><effect><name>Time Remap</name><effectid>timeremap</effectid><effectcategory>motion</effectcategory><effecttype>motion</effecttype>${tag('mediatype', kind.toLowerCase())}`
      + `${parameter('variablespeed', 0)}${parameter('speed', speedOf(p.clip) * 100)}${parameter('reverse', 'FALSE')}${parameter('frameblending', 'FALSE')}</effect></filter>`;
  };
  const track = ({ kind, items }: Track) => '<track>' + items.map(p => {
    const before = p.into && !items.some(other => other.out === p.into) ? transition(p.into, kind, 'start-black') : '';
    const level = kind === 'Audio' && p.clip.volume !== 1
      ? `<filter><effect><name>Audio Levels</name><effectid>audiolevels</effectid><effectcategory>audiolevels</effectcategory><effecttype>audiolevels</effecttype><mediatype>audio</mediatype>`
        + `<parameter><parameterid>level</parameterid><name>Level</name><valuemin>0</valuemin><valuemax>3.98107</valuemax>${tag('value', p.clip.volume)}</parameter></effect></filter>` : '';
    const after = p.out ? transition(p.out, kind, items.some(other => other.into === p.out) ? 'center' : 'end-black') : '';
    return before + `<clipitem id="clipitem-${++count}">${tag('name', p.clip.name)}${tag('enabled', kind === 'Video' || p.clip.volume > 0 ? 'TRUE' : 'FALSE')}`
      + `${tag('duration', Math.round(files.get(p.media.path)!.duration / speedOf(p.clip)))}${rate}${tag('start', p.into ? -1 : p.start)}${tag('end', p.out ? -1 : p.end)}`
      + `${tag('in', Math.round(p.source / speedOf(p.clip)))}${tag('out', Math.round(p.source / speedOf(p.clip)) + p.end - p.start)}${fileNode(p.media)}`
      + `${kind === 'Audio' ? '<sourcetrack><mediatype>audio</mediatype><trackindex>1</trackindex></sourcetrack>' : ''}${remap(p, kind)}${level}</clipitem>` + after;
  }).join('\n') + '</track>';
  const of = (kind: Track['kind']) => tracks.filter(t => t.kind === kind).map(track).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE xmeml>\n<xmeml version="5">\n<sequence id="sequence-1">${tag('name', name)}${tag('duration', total)}${rate}\n<media>\n`
    + `<video><format><samplecharacteristics>${rate}${tag('width', width)}${tag('height', height)}<pixelaspectratio>square</pixelaspectratio></samplecharacteristics></format>\n${of('Video')}</video>\n`
    + `<audio>\n${of('Audio')}</audio>\n</media>\n`
    + notes.map(n => `<marker>${tag('name', n.name)}${tag('comment', n.comment)}${tag('in', n.start)}${tag('out', n.start + n.length)}</marker>\n`).join('')
    + '</sequence>\n</xmeml>\n';
}

export function interchange(edit: Edit, sources: ReadonlyMap<string, InterchangeMedia>, size: { width: number; height: number }): Interchange {
  if (edit.room) throw Error('This is a multitrack project. Export its project archive in Editing Room instead.');
  if (!edit.clips.length && !edit.sounds.length) throw Error('Add a clip or a sound before exporting the timeline.');
  const media = (clip: Clip) => {
    const found = sources.get(clip.assetId);
    if (!found) throw Error(`The original file of ${clip.name} is missing. Add it again.`);
    return found;
  };
  const pictures = pictureTrack(edit.clips, media);
  // The clips' own sound mirrors the picture cuts, so their transitions fade the sound too. Beside a
  // silent neighbour there is no cut to make: the sound keeps its full length and fades by itself.
  const heard = (p: Placed) => p.clip.kind === 'video' && p.media.hasAudio;
  const clipSound = pictures.filter(heard).map(p => ({
    ...p,
    from: p.into && !pictures.some(other => other.out === p.into && heard(other)) ? p.start : p.from,
    to: p.out && !pictures.some(other => other.into === p.out && heard(other)) ? p.end : p.to,
  }));
  const tracks: Track[] = [];
  if (pictures.length) tracks.push({ name: 'Picture', kind: 'Video', items: pictures });
  if (clipSound.length) tracks.push({ name: 'Clip sound', kind: 'Audio', items: clipSound });
  soundTracks(edit.sounds, media).forEach((items, i) => tracks.push({ name: `Sound ${i + 1}`, kind: 'Audio', items }));

  const titles = edit.titles.filter(t => t.text.trim() && t.length > 0);
  const captions = (edit.captions ?? []).filter(c => c.text.trim() && c.length > 0);
  const notes: Note[] = [];
  const marker = (start: number, length: number, name: string, comment: string) =>
    notes.push({ start: frame(start), length: Math.max(1, frame(length)), name, comment });
  for (const title of titles) marker(title.start, title.length, `Title: ${title.text.replace(/\s+/g, ' ').slice(0, 60)}`, title.text);
  for (const moment of edit.moments ?? []) marker(moment.start, moment.length, `Moment: ${moment.kind}`, 'This effect is drawn by the studio and is not in the timeline.');
  const changed = pictures.filter(p => speedOf(p.clip) !== 1);
  for (const p of changed) notes.push({ start: p.start, length: p.end - p.start, name: `Speed: ${speedOf(p.clip) * 100}%`, comment: `Set the speed of ${p.clip.name} to ${speedOf(p.clip) * 100}% if your editor shows it at normal speed.` });
  const approximated = pictures.flatMap(p => p.out && p.out.kind !== 'fade' && p.out.kind !== 'black' ? [p.out] : []);
  for (const span of approximated) notes.push({ start: span.start, length: span.end - span.start, name: `Transition: ${span.kind}`, comment: 'Shown as a dissolve. Apply a similar transition in your editor.' });

  const caveats: string[] = [];
  if (approximated.length) caveats.push(`${approximated.length === 1 ? 'One transition is' : `${approximated.length} transitions are`} shown as a dissolve and marked.`);
  if (changed.length) caveats.push('Some editors ignore a changed clip speed. Check the clips at the speed markers.');
  if (titles.length) caveats.push('Titles are markers and titles.srt. Their look is not carried over.');
  if (captions.length) caveats.push('Import captions.srt to add the captions.');
  if (edit.clips.some(c => c.framing)) caveats.push('Framing (crop, pan and zoom) is not carried over. Adjust it in your editor.');
  if (edit.moments?.length) caveats.push('Moments are not carried over. Markers show where they were.');

  const total = Math.max(1, frame(lengthOf(edit)));
  return {
    otio: otio(edit.name, tracks, notes),
    xml: xmeml(edit.name, size.width, size.height, total, tracks, notes),
    ...(captions.length && { captions: writeCaptions(captions, 'srt') }),
    ...(titles.length && { titles: writeCaptions(titles, 'srt') }),
    notes: caveats,
  };
}
