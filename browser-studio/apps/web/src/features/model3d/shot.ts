import {
  AnimationClip, DirectionalLight, Euler, Group, PerspectiveCamera, QuaternionKeyframeTrack,
  Vector3, VectorKeyframeTrack, type KeyframeTrack,
} from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { compose, dispose, loadInput, readGLB, releaseInput, type Input } from './mesh.ts';
import { initial, type Asset, type Model, type View } from './project.ts';

export type Tool = 'translate' | 'rotate' | 'scale' | 'camera';
export interface Pose { position: number[]; rotation: number[]; target: number[] }
export interface Actor {
  id: string;
  name: string;
  file?: Asset; // No file means a live instance of the object on the Finish and Animate tabs.
  position: number[];
  rotation: number[];
  scale: number[];
}
export interface Layout { actors: Actor[]; camera: Pose; keys: Pose[] }

export function startScene(view: View, size: number): Layout {
  const camera = new PerspectiveCamera();
  const target = view.target ?? [0, 0, 0];
  if (view.position) camera.position.fromArray(view.position);
  else camera.position.set(0.4, 0.24, 1).normalize().multiplyScalar(size * 1.8);
  camera.lookAt(new Vector3().fromArray(target));
  return {
    actors: [{ id: 'main', name: 'Studio object', position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] }],
    camera: { position: camera.position.toArray(), rotation: camera.quaternion.toArray(), target },
    keys: [],
  };
}

// The preview and the GLB use the same timed, shortest-path quaternion tracks.
export function cameraPath(layout: Layout, seconds: number) {
  const keys = layout.keys;
  const start = keys[0] ?? layout.camera;
  if (keys.length < 2) return { start, tracks: [], at: (_time: number) => start };
  const times = keys.map((_, index) => seconds * index / (keys.length - 1));
  const position = new VectorKeyframeTrack('Shot.position', times, keys.flatMap(key => key.position));
  const rotation = new QuaternionKeyframeTrack('Shot.quaternion', times, keys.flatMap(key => key.rotation));
  const target = new VectorKeyframeTrack('Focus.position', times, keys.flatMap(key => key.target));
  const [eye, turn, aim] = [position, rotation, target].map(track => track.InterpolantFactoryMethodLinear());
  return {
    start, tracks: [position, rotation],
    at: (time: number): Pose => ({
      position: Array.from(eye!.evaluate(time)), rotation: Array.from(turn!.evaluate(time)), target: Array.from(aim!.evaluate(time)),
    }),
  };
}

export const shotLights = [
  { color: 0xffecd5, intensity: 2.4, position: [3, 4, 3] },
  { color: 0x9fe5ff, intensity: 2.9, position: [-2, 1, -2] },
  { color: 0xe6efff, intensity: 1.2, position: [-2, 4, 2] },
];

export async function prepareActor(model: Model, input: Input, file?: Asset) {
  const source = file ? initial({ type: 'object', origin: 'Import', mesh: file }) : model;
  const data = file ? await loadInput(source.source) : input;
  try {
    const { root, clips } = compose(source, data);
    return { root, clips, release: () => { dispose(root); if (file) releaseInput(data); } };
  } catch (error) {
    if (file) releaseInput(data);
    throw error;
  }
}

async function pack(root: Group, animations: AnimationClip[]) {
  const bytes = await new GLTFExporter().parseAsync(root, { binary: true, animations });
  if (!(bytes instanceof ArrayBuffer)) throw Error('Could not pack the scene.');
  return bytes;
}

// Pass only the studio's self-contained, re-encoded meshes to the scene editor.
export async function actorFile(model: Model, input: Input, file?: Asset) {
  const actor = await prepareActor(model, input, file);
  try {
    return new Blob([await pack(actor.root, actor.clips)], { type: 'model/gltf-binary' });
  } finally { actor.release(); }
}

export async function exportScene(model: Model, input: Input, layout: Layout, aspect: number) {
  const world = new Group();
  const path = cameraPath(layout, model.seconds);
  const camera = new PerspectiveCamera(38, aspect, 0.01, 10000);
  camera.name = 'Shot';
  camera.position.fromArray(path.start.position);
  camera.quaternion.fromArray(path.start.rotation);
  world.add(camera);
  for (const settings of shotLights) {
    const light = new DirectionalLight(settings.color, settings.intensity);
    light.position.fromArray(settings.position);
    light.lookAt(0, 0, 0);
    light.add(light.target);
    light.target.position.set(0, 0, -1);
    world.add(light);
  }
  const tracks: KeyframeTrack[] = [...path.tracks];
  const releases: (() => void)[] = [];
  try {
    for (const [index, actor] of layout.actors.entries()) {
      const { root, clips, release } = await prepareActor(model, input, actor.file);
      releases.push(release);
      const group = new Group();
      group.name = actor.name;
      group.position.fromArray(actor.position);
      group.quaternion.setFromEuler(new Euler().setFromVector3(new Vector3().fromArray(actor.rotation).multiplyScalar(Math.PI / 180), 'ZYX'));
      group.scale.fromArray(actor.scale);
      const prefix = 'Part_' + index + '_';
      root.traverse(node => { node.name = prefix + node.name; });
      for (const clip of clips) for (const track of clip.tracks) {
        track.name = prefix + track.name;
        tracks.push(track);
      }
      group.add(root);
      world.add(group);
    }
    const bytes = await pack(world, tracks.length ? [new AnimationClip('Take', model.seconds, tracks)] : []);
    const reopened = await readGLB(bytes);
    try {
      if (reopened.cameras.length !== 1 || (reopened.animations[0]?.tracks.length ?? 0) !== tracks.length) {
        throw Error('The camera or motion was lost. Try exporting a smaller scene.');
      }
    } finally { dispose(reopened.scene, true); }
    return new Blob([bytes], { type: 'model/gltf-binary' });
  } finally { releases.forEach(release => release()); }
}
