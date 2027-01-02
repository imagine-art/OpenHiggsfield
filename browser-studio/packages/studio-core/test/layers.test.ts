import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { addClip, addLayer, asset, changeLayer, editSources, exportEditBundle, interchange, keep, layerBox, layerOpacity, layerRows, lengthOf, newEdit, raiseLayer, readEditBundle, removeItem, removePauses, splitLayer, type Edit } from '../src/index.ts';

const film = (length = 10) => addClip(newEdit(), { assetId: 'film', kind: 'video', name: 'Film', length, full: length });
const logo = { assetId: 'logo', kind: 'image' as const, name: 'Logo', full: 60, ratio: 2 };
const talk = { assetId: 'talk', kind: 'video' as const, name: 'Talk', full: 6, ratio: 16 / 9 };
const layer = (e: Edit, i = 0) => e.layers![i]!;

describe('layers', () => {
  it('fills the rest of the film without making it longer', () => {
    expect(layer(addLayer(film(), logo, 2))).toMatchObject({ start: 2, length: 8 });
    expect(layer(addLayer(film(), talk, 2))).toMatchObject({ start: 2, length: 6 });
    expect(layer(addLayer(film(), talk, 7))).toMatchObject({ start: 7, length: 3 });
    expect(lengthOf(addLayer(film(), logo, 10))).toBe(13);
  });
  it('keeps a layer inside its file and its frame', () => {
    const e = addLayer(film(), talk, 0); const { id } = layer(e);
    expect(layer(changeLayer(e, id, { from: 4, length: 9 }))).toMatchObject({ from: 4, length: 2 });
    expect(layer(changeLayer(e, id, {}, { x: -20, width: 400, opacity: 0 })).place).toMatchObject({ x: 0, width: 100, opacity: 10 });
    expect(changeLayer(e, 'other', { start: 3 })).toBe(e);
  });
  it('cuts a layer in two at the same source moment, and deletes one part', () => {
    const e = addLayer(film(), talk, 1);
    const cut = splitLayer(changeLayer(e, layer(e).id, { from: 1, fadeIn: 1, fadeOut: 1 }), layer(e).id, 3);
    expect(cut.layers).toMatchObject([{ start: 1, length: 2, from: 1, fadeIn: 1 }, { start: 3, length: 3, from: 3, fadeOut: 1 }]);
    expect(layer(cut).fadeOut).toBeUndefined();
    expect(splitLayer(cut, layer(cut).id, 1.1)).toBe(cut);
    expect(removeItem(cut, layer(cut).id).layers).toHaveLength(1);
  });
  it('places a circle as a square box and fades with the layer', () => {
    const e = addLayer(film(), talk, 0);
    const round = layer(changeLayer(e, layer(e).id, { fadeIn: 1, fadeOut: 1 }, { x: 50, y: 50, width: 25, shape: 'circle', opacity: 80 }));
    expect(layerBox(round, 1600, 900)).toEqual({ left: 600, top: 250, width: 400, height: 400 });
    expect([0, .5, 3, 5.5].map(t => layerOpacity(round, t))).toEqual([0, .4, .8, .4]);
  });
  it('shows overlapping layers in separate rows, with the one on top first', () => {
    const e = addLayer(addLayer(addLayer(film(), logo, 0), talk, 2), { ...logo, name: 'End' }, 9);
    expect(layerRows(e.layers!).map(row => row.map(l => l.name))).toEqual([['Talk', 'End'], ['Logo']]);
    expect(raiseLayer(e, layer(e).id, 1).layers!.map(l => l.name)).toEqual(['Talk', 'Logo', 'End']);
    expect(raiseLayer(e, layer(e).id, -1)).toBe(e);
  });
  it('closes up with the film when pauses are removed', () => {
    const e = addLayer(addLayer(film(), logo, 0), talk, 2);
    const after = removePauses(e, [{ start: 4, end: 5 }], new Set());
    expect(after.layers).toMatchObject([{ name: 'Logo', start: 0, length: 9 }, { name: 'Talk', start: 2, length: 2, from: 0 }, { name: 'Talk', start: 4, length: 3, from: 3 }]);
  });
});

it('carries layers and their files in a shared timeline', async () => {
  const [a, b, c] = await Promise.all([keep(new Blob(['film'], { type: 'video/mp4' })), keep(new Blob(['mark'], { type: 'image/png' })), keep(new Blob(['talk!'], { type: 'video/mp4' }))]);
  let e = addClip(newEdit('Shared'), { assetId: a!, kind: 'video', name: 'Film', length: 10, full: 10 });
  e = addLayer(addLayer(e, { ...logo, assetId: b! }, 1), { ...talk, assetId: c! }, 2);
  e = changeLayer(e, layer(e, 1).id, { fadeIn: .5, fadeOut: .5, volume: .4 }, { shape: 'circle', x: 20 });
  expect((await editSources(e)).map(f => f.id)).toEqual([a, b, c]);
  const shared = await readEditBundle(await exportEditBundle(e));
  expect(shared).toMatchObject({ files: 3, clips: 1, layers: 2 });
  const copy = await shared.importCopy();
  const plain = (list: Edit['layers']) => list!.map(({ id: _id, assetId: _asset, framing: _framing, ...rest }) => rest);
  expect(plain(copy.layers)).toEqual(plain(e.layers));
  expect(await (await asset(layer(copy, 1).assetId))!.text()).toBe('talk!');
  const broken = { ...e, layers: e.layers!.map(l => ({ ...l, place: { ...l.place, width: 900 } })) };
  await expect(exportEditBundle(broken)).rejects.toThrow('incomplete or uses an unsupported');
});

it('gives other editors layers on their own tracks with a marker for the placement', () => {
  const e = addLayer(addLayer(film(), logo, 0), talk, 2);
  const size = { width: 640, height: 360 };
  const out = interchange(e, new Map([['film', { path: 'media/1.mp4', hasAudio: true, ...size }], ['logo', { path: 'media/2.png', hasAudio: false, ...size }], ['talk', { path: 'media/3.mp4', hasAudio: true, ...size }]]), size);
  const tracks = JSON.parse(out.otio).tracks.children.map((t: { name: string; kind: string }) => t.name + ' ' + t.kind);
  expect(tracks).toEqual(['Picture Video', 'Clip sound Audio', 'Layer 1 Video', 'Layer 2 Video', 'Layer sound 1 Audio']);
  expect(out.xml).toContain('Layer: Talk');
  expect(out.notes.join()).toContain('Layers arrive on their own video tracks');
});
