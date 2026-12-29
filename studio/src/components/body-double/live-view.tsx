"use client";

import { ILLUSTRATED } from "@/lib/illustrated";
import { Camera, Circle, Film, Loader2, RefreshCw, Square } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { radioKeys, radioTab } from "@/components/studio/radio-keys";
import { fetchVerified } from "@/components/audio-tools/voice/model-runtime.js";
import { poseFile } from "@/lib/body-double/pose";
import { checkLiveSetup, type DrawBody, N_VERTS } from "@/lib/body-double/hmr";
import type { Outline } from "@/lib/body-double/outline";
import { BODY_DOUBLE_DEMOS, bodyDoubleSample } from "@/lib/catalog/body-double";
import { usePlayInView } from "./use-play-in-view";
import { cn } from "@/lib/utils";
import type { LiveReply, LiveRequest } from "./hmr.worker";

/** A clip anyone can try Live on before turning on their camera. */
export const LIVE_SAMPLES = [
  { src: bodyDoubleSample("sample-dance.mp4"), label: "Gallery dance" },
  { src: bodyDoubleSample("sample-runway.mp4"), label: "Runway walk" },
] as const;


export type LiveLook = "chrome" | "iris" | "holo" | "wire";
export const LIVE_LOOKS: { value: LiveLook; label: string }[] = [
  { value: "chrome", label: "Chrome" },
  { value: "iris", label: "Iridescent" },
  { value: "holo", label: "Hologram" },
  { value: "wire", label: "Wireframe" },
];

function holoMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: { uTime: { value: 0 } },
    vertexShader: `varying vec3 vN; varying vec3 vV; varying float vY;
      void main(){ vec4 mv = modelViewMatrix * vec4(position,1.); vN = normalize(normalMatrix*normal); vV = normalize(-mv.xyz); vY = position.y; gl_Position = projectionMatrix*mv; }`,
    fragmentShader: `uniform float uTime; varying vec3 vN; varying vec3 vV; varying float vY;
      void main(){ float fr = pow(1. - abs(dot(normalize(vN), vV)), 2.2);
        vec3 c = mix(vec3(.72,.55,1.), vec3(.35,.95,1.), .5 + .5*sin(vY*3. + uTime*.8));
        float scan = .75 + .25*sin(vY*220. - uTime*6.);
        gl_FragColor = vec4(c*(.18 + 1.4*fr)*scan, .9); }`,
  });
}

function lookMaterial(look: LiveLook, envMap: THREE.Texture): THREE.Material {
  if (look === "holo") return holoMaterial();
  if (look === "wire") return new THREE.MeshBasicMaterial({ color: 0xece4ff, wireframe: true, transparent: true, opacity: 0.55 });
  if (look === "iris")
    return new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      metalness: 0.85,
      roughness: 0.14,
      envMap,
      envMapIntensity: 1.25,
      iridescence: 1,
      iridescenceIOR: 1.8,
      iridescenceThicknessRange: [220, 820],
      clearcoat: 1,
      clearcoatRoughness: 0.08,
    });
  return new THREE.MeshPhysicalMaterial({ color: 0xf3f0ff, metalness: 1, roughness: 0.07, envMap, envMapIntensity: 1.35, clearcoat: 1, clearcoatRoughness: 0.04 });
}

const LOOK_INDEX: Record<LiveLook, number> = { chrome: 0, iris: 1, holo: 2, wire: 3 };

/**
 * The full outline as a full-screen layer under the 3D body: the person mask (clothes and hair included), softened into
 * a height field whose slope gives a surface, lit in the same look as the body.
 */
function outlineMaterial() {
  return new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    uniforms: { uMask: { value: null as THREE.Texture | null }, uTexel: { value: new THREE.Vector2(1 / 256, 1 / 192) }, uLook: { value: 0 }, uTime: { value: 0 } },
    vertexShader: `out vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
    fragmentShader: `
      uniform sampler2D uMask; uniform vec2 uTexel; uniform int uLook; uniform float uTime; in vec2 vUv; out vec4 outColor;
      float m(vec2 uv){ return texture(uMask, vec2(uv.x, 1.0 - uv.y)).r; }
      // A rounded surface over the whole outline: the mask softened at three sizes by its mip levels (edge, limb, body),
      // so the slope turns across each limb and the middle stays full.
      float h(vec2 uv){
        vec2 t = vec2(uv.x, 1.0 - uv.y);
        return 0.3 * textureLod(uMask, t, 1.0).r + 0.35 * textureLod(uMask, t, 2.5).r + 0.35 * textureLod(uMask, t, 4.0).r;
      }
      void main(){
        float a = smoothstep(0.35, 0.65, m(vUv));
        if (a < 0.01) discard;
        vec2 d = uTexel * 3.0;
        float dx = h(vUv + vec2(d.x, 0.0)) - h(vUv - vec2(d.x, 0.0));
        float dy = h(vUv + vec2(0.0, d.y)) - h(vUv - vec2(0.0, d.y));
        vec3 n = normalize(vec3(-dx * 1.5, dy * 1.5, 0.5));
        vec3 col;
        if (uLook == 2) {
          float fres = pow(1.0 - n.z, 1.5);
          vec3 c = mix(vec3(.72,.55,1.), vec3(.35,.95,1.), .5 + .5*sin(vUv.y*6.0 + uTime*.8));
          float scan = .75 + .25*sin(vUv.y*900.0 - uTime*6.0);
          // Opaque, so nothing of the person shows through; brighter toward the outline.
          col = c * (.42 + 1.2*fres) * scan;
        } else if (uLook == 3) {
          float g = max(step(0.93, fract(vUv.x*96.0)), step(0.93, fract(vUv.y*72.0)));
          float edge = a - smoothstep(0.55, 0.8, m(vUv));
          // A pale mannequin drawn with a grid: it covers the person, the lines show its shape.
          col = mix(vec3(0.95,0.94,0.98), vec3(0.55,0.5,0.85), max(g * 0.8, edge));
        } else {
          vec3 r = vec3(n.x, n.y, n.z);
          float sky = smoothstep(-0.6, 0.8, r.y);
          vec3 base = mix(vec3(0.42,0.42,0.47), vec3(0.98,0.97,1.0), sky);
          base += 0.55 * exp(-pow((r.y - 0.08) * 6.0, 2.0)) * vec3(0.9,0.9,1.0);
          base *= 0.75 + 0.25 * smoothstep(-0.8, 0.8, r.x);
          float fres = pow(1.0 - n.z, 2.0);
          float spec = pow(max(dot(n, normalize(vec3(-0.45, 0.6, 0.7))), 0.0), 28.0);
          col = base * (0.7 + 0.5 * fres) + spec * 0.85;
          if (uLook == 1) {
            vec3 rainbow = 0.5 + 0.5*cos(6.2832*(vec3(0.0,0.33,0.67) + dot(n.xy, vec2(0.8,0.5))*1.2 + 0.1));
            col = mix(col, col*rainbow*1.35, 0.55);
          }
        }
        outColor = vec4(col, a);
      }`,
  });
}

type Scenes = {
  /** The body whose normals the geometry holds. */
  shown?: unknown;
  /** Whether the full outline shows under the body. */
  outlineOn: boolean;
  geometry: THREE.BufferGeometry;
  positions: Float32Array;
  overlay: { r: THREE.WebGLRenderer; scene: THREE.Scene; cam: THREE.PerspectiveCamera; mesh: THREE.Mesh; env: THREE.Texture; outline: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial> };
  orbit: { r: THREE.WebGLRenderer; scene: THREE.Scene; cam: THREE.PerspectiveCamera; mesh: THREE.Mesh; env: THREE.Texture; body: THREE.Group; floor: THREE.Object3D[]; controls: OrbitControls };
  dispose(): void;
};

function makeScenes(overlayCanvas: HTMLCanvasElement, orbitCanvas: HTMLCanvasElement, look: LiveLook): Scenes {
  const renderer = (canvas: HTMLCanvasElement) => {
    const r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
    r.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.outputColorSpace = THREE.SRGBColorSpace;
    return r;
  };
  const geometry = new THREE.BufferGeometry();
  const positions = new Float32Array(N_VERTS * 3);
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(N_VERTS * 3), 3).setUsage(THREE.DynamicDrawUsage));

  const or = renderer(overlayCanvas);
  const oEnv = new THREE.PMREMGenerator(or).fromScene(new RoomEnvironment(), 0.04).texture;
  const oScene = new THREE.Scene();
  const oCam = new THREE.PerspectiveCamera(50, 4 / 3, 0.05, 100);
  const oMesh = new THREE.Mesh(geometry, lookMaterial(look, oEnv));
  oMesh.visible = false;
  oMesh.renderOrder = 1;
  oScene.add(oMesh);
  const outline = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), outlineMaterial());
  outline.frustumCulled = false;
  outline.visible = false;
  outline.renderOrder = 0;
  oScene.add(outline);
  const key = new THREE.DirectionalLight(0xffffff, 1.6);
  key.position.set(-1, 2, 1);
  oScene.add(key);

  const rr = renderer(orbitCanvas);
  const rEnv = new THREE.PMREMGenerator(rr).fromScene(new RoomEnvironment(), 0.04).texture;
  const rScene = new THREE.Scene();
  const rCam = new THREE.PerspectiveCamera(32, 1, 0.05, 100);
  rCam.position.set(0, 0.25, 4.2);
  const controls = new OrbitControls(rCam, orbitCanvas);
  controls.enableDamping = true;
  controls.autoRotate = true;
  controls.autoRotateSpeed = 1.4;
  const body = new THREE.Group();
  const rMesh = new THREE.Mesh(geometry, lookMaterial(look, rEnv));
  body.add(rMesh);
  rScene.add(body);
  const disc = new THREE.Mesh(new THREE.CircleGeometry(0.9, 64), new THREE.MeshBasicMaterial({ color: 0xb9a8ff, transparent: true, opacity: 0.08 }));
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.88, 0.9, 96), new THREE.MeshBasicMaterial({ color: 0xd9c7ff, transparent: true, opacity: 0.35 }));
  for (const m of [disc, ring]) {
    m.rotation.x = -Math.PI / 2;
    rScene.add(m);
  }
  const key2 = new THREE.DirectionalLight(0xffffff, 1.4);
  key2.position.set(1, 2, 2);
  rScene.add(key2);

  return {
    outlineOn: true,
    geometry,
    positions,
    overlay: { r: or, scene: oScene, cam: oCam, mesh: oMesh, env: oEnv, outline },
    orbit: { r: rr, scene: rScene, cam: rCam, mesh: rMesh, env: rEnv, body, floor: [disc, ring], controls },
    dispose() {
      controls.dispose();
      geometry.dispose();
      for (const m of [oMesh, rMesh]) (m.material as THREE.Material).dispose();
      outline.geometry.dispose();
      outline.material.uniforms.uMask.value?.dispose();
      outline.material.dispose();
      oEnv.dispose();
      rEnv.dispose();
      or.dispose();
      rr.dispose();
    },
  };
}

/** One body from the worker, with the moment its camera frame was taken. */
type Found = { body: DrawBody; outline: Outline | null; focal: number; width: number; height: number; at: number };

/**
 * The newest body pushed forward to now along its own motion (from the body before it), so it stays on the person
 * while the camera plays at its own frame rate; at most a little past one model step, and damped.
 */
function drawBody(s: Scenes, last: Found, prev: Found | null, now: number) {
  const p = s.positions, a = last.body.positions;
  // A small nudge only (at most 80 ms ahead), and none across a jump (a seek, a lost frame), so the body stays with
  // its outline, which comes from the same frame.
  const step = prev ? last.at - prev.at : 0;
  const k = prev && step > 0 && step < 200 ? 0.7 * Math.min(1, Math.min(now - last.at, 80) / step) : 0;
  if (k > 0 && prev) {
    const b = prev.body.positions;
    for (let i = 0; i < a.length; i++) p[i] = a[i] + (a[i] - b[i]) * k;
  } else p.set(a);
  s.geometry.attributes.position.needsUpdate = true;
  // Normals and bounds change only with a new body.
  if (s.shown !== last) {
    s.shown = last;
    const n = s.geometry.attributes.normal as THREE.BufferAttribute;
    (n.array as Float32Array).set(last.body.normals);
    n.needsUpdate = true;
    s.geometry.computeBoundingSphere();
    const o = last.outline, u = s.overlay.outline.material.uniforms;
    if (o) {
      const old = u.uMask.value as THREE.DataTexture | null;
      if (old && old.image.width === o.width && old.image.height === o.height) {
        (old.image.data as Uint8Array).set(o.data);
        old.needsUpdate = true;
      } else {
        old?.dispose();
        const t = new THREE.DataTexture(o.data, o.width, o.height, THREE.RedFormat, THREE.UnsignedByteType);
        t.magFilter = THREE.LinearFilter;
        t.minFilter = THREE.LinearMipmapLinearFilter;
        t.generateMipmaps = true;
        t.needsUpdate = true;
        u.uMask.value = t;
        u.uTexel.value.set(1 / o.width, 1 / o.height);
      }
    }
    s.overlay.outline.visible = s.outlineOn && !!o && !!u.uMask.value;
  }
  s.overlay.outline.material.uniforms.uTime.value = now / 1000;
  s.overlay.cam.fov = (2 * Math.atan(last.height / (2 * last.focal)) * 180) / Math.PI;
  s.overlay.cam.aspect = last.width / last.height;
  s.overlay.cam.updateProjectionMatrix();
  s.overlay.mesh.visible = true;
  const [cx, cy, cz] = last.body.centre;
  s.orbit.body.position.set(-cx, -cy, -cz);
  for (const m of s.orbit.floor) m.position.y = last.body.floor - cy - 0.002;
  for (const m of [s.overlay.mesh, s.orbit.mesh]) {
    const u = (m.material as THREE.ShaderMaterial).uniforms;
    if (u?.uTime) u.uTime.value = now / 1000;
  }
  s.orbit.controls.update();
  s.overlay.r.render(s.overlay.scene, s.overlay.cam);
  s.orbit.r.render(s.orbit.scene, s.orbit.cam);
}

/** The finished motion capture on the stage until Live starts, playing only while it is on screen. */
function IdleClip() {
  const ref = useRef<HTMLVideoElement>(null);
  usePlayInView(ref);
  return <video ref={ref} src={BODY_DOUBLE_DEMOS.live.video} poster={BODY_DOUBLE_DEMOS.live.poster} muted loop playsInline preload="none" aria-hidden className="absolute inset-0 size-full object-cover" />;
}

type Source = { kind: "camera" } | { kind: "sample"; src: string } | { kind: "file"; file: File };

/**
 * Body Double Live: the camera (or a sample clip) in, a 3D body on the person and in a turning view beside it, at the
 * browser's frame rate. Nothing leaves the device: InstantHMR runs on the visitor's own GPU (WebGPU) or CPU. One person
 * at a time. Record keeps the picture with the body on it as a WebM.
 */
export function LiveView() {
  const stageRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const activeInput = useRef<AbortController | null>(null);
  const overlayRef = useRef<HTMLCanvasElement>(null);
  const orbitRef = useRef<HTMLCanvasElement>(null);
  const scenes = useRef<Scenes | null>(null);
  const worker = useRef<Worker | null>(null);
  /** The loop: running, a frame with the worker, the last video time sent, the last two bodies, body times, engine. */
  const run = useRef({ on: false, busy: false, lastTime: -1, last: null as Found | null, prev: null as Found | null, fps: [] as number[], engine: "" });
  const loopRef = useRef<() => void>(() => {});
  const rec = useRef<{ recorder: MediaRecorder; canvas: HTMLCanvasElement; chunks: Blob[] } | null>(null);
  const [source, setSource] = useState<Source | null>(null);
  const [look, setLook] = useState<LiveLook>("chrome");
  const [outlineOn, setOutlineOn] = useState(true);
  const [mirror, setMirror] = useState(true);
  const [status, setStatus] = useState<{ kind: "idle" | "loading" | "live" | "error"; text?: string; share?: number }>({ kind: "idle" });
  const [stats, setStats] = useState<{ fps: number; ms: number; engine: string } | null>(null);
  const [recording, setRecording] = useState(false);
  const [method, setMethod] = useState<"pose" | "hmr">("pose");
  const [poseFileHere, setPoseFileHere] = useState<File>();
  const [found, setFound] = useState(false);
  const [missed, setMissed] = useState(false);

  // The scenes live as long as the view; the turning view keeps turning between bodies.
  useEffect(() => {
    if (!overlayRef.current || !orbitRef.current) return;
    const s = makeScenes(overlayRef.current, orbitRef.current, "chrome");
    scenes.current = s;
    const r = run.current;
    return () => {
      r.on = false;
      worker.current?.terminate();
      worker.current = null;
      s.dispose();
      scenes.current = null;
    };
  }, []);

  useEffect(() => {
    const canvas = orbitRef.current;
    if (!canvas) return;
    const ro = new ResizeObserver(([e]) => {
      const s = scenes.current;
      const { width, height } = e.contentRect;
      if (!s || !width || !height) return;
      s.orbit.r.setSize(width, height, false);
      s.orbit.cam.aspect = width / height;
      s.orbit.cam.updateProjectionMatrix();
    });
    ro.observe(canvas);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const s = scenes.current;
    if (!s) return;
    for (const [m, env] of [
      [s.overlay.mesh, s.overlay.env],
      [s.orbit.mesh, s.orbit.env],
    ] as const) {
      (m.material as THREE.Material).dispose();
      m.material = lookMaterial(look, env);
    }
    s.overlay.outline.material.uniforms.uLook.value = LOOK_INDEX[look];
  }, [look]);

  useEffect(() => {
    const s = scenes.current;
    if (!s) return;
    s.outlineOn = outlineOn;
    s.overlay.outline.visible = outlineOn && !!s.overlay.outline.material.uniforms.uMask.value;
  }, [outlineOn]);

  const size = useCallback((W: number, H: number) => {
    const s = scenes.current, stage = stageRef.current;
    if (!s || !stage) return;
    stage.style.aspectRatio = `${W} / ${H}`;
    const r = stage.getBoundingClientRect();
    s.overlay.r.setSize(r.width, r.height, false);
  }, []);

  /**
   * Every screen frame: hand the worker the newest camera frame when it is free, and draw the newest body pushed to now.
   * The camera itself plays at its own rate underneath.
   */
  const loop = useCallback(() => {
    const r = run.current, video = videoRef.current, w = worker.current;
    if (!r.on || !video || !w) return;
    const W = video.videoWidth, H = video.videoHeight;
    if (W && H) {
      const stage = stageRef.current;
      if (stage && stage.dataset.size !== `${W}x${H}`) {
        size(W, H);
        stage.dataset.size = `${W}x${H}`;
      }
      if (!r.busy && video.currentTime !== r.lastTime) {
        r.lastTime = video.currentTime;
        r.busy = true;
        const at = performance.now();
        createImageBitmap(video)
          .then((bitmap) => w.postMessage({ type: "frame", bitmap, width: W, height: H, at } satisfies LiveRequest, [bitmap]))
          .catch(() => {
            r.busy = false;
          });
      }
      if (r.last && scenes.current) drawBody(scenes.current, r.last, r.prev, performance.now());
      if (rec.current) composite(rec.current.canvas, video, overlayRef.current, mirror && source?.kind === "camera");
    }
    const input = activeInput.current;
    requestAnimationFrame(() => {
      if (input === activeInput.current) loopRef.current();
    });
  }, [size, mirror, source]);
  useEffect(() => {
    loopRef.current = loop;
  }, [loop]);

  const releaseInput = useCallback(() => {
    activeInput.current?.abort();
    activeInput.current = null;
    if (stageRef.current) {
      stageRef.current.style.aspectRatio = "4 / 3";
      delete stageRef.current.dataset.size;
    }
    if (rec.current?.recorder.state === "recording") rec.current.recorder.stop();
    run.current.on = false;
    run.current.busy = false;
  }, []);

  const inputError = useCallback((message: string) => {
    releaseInput();
    worker.current?.terminate();
    worker.current = null;
    run.current.engine = "";
    setSource(null);
    setStatus({ kind: "error", text: message });
  }, [releaseInput]);

  /** The worker, made once: it loads the model, then answers each frame with its body. */
  const getWorker = useCallback(() => {
    if (worker.current) return worker.current;
    const w = new Worker(new URL("./hmr.worker.ts", import.meta.url));
    w.onmessage = (e: MessageEvent<LiveReply>) => {
      const m = e.data, r = run.current;
      if (m.type === "progress") setStatus({ kind: "loading", share: m.share });
      else if (m.type === "ready") {
        scenes.current?.geometry.setIndex(new THREE.BufferAttribute(m.faces, 1));
        r.engine = m.engine;
        setStatus({ kind: "live" });
        r.on = true;
        loopRef.current();
      } else if (m.type === "body") {
        if (!r.last) {
          setMissed(false);
          setFound(true);
        }
        r.prev = r.last;
        r.last = { body: m.body, outline: m.outline, focal: m.focal, width: m.width, height: m.height, at: m.at };
        r.busy = false;
        r.fps.push(performance.now());
        while (r.fps.length > 30) r.fps.shift();
        if (r.fps.length % 10 === 0) {
          const fps = r.fps.length > 1 ? (1000 * (r.fps.length - 1)) / (r.fps[r.fps.length - 1] - r.fps[0]) : 0;
          setStats({ fps, ms: m.ms, engine: r.engine });
        }
      } else if (m.type === "skip") {
        if (r.engine === "Pose" && (!r.last || m.at - r.last.at > 380)) {
          r.last = r.prev = null;
          setFound(false);
          setMissed(true);
          const s = scenes.current;
          if (s) {
            s.overlay.r.clear();
            s.orbit.r.clear();
          }
        }
        r.busy = false;
      }
      else if (m.type === "error") inputError(m.message);
    };
    w.onerror = () => inputError("Live stopped. Check the tracking files and try again.");
    worker.current = w;
    return w;
  }, [inputError]);

  const start = useCallback(
    async (next: Source) => {
      const video = videoRef.current;
      if (!video) return;
      releaseInput();
      const input = new AbortController();
      activeInput.current = input;
      const { signal } = input;
      let localUrl: string | undefined;
      signal.addEventListener("abort", () => {
        video.pause();
        (video.srcObject as MediaStream | null)?.getTracks().forEach(track => track.stop());
        video.srcObject = null;
        video.removeAttribute("src");
        video.load();
        if (localUrl) URL.revokeObjectURL(localUrl);
      }, { once: true });
      setStatus({ kind: "loading", text: "Checking tracking files…" });
      let pose: Uint8Array<ArrayBuffer> | undefined;
      setFound(false);
      setMissed(false);
      try {
        if (method === "pose") {
          if (!run.current.engine) {
            const runtime = await fetch("/runtime/mediapipe/vision_bundle.mjs", { method: "HEAD", signal });
            if (!runtime.ok) throw new Error("Install the tracking runtime first. See Advanced tracking setup.");
            const bytes = await fetchVerified(poseFile, "the pose model", (share, text) => {
              if (!signal.aborted) setStatus({ kind: "loading", text, share });
            }, poseFileHere ? [poseFileHere] : [], signal);
            pose = new Uint8Array(bytes);
          }
        } else {
          await checkLiveSetup(signal);
        }
        signal.throwIfAborted();
      } catch (error) {
        if (!signal.aborted) inputError(method === "hmr" ? "Your detailed body files are unavailable. See Advanced tracking setup or choose Pose guide." : error instanceof Error ? error.message : "Could not check the tracking files.");
        return;
      }
      try {
        if (next.kind === "camera") {
          setStatus({ kind: "loading", text: "Waiting for camera access…" });
          const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
          if (signal.aborted) {
            stream.getTracks().forEach(track => track.stop());
            return;
          }
          stream.getVideoTracks().forEach((track) => track.addEventListener("ended", () => {
            if (!signal.aborted) inputError("The camera disconnected. Reconnect it or choose a clip.");
          }, { once: true, signal }));
          video.srcObject = stream;
        } else {
          if (next.kind === "file") {
            localUrl = URL.createObjectURL(next.file);
            video.src = localUrl;
          } else {
            video.src = next.src;
          }
          video.loop = true;
        }
        await video.play();
        signal.throwIfAborted();
      } catch {
        if (!signal.aborted) inputError(next.kind === "camera" ? "Allow camera access in your browser or choose a clip." : "That clip didn't play. Try an MP4 or WebM.");
        return;
      }
      const r = run.current;
      setSource(next);
      Object.assign(r, { busy: false, lastTime: -1, last: null, prev: null });
      let w: Worker;
      try {
        w = getWorker();
      } catch {
        inputError("This browser could not start the tracking worker.");
        return;
      }
      w.postMessage({ type: "reset" } satisfies LiveRequest);
      if (r.engine) {
        setStatus({ kind: "live" });
        r.on = true;
        loopRef.current();
      } else {
        setStatus({ kind: "loading", share: 0 });
        w.postMessage({ type: "start", pose } satisfies LiveRequest, pose ? [pose.buffer] : []);
      }
    },
    [getWorker, inputError, releaseInput, method, poseFileHere],
  );

  useEffect(() => releaseInput, [releaseInput]);

  const stop = () => {
    releaseInput();
    worker.current?.terminate();
    worker.current = null;
    run.current.engine = "";
    setSource(null);
    setStats(null);
    setStatus({ kind: "idle" });
  };

  const toggleRecord = () => {
    if (rec.current) {
      if (rec.current.recorder.state !== "inactive") rec.current.recorder.stop();
      return;
    }
    const video = videoRef.current;
    if (!video?.videoWidth) return;
    const canvas = Object.assign(document.createElement("canvas"), { width: video.videoWidth, height: video.videoHeight });
    if (!window.MediaRecorder || !canvas.captureStream) return void toast("This browser can't record the view.");
    const type = ["video/webm;codecs=vp9", "video/webm"].find((t) => MediaRecorder.isTypeSupported(t));
    if (!type) return void toast("This browser can't record the view.");
    const recorder = new MediaRecorder(canvas.captureStream(30), { mimeType: type, videoBitsPerSecond: 8_000_000 });
    const chunks: Blob[] = [];
    recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    recorder.onstop = () => {
      recorder.stream.getTracks().forEach((t) => t.stop());
      rec.current = null;
      setRecording(false);
      const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(new Blob(chunks, { type: "video/webm" })), download: "body-double-live.webm" });
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
    };
    rec.current = { recorder, canvas, chunks };
    recorder.start(250);
    setRecording(true);
  };

  const flipped = mirror && source?.kind === "camera";
  const live = status.kind === "live";
  // Before Live starts, the stage plays a finished Body Double and the turning view stays out of the page.
  return (
    <div className={cn("grid min-w-0 grid-cols-1 gap-3", live ? "lg:grid-cols-[minmax(0,1fr)_300px]" : "mx-auto w-full max-w-[860px]")}>
      <div ref={stageRef} className={cn("relative w-full min-w-0 overflow-hidden rounded-2xl bg-media", !live && "grid min-h-80 grid-cols-1 !aspect-auto sm:!aspect-4/3")} style={{ aspectRatio: "4 / 3" }}>
        <video ref={videoRef} muted playsInline className={cn("absolute inset-0 size-full object-contain", flipped && "-scale-x-100")} />
        <canvas ref={overlayRef} className={cn("pointer-events-none absolute inset-0 size-full", flipped && "-scale-x-100")} aria-hidden />
        {!live && (ILLUSTRATED
          ? <div aria-hidden="true" className="absolute inset-0 bg-cover bg-center opacity-65" style={{ backgroundImage: "url(/brand/art/body-double.svg)" }} />
          : <IdleClip />)}
        <input ref={fileRef} hidden aria-label="Local tracking clip" type="file" accept="video/mp4,video/webm,video/quicktime" onChange={event => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) void start({ kind: "file", file });
        }} />
        {status.kind !== "live" && (
          <div className={cn("relative grid min-w-0 grid-cols-1 p-4 text-center", status.kind === "loading" ? "place-items-center bg-black/35" : "items-end justify-items-center bg-gradient-to-t from-black/75 via-black/10 to-transparent pb-6")}>
            {status.kind === "loading" ? (
              <div className="flex flex-col items-center gap-3">
                <p className="inline-flex items-center gap-2 rounded-full bg-black/60 px-3 py-1.5 text-[13px] text-white" role="status">
                  <Loader2 className="size-3.5 animate-spin" /> {status.text ?? "Getting the body model ready"}{status.share ? ` · ${Math.round(status.share * 100)}%` : ""}
                </p>
                <Button variant="secondary" onClick={stop}>Cancel</Button>
              </div>
            ) : (
              <div className="w-full min-w-0 max-w-sm space-y-3">
                <div className="space-y-2 rounded-xl bg-black/75 p-3 text-left text-xs text-white">
                  <label className="flex flex-wrap items-center justify-between gap-2">
                    Tracking model
                    <select className="max-w-full rounded-lg border border-white/25 bg-neutral-900 p-2" value={method} onChange={(e) => {
                      setMethod(e.target.value === "pose" ? "pose" : "hmr");
                      setStatus({ kind: "idle" });
                    }}>
                      <option value="pose">Pose guide · Apache 2.0</option>
                      <option value="hmr">InstantHMR · Own weights</option>
                    </select>
                  </label>
                  <p className="text-white/80">{method === "pose"
                    ? poseFileHere ? "Local model selected. Show one person from head to toe." : "The 3D guide downloads 5.8 MB on first use. Keep your full body in view."
                    : "Detailed mesh. The published nano model is for non-commercial use only. Use the pose guide unless you hold the required rights."}</p>
                  <details>
                    <summary className="cursor-pointer py-1">Advanced tracking setup</summary>
                    <p className="my-2 break-words">{method === "pose" ? "The runtime installs with the studio. Run pnpm build and restart if it’s missing." : "On a private installation, put instanthmr-nano.onnx and mhr-body.onnx in one folder. Check them with python3 scripts/setup-tracking.py --check-body-models /path/to/weights. Replace --check-body-models with --body-models to install, then restart the studio."}</p>
                    {method === "pose" && <label className="block break-all">Use a local pose_landmarker_lite.task
                      <input type="file" accept=".task" className="mt-1 block w-full file:mr-2 file:rounded-lg file:bg-neutral-700 file:p-2" aria-label="Local pose model" onChange={(e) => {
                        const candidate = e.target.files?.[0];
                        if (candidate && (candidate.name !== "pose_landmarker_lite.task" || candidate.size !== poseFile.size)) {
                          e.target.value = "";
                          setPoseFileHere(undefined);
                          setStatus({ kind: "error", text: "Select the original Pose Landmarker Lite file." });
                        } else {
                          setPoseFileHere(candidate);
                          setStatus({ kind: "idle" });
                        }
                      }} />
                    </label>}
                  </details>
                </div>
                {status.kind === "error" && (
                  <p className="rounded-xl bg-black/75 px-3 py-2 text-left text-[13px] leading-5 text-white wrap-anywhere" role="alert">
                    {status.text}
                  </p>
                )}
                <div className="flex flex-wrap justify-center gap-2">
                  <Button size="lg" className="rounded-full" onClick={() => void start({ kind: "camera" })}>
                    <Camera className="size-4" /> Use my camera
                  </Button>
                  <Button size="lg" variant="secondary" className="rounded-full" onClick={() => fileRef.current?.click()}>
                    <Film className="size-4" /> Choose a clip
                  </Button>
                  {!ILLUSTRATED && LIVE_SAMPLES.map((s) => (
                    <Button key={s.src} size="lg" variant="secondary" className="rounded-full" onClick={() => void start({ kind: "sample", src: s.src })}>
                      <Film className="size-4" /> {s.label}
                    </Button>
                  ))}
                </div>
                <p className="text-[12px] text-white/80">Your camera and clip stay on this device.</p>
              </div>
            )}
          </div>
        )}
        {status.kind === "live" && (
          <span className="pointer-events-none absolute top-2 left-2 inline-flex items-center gap-1.5 rounded-full bg-black/55 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur">
            <span className={cn("size-1.5 rounded-full", recording ? "animate-pulse bg-red-500" : "bg-emerald-400")} aria-hidden />
            {recording ? "Recording" : missed ? "Looking for one person" : found ? "Tracking" : "Live"}
            {stats && ` · ${Math.round(stats.fps)} fps · ${stats.engine}`}
          </span>
        )}
      </div>
      <div className={cn("flex flex-col-reverse gap-3 lg:flex-col", !live && "hidden")}>
        <div className="overflow-hidden rounded-2xl bg-[radial-gradient(ellipse_at_top,#2a2340,#0d0c12)]">
          <canvas ref={orbitRef} className="block aspect-square w-full touch-none" aria-label="Your 3D body, turning" />
        </div>
        <div className="space-y-3 rounded-2xl border bg-card p-3">
          <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Look" onKeyDown={radioKeys}>
            {LIVE_LOOKS.map((l) => (
              <button
                key={l.value}
                type="button"
                role="radio"
                aria-checked={look === l.value}
                tabIndex={radioTab(look === l.value)}
                onClick={() => setLook(l.value)}
                className={cn(
                  "h-8 rounded-full border px-3 text-[13px] outline-none transition focus-visible:ring-2 focus-visible:ring-ring",
                  look === l.value ? "border-foreground bg-foreground text-background" : "bg-background text-muted-foreground hover:text-foreground",
                )}
              >
                {l.label}
              </button>
            ))}
          </div>
          {status.kind === "live" && (
            <div className="flex flex-wrap gap-1.5">
              <Button disabled={!recording && !found} variant={recording ? "destructive" : "outline"} size="sm" className="rounded-full" onClick={toggleRecord}>
                {recording ? <Square className="size-3.5" /> : <Circle className="size-3.5" />} {recording ? "Stop and save" : "Record"}
              </Button>
              <Button variant="outline" size="sm" className="rounded-full" onClick={stop}>Stop tracking</Button>
              {method === "hmr" && <>
              <Button variant={outlineOn ? "secondary" : "outline"} size="sm" className="rounded-full" aria-pressed={outlineOn} onClick={() => setOutlineOn((o) => !o)}>
                Full outline
              </Button>
              <Button variant="outline" size="sm" className="rounded-full" onClick={() => worker.current?.postMessage({ type: "reset" } satisfies LiveRequest)}>
                <RefreshCw className="size-3.5" /> Find me again
              </Button>
              </>}
              {source?.kind === "camera" ? (
                <Button variant="outline" size="sm" className="rounded-full" aria-pressed={mirror} onClick={() => setMirror((m) => !m)}>
                  Mirror
                </Button>
              ) : (
                <Button variant="outline" size="sm" className="rounded-full" onClick={() => void start({ kind: "camera" })}>
                  <Camera className="size-3.5" /> Use my camera
                </Button>
              )}
            </div>
          )}
          <p className="text-[12px] text-muted-foreground">Keep one person in full view. {method === "pose" ? "The pose guide follows your joints. Record saves a silent video with the guide." : "Full outline includes clothing and hair."}</p>
        </div>
      </div>
    </div>
  );
}

/** The picture with the body on it, into the recording's canvas. */
function composite(canvas: HTMLCanvasElement, video: CanvasImageSource, overlay: HTMLCanvasElement | null, flip: boolean) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.save();
  if (flip) {
    ctx.translate(canvas.width, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
  if (overlay) ctx.drawImage(overlay, 0, 0, canvas.width, canvas.height);
  ctx.restore();
}
