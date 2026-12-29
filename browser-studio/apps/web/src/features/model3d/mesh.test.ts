// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { AnimationMixer, Mesh, SkinnedMesh, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { compose, dispose, exportGLB, inspect, readGLB } from './mesh.ts';
import { deleteNamed, fresh, loadNamed, move, names, reopen, revise, saveNamed, store } from './project.ts';

describe('3D desk', () => {
  it('weights each vertex between real joints and moves the surface rather than the camera', () => {
    const { root, clips } = compose({ ...fresh().current, bones: 6, motion: 'bend' }, {});
    const mesh = root.children.find((part): part is SkinnedMesh => part instanceof SkinnedMesh)!;
    const weights = mesh.geometry.getAttribute('skinWeight');
    const ids = mesh.geometry.getAttribute('skinIndex');
    for (let i = 0; i < weights.count; i += 257) {
      expect(weights.getX(i) + weights.getY(i)).toBeCloseTo(1);
      expect(ids.getY(i)).toBeLessThan(6);
    }
    const position = mesh.geometry.getAttribute('position');
    let rim = 0;
    for (let i = 1; i < position.count; i++) if (position.getY(i) > position.getY(rim)) rim = i;
    const vertex = () => mesh.getVertexPosition(rim, new Vector3());
    const foot = () => mesh.getVertexPosition(0, new Vector3());
    const anchor = foot();
    const original = vertex();
    const mixer = new AnimationMixer(root);
    mixer.clipAction(clips[0]!).play();
    mixer.setTime(1);
    root.updateMatrixWorld(true);
    expect(vertex().distanceTo(original)).toBeGreaterThan(0.05);
    expect(foot().distanceTo(anchor)).toBeLessThan(0.0001);
    mixer.setTime(4);
    root.updateMatrixWorld(true);
    expect(vertex().distanceTo(original)).toBeLessThan(0.0001);
    dispose(root);
  });
  it('preserves size, surface tint, skeleton and animation through a real binary glTF round trip', async () => {
    const model = { ...fresh().current, tint: '#b735a2', height: 140, width: 78, bones: 5, motion: 'twist' as const };
    const result = await exportGLB(model, {});
    expect(new DataView(result.data).getUint32(0, true)).toBe(0x46546c67);
    const { root, clips } = result.preview;
    expect(inspect(root).bones).toBe(5);
    expect(inspect(root).size.y).toBeCloseTo(2.8);
    expect(clips[0]!.duration).toBe(4);
    expect(clips[0]!.tracks).toHaveLength(4);
    root.traverse(node => { if (node instanceof Mesh) expect(node.material.color.getHexString()).toBe('b735a2'); });
    dispose(root, true);
  });
  it('rejects truncated and external-reference files before loading', async () => {
    await expect(readGLB(new ArrayBuffer(10))).rejects.toThrow();
    const json = new TextEncoder().encode(JSON.stringify({ buffers: [{ uri: 'https://example.org/file' }] }));
    const data = new Uint8Array(20 + json.length);
    const view = new DataView(data.buffer);
    [0x46546c67, 2, data.length, json.length, 0x4e4f534a].forEach((value, i) => view.setUint32(i * 4, value, true));
    data.set(json, 20);
    await expect(readGLB(data.buffer)).rejects.toThrow(/inside/);
  });
  it('retains reversible edits between sessions and clears obsolete redo choices', async () => {
    let doc = revise(fresh(), { bones: 4 });
    doc = revise(doc, { motion: 'bend' });
    doc = revise(doc, { degrees: 40 });
    doc = revise(doc, { degrees: 42 }, true);
    doc.view.position = [1, 2, 3];
    await store(doc);
    const restored = await reopen();
    expect(restored).toEqual(doc);
    const prior = move(restored, 'past');
    expect(prior.current.degrees).toBe(25);
    expect(move(prior, 'future').current.degrees).toBe(42);
    expect(revise(prior, { degrees: 30 }).future).toEqual([]);
  });
  it('restores a named snapshot without losing other versions or the current draft', async () => {
    const a = revise(fresh(), { height: 123 });
    const b = { ...revise(a, { height: 139 }), name: 'Second', tab: 'animate' as const };
    await saveNamed(a);
    await saveNamed(b);
    await store(revise(b, { height: 162 }));
    expect(await names()).toEqual(['Coastal kiln', 'Second']);
    expect(await loadNamed(a.name)).toEqual(a);
    expect(await loadNamed(b.name)).toEqual(b);
    expect((await reopen()).current.height).toBe(162);
    await deleteNamed('Second');
    expect(await names()).toEqual(['Coastal kiln']);
    expect((await reopen()).current.height).toBe(162);
  });
  it('embeds a full turn as an independently playable clip, even without a rig', async () => {
    const { preview } = await exportGLB({ ...fresh().current, motion: 'spin' }, {});
    const mixer = new AnimationMixer(preview.root);
    mixer.clipAction(preview.clips[0]!).play();
    mixer.setTime(1);
    const object = preview.root.getObjectByName('Object')!;
    expect(new Vector3(0, 0, 1).applyQuaternion(object.quaternion).x).toBeCloseTo(1);
    dispose(preview.root);
  });
});
