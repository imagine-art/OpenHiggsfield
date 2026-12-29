import { Vector3 } from "three";
import { toDrawBody } from "./hmr";

// MediaPipe Pose Landmarker (Apache-2.0). The world depth is relative to the hips.
export const poseFile = {
  url: "https://huggingface.co/ipsilondev/mediapipe-pose-landmarker/resolve/7e2125c943c519ffd9404254bfb1da40c2837e34/pose_landmarker_lite.task",
  size: 5777746,
  sha256: "59929e1d1ee95287735ddd833b19cf4ac46d29bc7afddbbf6753c459690d574a",
};

type Point = { x: number; y: number; z: number; visibility?: number };
type PoseFrame = { landmarks: Point[][]; worldLandmarks: Point[][]; close(): void };
interface Tracker {
  detectForVideo(frame: ImageBitmap, t: number): PoseFrame;
}
interface Vision {
  FilesetResolver: { forVisionTasks(base: string): Promise<unknown> };
  PoseLandmarker: { createFromOptions(files: unknown, options: Record<string, unknown>): Promise<Tracker> };
}

const sides = 16;
const rings = 9;
const sections = 15;
const mid = (a: Vector3, b: Vector3) => a.clone().lerp(b, 0.5);
const axis = (a: Vector3, b: Vector3) => b.clone().sub(a);
const stride = sides * rings;
export function topology() {
  const indices: number[] = [];
  for (let b = 0; b < sections; b++) {
    for (let i = 0; i < rings - 1; i++) {
      for (let j = 0; j < sides; j++) {
        const a = b * stride + i * sides + j;
        const next = b * stride + i * sides + (j + 1) % sides;
        indices.push(a, next, a + sides, next, next + sides, a + sides);
      }
    }
  }
  return Uint32Array.from(indices);
}

const faces = topology();
const body = [0, 0.55, 0.9, 1, 0.94, 0.83, 0.8, 0.66, 0];
const limb = [0, 0.75, 1, 1, 0.92, 0.79, 0.7, 0.6, 0];
const head = [0, 0.67, 0.91, 1, 1, 0.97, 0.79, 0.58, 0];

/** A joint-driven mannequin. Back-project each observed landmark onto its own depth plane. */
export function mannequin(screen: Point[], world: Point[], width: number, height: number) {
  if (screen.length !== 33 || world.length !== 33 || width < 1 || height < 1) return null;
  if ([...screen, ...world].some((p) => ![p.x, p.y, p.z].every(Number.isFinite))) return null;
  if ([11, 12, 23, 24].filter((i) => (screen[i].visibility ?? 1) > 0.4).length < 3) return null;
  const focal = 1.05 * Math.hypot(width, height);
  const px = screen.map((p) => new Vector3((p.x - 0.5) * width, (p.y - 0.5) * height, 0));
  const trunk = mid(px[11], px[12]).distanceTo(mid(px[23], px[24]));
  if (trunk < 6) return null;
  const distance = Math.max(0.85, 0.5 * focal / trunk);
  const points = px.map((v, i) => {
    const z = Math.max(0.1, world[i].z + distance);
    return v.multiplyScalar(z / focal).setZ(z);
  });
  const verts = new Float32Array(sections * stride * 3);
  let offset = 0;
  function piece(start: Vector3, end: Vector3, radius: number, depth: number, profile: number[], across?: Vector3) {
    const d = axis(start, end);
    if (d.lengthSq() < 1e-10) d.set(0, 1, 0);
    d.normalize();
    const u = across?.clone() ?? new Vector3(1, 0, 0);
    u.addScaledVector(d, -d.dot(u));
    if (u.lengthSq() < 1e-6) u.crossVectors(d, Math.abs(d.z) > 0.9 ? new Vector3(0, 1, 0) : new Vector3(0, 0, 1));
    u.normalize();
    const v = new Vector3().crossVectors(d, u);
    const p = new Vector3();
    for (let r = 0; r < rings; r++) {
      const t = -0.12 + 1.24 * r / (rings - 1);
      for (let j = 0; j < sides; j++) {
        const angle = j * 2 * Math.PI / sides;
        p.lerpVectors(start, end, t)
          .addScaledVector(u, radius * profile[r] * Math.cos(angle))
          .addScaledVector(v, depth * profile[r] * Math.sin(angle));
        p.toArray(verts, offset);
        offset += 3;
      }
    }
  }
  const shoulder = mid(points[11], points[12]), hip = mid(points[23], points[24]);
  const across = axis(points[11], points[12]);
  const up = axis(hip, shoulder).normalize();
  const skull = mid(points[7], points[8]).lerp(points[0], 0.2);
  piece(shoulder.clone().addScaledVector(up, 0.04), hip.clone().addScaledVector(up, -0.07), 0.211, 0.126, body, across);
  piece(shoulder, skull, 0.068, 0.067, body);
  piece(skull.clone().addScaledVector(up, 0.12), skull.clone().addScaledVector(up, -0.116), 0.087, 0.104, head, axis(points[7], points[8]));
  for (const side of [0, 1]) {
    const at = (n: number) => points[n + side];
    piece(at(11), at(13), 0.067, 0.067, limb);
    piece(at(13), at(15), 0.05, 0.05, limb);
    piece(at(15), mid(at(17), at(19)), 0.043, 0.03, head);
    piece(at(23), at(25), 0.096, 0.101, limb);
    piece(at(25), at(27), 0.068, 0.069, limb);
    piece(mid(at(27), at(29)), at(31), 0.056, 0.053, head);
  }
  return { body: toDrawBody(verts, new Float32Array(3), faces), focal };
}

export async function createPose(bytes: Uint8Array<ArrayBuffer>) {
  const base = "/runtime/mediapipe";
  const tasks = await import(/* webpackIgnore: true */ /* turbopackIgnore: true */ `${base}/vision_bundle.mjs`) as Vision;
  const files = await tasks.FilesetResolver.forVisionTasks(`${base}/wasm`);
  const tracker = await tasks.PoseLandmarker.createFromOptions(files, {
    baseOptions: { modelAssetBuffer: bytes, delegate: "CPU" },
    runningMode: "VIDEO", numPoses: 1, outputSegmentationMasks: false,
  });
  let last = -1;
  return (frame: ImageBitmap, w: number, h: number, at: number) => {
    last = Math.max(Math.round(at), last + 1);
    const result = tracker.detectForVideo(frame, last);
    try {
      return mannequin(result.landmarks[0] ?? [], result.worldLandmarks[0] ?? [], w, h);
    } finally {
      result.close();
    }
  };
}
