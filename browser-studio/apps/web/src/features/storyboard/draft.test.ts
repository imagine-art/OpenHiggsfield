import 'fake-indexeddb/auto';
import { strFromU8, unzipSync } from 'fflate';
import { expect, it } from 'vitest';
import { toMedia } from '../../kit/media.ts';
import { files, initialStory, readStory, saveStory } from './draft.ts';
import { productionZip } from './production.ts';

function board() {
  const draft = initialStory(true);
  const id = draft.shots[0]!.id;
  draft.refs = [toMedia(new Blob(['reference'], {type:'image/jpeg'}), 'cast.jpg')];
  draft.guideId = draft.refs[0]!.url;
  draft.images[id] = toMedia(new Blob(['current'], {type:'image/png'}), 'shot.png', 'private-id');
  draft.previous[id] = toMedia(new Blob(['old'], {type:'image/png'}), 'old.png');
  draft.sounds[id] = {
    file:toMedia(new Blob(['voice'], {type:'audio/wav'}), 'voice.wav'), volume:.54, delay:.3, full:9
  };
  return draft;
}
function close(draft: ReturnType<typeof board>) {
  for (const file of files(draft)) URL.revokeObjectURL(file.url);
}

it('restores a selected guide, current and previous picture, sound, timing and mix independently of library files', async () => {
  const original = board();
  const id = original.shots[0]!.id;
  await saveStory(original);
  close(original);
  const copy = (await readStory())!;
  expect(copy.guideId).not.toBe(original.guideId);
  expect(copy.guideId).toBe(copy.refs[0]?.url);
  expect(copy.sounds[id]).toMatchObject({volume:.54, delay:.3, full:9});
  expect(await Promise.all(files(copy).map(file => file.blob.text()))).toEqual(['reference','current','old','voice']);
  expect(copy.shots).toEqual(original.shots);
  close(copy);
});

it('exports all selected sources and settings and omits discarded takes and browser identifiers', async () => {
  const draft = board();
  const bytes = unzipSync(new Uint8Array(await (await productionZip(draft)).arrayBuffer()));
  expect(strFromU8(bytes['cast/reference-1.jpg']!)).toBe('reference');
  expect(strFromU8(bytes['shots/1.png']!)).toBe('current');
  expect(strFromU8(bytes['shots/1-audio.wav']!)).toBe('voice');
  expect(strFromU8(bytes['script.txt']!)).toBe(draft.text);
  const json = strFromU8(bytes['storyboard.json']!);
  expect(json).not.toMatch(/private-id|old.png|blob:/);
  expect(JSON.parse(json).shots[0]).toMatchObject({audio:{delay:.3,volume:.54}, framing:draft.shots[0]!.framing});
  expect(JSON.parse(json).refs[0].guide).toBe(true);
  close(draft);
});
