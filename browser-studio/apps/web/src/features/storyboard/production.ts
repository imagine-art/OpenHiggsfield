import { strFromU8, strToU8, unzipSync, Zip, ZipPassThrough } from 'fflate';
import { FRAMINGS, type Shot } from '@openhiggsfield/contracts';
import { MOVES } from '@openhiggsfield/catalog';
import { newShot, toCsv } from '@openhiggsfield/studio-core';
import { ending, picture, toMedia, type Media } from '../../kit/media.ts';
import { storyProject } from './plan.ts';
import type { StoryDraft } from './draft.ts';

// Include current cast, pictures and audio only. Keep discarded takes, private
// browser IDs and temporary URLs out of files meant for collaborators.
export async function productionZip(board: StoryDraft) {
  const parts: Blob[] = [];
  const zip = new Zip((error, bytes) => {
    if (error) throw error;
    parts.push(new Blob([Uint8Array.from(bytes)]));
  });
  async function add(path: string, content: Blob | string) {
    const entry = new ZipPassThrough(path);
    zip.add(entry);
    if (typeof content === 'string') entry.push(strToU8(content), true);
    else {
      const reader = content.stream().getReader();
      try {
        while (true) {
          const {value, done} = await reader.read();
          if (done) break;
          entry.push(value);
        }
        entry.push(new Uint8Array(0), true);
      } finally { reader.releaseLock(); }
    }
    return path;
  }
  async function media(prefix: string, file?: Media) {
    if (!file) return;
    const type = file.blob.type.split(';')[0]!;
    const ext = type === 'image/gif' || type === 'image/avif' ? type.slice(6) :
      type === 'audio/x-wav' ? 'wav' : type === 'audio/ogg' ? 'ogg' : ending(type);
    return { path: await add(prefix + '.' + ext, file.blob), name: file.name, type };
  }
  async function audio(prefix: string, key: string) {
    const track = board.sounds[key];
    if (!track) return;
    const {file, ...mix} = track;
    return { ...mix, source: await media(prefix, file) };
  }
  const {title, look, aspect, mode, count, text} = board;
  const refs = [], shots = [];
  for (const [index, file] of board.refs.entries()) {
    refs.push({...await media('cast/reference-' + (index+1), file), guide:file.url === board.guideId});
  }
  for (const [index, shot] of board.shots.entries()) {
    const prefix = 'shots/' + (index+1);
    shots.push({
      title:shot.title, action:shot.action, framing:shot.framing, move:shot.move, speed:shot.speed,
      durationSec:shot.durationSec, still:await media(prefix, board.images[shot.id]),
      audio:await audio(prefix + '-audio', shot.id),
    });
  }
  const soundtrack = await audio('soundtrack','score');
  await add('script.txt',text);
  await add('shot-list.csv',toCsv(storyProject(title,aspect,look,board.shots,[])));
  await add('storyboard.json', JSON.stringify({title,look,aspect,mode,count,refs,shots,soundtrack}, null, 2));
  zip.end();
  return new Blob(parts, {type:'application/zip'});
}

interface Source {
  path: string;
  type: string;
  name: string;
  guide?: boolean;
}
interface Track {
  source: Source;
  volume: number;
  delay: number;
}
interface Manifest extends Pick<StoryDraft, 'title' | 'look' | 'aspect' | 'mode' | 'count'> {
  shots: (Pick<Shot, 'title' | 'action' | 'framing' | 'move' | 'speed' | 'durationSec'> & { still?: Source; audio?: Track })[];
  refs: Source[];
  soundtrack?: Track;
}

export async function soundDuration(blob: Blob) {
  const context = new OfflineAudioContext(1, 1, 48000);
  const audio = await context.decodeAudioData(await blob.arrayBuffer());
  if (!Number.isFinite(audio.duration) || audio.duration < .001) throw Error('This recording is empty. Choose another sound file.');
  return audio.duration;
}

/** Reopen the production ZIP without binding any imported value to a local asset ID. */
export async function readProduction(file: File): Promise<StoryDraft> {
  const incomplete = () => Error('This storyboard is incomplete. Choose a ZIP made with Export production files.');
  const attached: Media[] = [];
  try {
    const entries = new Set<string>();
    let size = 0;
    const zip = unzipSync(new Uint8Array(await file.arrayBuffer()), { filter(entry) {
      size += entry.originalSize;
      if (size > file.size || entry.compression !== 0 || entries.has(entry.name) ||
          !/^(storyboard\.json|shot-list\.csv|script\.txt|(cast\/reference-[1-4]|shots\/[1-8](-audio)?|soundtrack)\.[a-z0-9]+)$/.test(entry.name))
        throw incomplete();
      entries.add(entry.name);
      return true;
    } });
    if (!zip['storyboard.json'] || !zip['script.txt']) throw incomplete();
    const info: Manifest = JSON.parse(strFromU8(zip['storyboard.json']));
    if (!info || typeof info.title !== 'string' || typeof info.look !== 'string' ||
        !['auto', 'manual'].includes(info.mode) || !['16:9', '9:16', '1:1'].includes(info.aspect) ||
        !Number.isInteger(info.count) || info.count < 1 || info.count > 8 ||
        !Array.isArray(info.shots) || !info.shots.length || info.shots.length > 8 ||
        !Array.isArray(info.refs) || info.refs.length > 4) throw incomplete();
    const { title, look, aspect, mode, count } = info;
    const draft: StoryDraft = {
      title, look, aspect, mode, count, text: strFromU8(zip['script.txt']),
      shots: [], images: {}, sounds: {}, refs: [], guideId: '', previous: {},
    };
    async function media(source: Source, prefix: string, kind: 'audio' | 'image') {
      if (typeof source?.path !== 'string' || typeof source.type !== 'string' || typeof source.name !== 'string' ||
        !source.path.startsWith(prefix + '.') || !source.type.startsWith(kind + '/')) throw incomplete();
      const bytes = zip[source.path];
      if (!bytes?.length) throw incomplete();
      const blob = new Blob([Uint8Array.from(bytes)], { type: source.type });
      const value = toMedia(blob, source.name);
      attached.push(value);
      if (kind === 'image') (await picture(blob)).close();
      return value;
    }
    async function audio(track: Track, prefix: string, id: string) {
      const { volume, delay } = track;
      if (!Number.isFinite(volume) || volume < 0 || volume > 1 || !Number.isFinite(delay) || delay < 0 || delay > 96) throw incomplete();
      const file = await media(track.source, prefix, 'audio');
      draft.sounds[id] = { file, delay, volume, full: await soundDuration(file.blob) };
    }
    for (const [i, source] of info.refs.entries()) {
      const ref = await media(source, 'cast/reference-' + (i+1), 'image');
      draft.refs.push(ref);
      if (source.guide === true) draft.guideId = ref.url;
    }
    for (const [i, frame] of info.shots.entries()) {
      const { title, action, framing, move, speed, durationSec } = frame;
      if (typeof title !== 'string' || typeof action !== 'string' || !FRAMINGS.includes(framing) ||
          !MOVES.some(option => option.id === move) || !Number.isFinite(speed) || speed < .25 || speed > 2 ||
          !Number.isInteger(durationSec) || durationSec < 1 || durationSec > 12) throw incomplete();
      const shot = newShot({ title, action, framing, move, speed, durationSec });
      draft.shots.push(shot);
      const prefix = 'shots/' + (i+1);
      if (frame.still) draft.images[shot.id] = await media(frame.still, prefix, 'image');
      if (frame.audio) await audio(frame.audio, prefix + '-audio', shot.id);
    }
    if (info.soundtrack) await audio(info.soundtrack, 'soundtrack', 'score');
    return draft;
  } catch {
    for (const media of attached) URL.revokeObjectURL(media.url);
    throw incomplete();
  }
}
