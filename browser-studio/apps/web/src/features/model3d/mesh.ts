import {
  AnimationClip, Bone, Box3, BufferGeometry, CanvasTexture, Color, DoubleSide, Float32BufferAttribute,
  Group, InstancedMesh, LatheGeometry, LoadingManager, Material, MathUtils, Matrix4, Mesh,
  MeshStandardMaterial, PlaneGeometry, Quaternion, QuaternionKeyframeTrack, Skeleton, SkinnedMesh,
  SRGBColorSpace, Texture, Uint16BufferAttribute, Vector2, Vector3, type Object3D,
} from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { picture } from '../../kit/media.ts';
import type { Asset, Model, Source } from './project.ts';

export interface Piece { geometry: BufferGeometry; material: MeshStandardMaterial }
export interface Input { pieces?: Piece[]; relief?: HTMLCanvasElement; map?: CanvasTexture }
export interface Preview { root: Group; clips: AnimationClip[] }

export function inspect(root: Object3D) {
  const bones = new Set<Bone>(), maps = new Set<Texture>();
  let faces = 0, parts = 0;
  root.traverse(node => {
    if (!(node instanceof Mesh)) return;
    parts++;
    faces += (node.geometry.index?.count ?? node.geometry.getAttribute('position').count) / 3;
    if (node instanceof SkinnedMesh) node.skeleton.bones.forEach(bone => bones.add(bone));
    for (const m of [node.material].flat()) if (m.map) maps.add(m.map);
  });
  root.updateMatrixWorld(true);
  const bounds = new Box3().setFromObject(root, true);
  return { parts, faces, bones: bones.size, maps: maps.size, size: bounds.getSize(new Vector3()) };
}

function releaseMaterial(material: Material, textures: boolean) {
  if (textures) for (const value of Object.values(material)) if (value instanceof Texture) {
    value.dispose();
    if (typeof ImageBitmap !== 'undefined' && value.image instanceof ImageBitmap) value.image.close();
  }
  material.dispose();
}

export function dispose(root: Object3D, textures = false) {
  root.traverse(node => {
    if (node instanceof Mesh) {
      node.geometry.dispose();
      for (const m of [node.material].flat()) releaseMaterial(m, textures);
    }
    if (node instanceof SkinnedMesh) node.skeleton.dispose();
  });
}
export function releaseInput(input: Input) {
  input.map?.dispose();
  for (const piece of input.pieces ?? []) {
    piece.geometry.dispose();
    releaseMaterial(piece.material, true);
  }
}

/** Parse only self-contained glTF binary files. A dropped model must never initiate network requests. */
export async function readGLB(data: ArrayBuffer) {
  if (data.byteLength < 24 || data.byteLength > 80_000_000) throw Error('Choose a 3D file under 80 MB.');
  const bytes = new DataView(data);
  if (bytes.getUint32(0, true) !== 0x46546c67 || bytes.getUint32(4, true) !== 2 ||
      bytes.getUint32(8, true) !== data.byteLength || bytes.getUint32(16, true) !== 0x4e4f534a) {
    throw Error('Open a complete binary GLB file.');
  }
  const json = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 20, bytes.getUint32(12, true))));
  if ([...(json.images ?? []), ...(json.buffers ?? [])].some(item => item.uri != null)) {
    throw Error('Include all textures and shapes inside one GLB file.');
  }
  if (json.accessors?.some((a: { count: number }) => !Number.isSafeInteger(a.count) || a.count < 0 || a.count > 6_000_000)) {
    throw Error('This shape is too detailed. Export a simpler version first.');
  }
  const manager = new LoadingManager().setURLModifier(url => {
    if (!url.startsWith('blob:')) throw Error('Include textures inside the GLB file.');
    return url;
  });
  return new GLTFLoader(manager).parseAsync(data, '');
}

async function readPieces(mesh: Asset) {
  const { scene, animations } = await readGLB(await mesh.blob.arrayBuffer());
  const pieces: Piece[] = [];
  scene.updateMatrixWorld(true);
  let vertices = 0;
  try {
    scene.traverse(node => {
      if (!(node instanceof Mesh)) return;
      if (node instanceof SkinnedMesh || node instanceof InstancedMesh || animations.length ||
          node.morphTargetInfluences?.length || Array.isArray(node.material)) {
        throw Error('Choose a static model with no rig or animation. The editor adds its own joints.');
      }
      vertices += node.geometry.getAttribute('position').count;
      if (vertices > 1_500_000) throw Error('Reduce the number of points in the model before opening it.');
      const geometry = node.geometry.clone().applyMatrix4(node.matrixWorld);
      if (!geometry.getAttribute('normal')) geometry.computeVertexNormals();
      const material = node.material instanceof MeshStandardMaterial ? node.material.clone() :
        new MeshStandardMaterial({ color: node.material.color, map: node.material.map, vertexColors: node.material.vertexColors });
      pieces.push({ geometry, material });
    });
    if (!pieces.length) throw Error('Choose a GLB file that contains a solid surface.');
    return pieces;
  } catch (error) {
    releaseInput({ pieces });
    dispose(scene, true);
    throw error;
  } finally {
    // Clones own the material maps now.
    dispose(scene);
  }
}

async function raster(asset: Asset) {
  const bitmap = await picture(asset.blob);
  try {
    const canvas = document.createElement('canvas');
    const scale = Math.min(1, 4096 / Math.max(bitmap.width, bitmap.height));
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return canvas;
  } finally { bitmap.close(); }
}

export async function loadInput(source: Source, texture?: Asset): Promise<Input> {
  const input: Input = {};
  try {
    if (source.type === 'object') input.pieces = await readPieces(source.mesh);
    if (source.type === 'relief') input.relief = await raster(source.photo);
    const image = texture ? await raster(texture) : input.relief;
    if (image) {
      input.map = new CanvasTexture(image);
      input.map.colorSpace = SRGBColorSpace;
      // A GLB's original UVs start at the top left. Three's generated shapes start at the bottom left.
      input.map.flipY = source.type !== 'object';
    }
    return input;
  } catch (error) { releaseInput(input); throw error; }
}

function relief(photo: HTMLCanvasElement, height: number) {
  const scale = 2 / Math.max(photo.width, photo.height);
  const width = photo.width * scale, length = photo.height * scale;
  const sample = document.createElement('canvas');
  sample.width = Math.max(2, Math.round(width * 96));
  sample.height = Math.max(2, Math.round(length * 96));
  const ctx = sample.getContext('2d')!;
  ctx.drawImage(photo, 0, 0, sample.width, sample.height);
  const data = ctx.getImageData(0, 0, sample.width, sample.height).data;
  const geometry = new PlaneGeometry(width, length, sample.width - 1, sample.height - 1);
  const p = geometry.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const j = i * 4;
    const brightness = 0.2126 * data[j]! + 0.7152 * data[j + 1]! + 0.0722 * data[j + 2]!;
    p.setZ(i, height * brightness / 255);
  }
  geometry.computeVertexNormals();
  return geometry;
}

function lathe(neck: number) {
  const points: Vector2[] = [new Vector2(0, -1)];
  for (let i = 0; i <= 48; i++) {
    const t = i / 48;
    const body = 0.38 + 0.46 * Math.sin(Math.PI * t) ** 1.35;
    const rim = MathUtils.smoothstep(t, 0.51, 0.92);
    const width = body * (1 - rim) + (neck + Math.pow(t, 30) * 0.085) * rim;
    points.push(new Vector2(width, t * 2 - 1));
  }
  const inside = points.slice(1).reverse().map(p => new Vector2(p.x - 0.055, Math.max(-0.93, p.y)));
  return new LatheGeometry([...points, ...inside, new Vector2(0, -0.93)], 80);
}

function rig(root: Group, count: number, height: number) {
  const bones = Array.from({ length: count }, (_, i) => {
    const bone = new Bone();
    bone.name = 'Joint_' + (i + 1);
    bone.position.y = i ? height / (count - 1) : -height / 2;
    return bone;
  });
  for (let i = 0; i < count; i++) (i ? bones[i - 1]! : root).add(bones[i]!);
  root.updateMatrixWorld(true);
  return new Skeleton(bones);
}

function attach(piece: Piece, skeleton: Skeleton, height: number) {
  const { geometry, material } = piece;
  const position = geometry.getAttribute('position');
  const ids = new Uint16Array(position.count * 4), weights = new Float32Array(ids.length);
  const last = skeleton.bones.length - 1;
  for (let i = 0; i < position.count; i++) {
    const y = MathUtils.clamp(position.getY(i) / height + 0.5, 0, 1) * last;
    const low = Math.min(Math.floor(y), last - 1);
    ids[i * 4] = low;
    ids[i * 4 + 1] = low + 1;
    weights[i * 4] = 1 - (y - low);
    weights[i * 4 + 1] = y - low;
  }
  geometry.setAttribute('skinIndex', new Uint16BufferAttribute(ids, 4));
  geometry.setAttribute('skinWeight', new Float32BufferAttribute(weights, 4));
  const mesh = new SkinnedMesh(geometry, material);
  mesh.bind(skeleton, new Matrix4());
  return mesh;
}

function motion(root: Group, model: Model, skeleton?: Skeleton) {
  const { motion, seconds, degrees } = model;
  if (motion === 'still') return [];
  const spin = motion === 'spin';
  const axis = motion === 'bend' ? new Vector3(0, 0, 1) : new Vector3(0, 1, 0);
  const nodes = spin ? [root] : skeleton!.bones.slice(0, -1);
  const times = Array.from({ length: 33 }, (_, i) => seconds * i / 32);
  const tracks = nodes.map((node, i) => {
    const values = times.flatMap(time => {
      const t = 2 * Math.PI * time / seconds;
      const angle = spin ? t : Math.sin(t) * MathUtils.degToRad(degrees) * 2 * (i + 1) / (nodes.length * (nodes.length + 1));
      return new Quaternion().setFromAxisAngle(axis, angle).toArray();
    });
    return new QuaternionKeyframeTrack(node.name + '.quaternion', times, values);
  });
  return [new AnimationClip(motion, seconds, tracks)];
}

/** Use the same geometry, weights, material and animation tracks for both the viewport and the file. */
export function compose(model: Model, input: Input): Preview {
  const root = new Group();
  root.name = 'Object';
  const pieces = input.pieces?.map(({ geometry, material }) => ({
    geometry: geometry.clone(), material: material.clone(),
  })) ?? [{
    geometry: input.relief ? relief(input.relief, model.depth / 100) : lathe(model.neck / 100),
    material: new MeshStandardMaterial({ side: DoubleSide, roughness: 0.42 }),
  }];
  const bounds = new Box3();
  for (const { geometry } of pieces) {
    geometry.scale(model.width / 100, model.height / 100, model.width / 100);
    geometry.computeBoundingBox();
    bounds.union(geometry.boundingBox!);
  }
  const center = bounds.getCenter(new Vector3()), size = bounds.getSize(new Vector3());
  if (!Number.isFinite(size.length()) || size.length() < 1e-6) throw Error('Choose an object with a visible surface.');
  const h = Math.max(0.00001, size.y);
  const skeleton = model.bones ? rig(root, model.bones, h) : undefined;
  for (const [i, piece] of pieces.entries()) {
    const { geometry, material } = piece;
    geometry.translate(-center.x, -center.y, -center.z);
    material.color.multiply(new Color(model.tint));
    if (model.shine !== null) {
      material.roughnessMap = null;
      material.roughness = 1 - model.shine / 100;
    }
    if (input.map) {
      material.map = input.map;
      if (!geometry.getAttribute('uv')) {
        const p = geometry.getAttribute('position'), uv = new Float32Array(p.count * 2);
        for (let i = 0; i < p.count; i++) {
          uv[i * 2] = 0.5 + p.getX(i) / (size.x || 1);
          uv[i * 2 + 1] = 0.5 - p.getY(i) / h;
        }
        geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2));
      }
    }
    const mesh = skeleton ? attach(piece, skeleton, h) : new Mesh(geometry, material);
    mesh.name = 'Surface_' + (i + 1);
    root.add(mesh);
  }
  return { root, clips: motion(root, model, skeleton) };
}

export async function exportGLB(model: Model, input: Input) {
  // Export a fresh rest pose even when the user pauses halfway through a bend.
  const { root, clips } = compose(model, input);
  try {
    const expected = inspect(root);
    const data = await new GLTFExporter().parseAsync(root, { binary: true, animations: clips });
    if (!(data instanceof ArrayBuffer)) throw Error('The file could not be packed. Try a smaller object.');
    const decoded = await readGLB(data);
    const actual = inspect(decoded.scene);
    if (expected.faces !== actual.faces || expected.bones !== actual.bones || expected.maps !== actual.maps ||
        expected.size.distanceTo(actual.size) > Math.max(1, expected.size.length()) * 0.0001 ||
        clips.length !== decoded.animations.length ||
        clips.some((clip, i) => clip.tracks.length !== decoded.animations[i]?.tracks.length ||
          Math.abs(clip.duration - decoded.animations[i]!.duration) > 0.001)) {
      dispose(decoded.scene, true);
      throw Error('The model changed during export. Try a simpler shape or a smaller texture.');
    }
    return { data, stats: actual, preview: { root: decoded.scene, clips: decoded.animations } };
  } finally { dispose(root); }
}
