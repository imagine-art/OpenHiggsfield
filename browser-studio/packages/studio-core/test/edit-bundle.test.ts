import 'fake-indexeddb/auto';
import { expect, it } from 'vitest';
import { addClip, asset, changeClip, edits, exportEditBundle, keep, newEdit, previewAsset, readEditBundle, saveAnimatic, setTransition, splitAt } from '../src/index.ts';
import { readOne } from '../src/database.ts';

it('keeps each temporary animatic source once and reuses an existing timeline after export', async () => {
  const picture = previewAsset(new Blob(['pixels'], { type: 'image/png' }));
  const recording = await keep(new Blob(['spoken'], { type: 'audio/wav' }));
  const clip = { kind: 'image' as const, name: 'Frame', assetId: picture.id, full: 2, length: 2 };
  const frames = addClip(addClip(newEdit(), clip), clip);
  const mixed = addClip(frames, { kind: 'audio', name: 'Spoken', assetId: recording, full: 9, length: 2 });
  const saved = await saveAnimatic(mixed);
  picture.release();
  expect(saved.clips[0]!.assetId).toBe(saved.clips[1]!.assetId);
  expect(saved.clips[0]!.assetId).not.toBe(picture.id);
  expect(saved.sounds[0]!.assetId).toBe(recording);
  expect(await (await asset(saved.clips[0]!.assetId))!.text()).toBe('pixels');
  expect(await saveAnimatic(mixed)).toBe(saved);
  await expect(saveAnimatic(frames)).resolves.toBe(saved);
  const expired = addClip(newEdit(), clip);
  await expect(saveAnimatic(expired)).rejects.toThrow('preview file is missing');
  expect(edits.find(expired.id)).toBeUndefined();
});

async function example() {
  const still = await keep(new Blob(['pixels'], { type: 'image/png' }));
  const audio = await keep(new Blob(['quiet'], { type: 'audio/wav' }));
  const video = await keep(new Blob(['video'], { type: 'video/mp4' }));
  const picture = { kind: 'image' as const, length: 3, full: 60, name: 'Image', assetId: still };
  let edit = addClip(addClip(newEdit('☀️ Film 東京'), picture), picture);
  edit = addClip(edit, { name: 'Voice', kind: 'audio', full: 6, length: 3, assetId: audio });
  edit = addClip(edit, { name: 'Motion', kind: 'video', full: 7, length: 4, assetId: video });
  edit = setTransition(edit, 0, 'fade', 0.8);
  edit.clips[0]!.framing = { mode: 'blur', x: 8, y: 75, zoom: 135 };
  edit.sounds[0]!.start = 1.25;
  edit.sounds[0]!.from = 2;
  edit.sounds[0]!.volume = 0.3;
  edit.clips[2]!.from = 1.75;
  edit.captions = [{ id: 'a', text: 'Caption', start: 1, length: 1.5 }];
  edit.captionStyle = 'yellow';
  edit.titles = [{ id: 'b', text: 'Intro', start: 0, length: 0.8 }];
  edit.aspect = '9:16';
  return edit;
}
it('round-trips subject tracking with corrections and rejects unordered or out-of-bounds samples', async () => {
  const edit = await example();
  const frame = edit.clips[2]!.framing = { mode: 'fill', x: 50, y: 50, zoom: 120,
    track: [{ time: 0, x: 30, y: 50, manual: true }, { time: 1, x: 70, y: 30, cut: true }] };
  const preview = await readEditBundle(await exportEditBundle(edit));
  const copy = await preview.importCopy();
  expect(copy.clips[2]!.framing).toEqual(frame);
  frame.track[1]!.time = 0;
  await expect(exportEditBundle(edit)).rejects.toThrow('incomplete');
  frame.track[1]!.time = 9;
  await expect(exportEditBundle(edit)).rejects.toThrow('incomplete');
});

it('keeps a clip speed and refuses one that reads past the source', async () => {
  const edit = await example(); const clip = edit.clips[2]!;
  Object.assign(clip, { speed: 2, length: 2.5 });
  const copy = await (await readEditBundle(await exportEditBundle(edit))).importCopy();
  expect(copy.clips[2]).toMatchObject({ speed: 2, length: 2.5 });
  clip.length = 3;
  await expect(exportEditBundle(edit)).rejects.toThrow('incomplete');
  Object.assign(clip, { speed: 9, length: .1 });
  await expect(exportEditBundle(edit)).rejects.toThrow('incomplete');
});

it('keeps fades and lowering on sounds, and refuses them elsewhere', async () => {
  const edit = await example();
  const shape = { fadeIn: 1, fadeOut: 0.5, lower: 12 };
  Object.assign(edit.sounds[0]!, shape);
  const copy = await (await readEditBundle(await exportEditBundle(edit))).importCopy();
  expect(copy.sounds[0]).toMatchObject(shape);
  expect('lower' in copy.clips[0]!).toBe(false);
  edit.sounds[0]!.lower = 90;
  await expect(exportEditBundle(edit)).rejects.toThrow('incomplete');
  edit.sounds[0]!.lower = undefined;
  edit.clips[0]!.fadeIn = 1;
  await expect(exportEditBundle(edit)).rejects.toThrow('incomplete');
});

it('keeps the export loudness, leaves older files without one and refuses an unknown target', async () => {
  const edit = await example();
  const plain = await (await readEditBundle(await exportEditBundle(edit))).importCopy();
  expect(plain).not.toHaveProperty('loudness');
  for (const loudness of ['peak', -14] as const) {
    const copy = await (await readEditBundle(await exportEditBundle({ ...edit, loudness }))).importCopy();
    expect(copy.loudness).toBe(loudness);
  }
  await expect(exportEditBundle({ ...edit, loudness: 3 as never })).rejects.toThrow('incomplete');
});

it('previews a self-contained timeline without changing the edit shelf or copying duplicate media', async () => {
  const edit = await example();
  const count = edits.items.get().length;
  const file = await exportEditBundle(edit);
  const preview = await readEditBundle(file);
  expect(preview).toMatchObject({ files: 3, clips: 3, sounds: 1, captions: 1, titles: 1, name: edit.name });
  expect(edits.items.get()).toHaveLength(count);
  expect(await file.text()).not.toContain(edit.clips[0]!.assetId);
});
it('restores the source bytes, trims, audio, crop, transitions, titles and captions under fresh ids', async () => {
  const before = await example();
  const report = await readEditBundle(await exportEditBundle(before));
  const copy = await report.importCopy();
  expect(copy.id).not.toBe(before.id);
  expect(copy.clips[0]!.assetId).not.toBe(before.clips[0]!.assetId);
  expect(copy.clips[0]!.assetId).toBe(copy.clips[1]!.assetId);
  expect(copy.clips[0]!.transition).toEqual({ to: copy.clips[1]!.id, length: 0.8, kind: 'fade' });
  expect(copy.clips[1]!.start).toBe(2.2);
  expect(copy.clips[0]!.framing).toEqual(before.clips[0]!.framing);
  expect(copy.clips[2]!.from).toBe(1.75);
  expect(copy.sounds[0]).toMatchObject({ from: 2, start: 1.25, length: 3, volume: 0.3 });
  expect(copy).toMatchObject({ captionStyle: 'yellow', aspect: '9:16', titles: [{ text: 'Intro' }], captions: [{ text: 'Caption' }] });
  const media = [copy.clips[0]!, copy.clips[2]!, copy.sounds[0]!];
  expect(await Promise.all(media.map(async clip => (await asset(clip.assetId))?.text()))).toEqual(['pixels', 'video', 'quiet']);
  expect(await readOne<{ _revision: number }>('edits', copy.id)).toMatchObject({ _revision: 0 });
  await edits.save({ ...copy, name: 'Imported update' });
  expect(await readOne<{ name: string; _revision: number }>('edits', copy.id))
    .toMatchObject({ name: 'Imported update', _revision: 1 });
});
it('rejects missing source files instead of sharing dead references', async () => {
  const edit = await example();
  edit.clips[0]!.assetId = 'asset_absent';
  await expect(exportEditBundle(edit)).rejects.toThrow(/missing/);
});
it('rejects damaged or foreign media bundles before writing', async () => {
  const file = await exportEditBundle(await example());
  await expect(readEditBundle(file.slice(0, file.size - 1))).rejects.toThrow(/incomplete/);
  await expect(readEditBundle(new Blob(['anything']))).rejects.toThrow(/incomplete/);
  await expect(readEditBundle(new Blob([file, 'trailing data']))).rejects.toThrow(/incomplete/);
});
it('rejects unsupported media types and inconsistent tracks', async () => {
  const edit = await example();
  edit.clips[0]!.assetId = await keep(new Blob(['test'], { type: 'text/html' }));
  await expect(exportEditBundle(edit)).rejects.toThrow(/unsupported/);
  edit.clips[0]!.assetId = edit.sounds[0]!.assetId;
  await expect(exportEditBundle(edit)).rejects.toThrow(/unsupported/);
});
it('keeps ordered moment settings under fresh ids in portable timelines', async () => {
  const edit = await example();
  const m = { id: 'private_id', kind: 'light' as const, start: 1, length: 1.25, strength: -40, x: 30, y: 60, fade: 15 };
  edit.moments = [m, { ...m, kind: 'camera', id: 'private_camera' }];
  const file = await exportEditBundle(edit);
  expect(await file.text()).not.toContain('private_');
  const next = await (await readEditBundle(file)).importCopy();
  expect(next.moments).toEqual(edit.moments.map(effect => ({ ...effect, id: expect.any(String) })));
  expect(next.moments![0]!.id).not.toBe(next.moments![1]!.id);
});

it('rejects unknown effects and out-of-range fields before writing a timeline', async () => {
  const edit = await example();
  const m = { id: 'local', kind: 'angle' as const, start: 0, length: 2, strength: 55, x: 50, y: 50, fade: 0 };
  edit.moments = [{ ...m, kind: 'invalid' as 'angle' }];
  await expect(exportEditBundle(edit)).rejects.toThrow(/unsupported/);
  edit.moments = [{ ...m, fade: 80 }];
  await expect(exportEditBundle(edit)).rejects.toThrow(/unsupported/);
});

it('remaps animatic audio and captions to the copy of their picture', async () => {
  const edit = await example();
  const shotId = edit.clips[1]!.id;
  edit.sounds[0]!.follow = { shotId, delay: 0.25 };
  edit.captions![0]!.shotId = shotId;
  const preview = await readEditBundle(await exportEditBundle(edit));
  const copy = await preview.importCopy();
  expect(copy.clips[1]!.id).not.toBe(shotId);
  expect(copy.sounds[0]!.follow).toEqual({ shotId: copy.clips[1]!.id, delay: 0.25 });
  expect(copy.captions![0]!.shotId).toBe(copy.clips[1]!.id);
});

it('reopens a split shot with its delayed recording still silent until extended', async () => {
  const edit = await example();
  const shot = edit.clips[1]!;
  edit.sounds[0]!.follow = { shotId: shot.id, delay: 2.5 };
  const trimmed = changeClip(edit, shot.id, { length: 2 });
  const cut = splitAt(trimmed, shot.id, shot.start + 1);
  const copy = await (await readEditBundle(await exportEditBundle(cut))).importCopy();
  const tail = copy.clips[2]!;
  expect(copy.sounds).toMatchObject([{ start: shot.start + 2, length: 0 }]);
  const extended = changeClip(copy, tail.id, { length: 2 });
  expect(extended.sounds).toMatchObject([{ start: shot.start + 2.5, length: 0.5, from: 2 }]);
  expect(await (await asset(extended.sounds[0]!.assetId))!.text()).toBe('quiet');
});
