import {
  AnimationMixer, Box3, DirectionalLight, HemisphereLight, Mesh, PerspectiveCamera, Scene,
  SkeletonHelper, Vector3, WebGLRenderer,
} from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { useEffect, useRef, useState } from 'react';
import type { Preview } from './mesh.ts';
import type { View } from './project.ts';

interface Props {
  preview: Preview;
  view: View;
  update?: (values: Partial<View>) => void;
  onTime?: (value: number) => void;
  title?: string;
}

function mount(canvas: HTMLCanvasElement, props: () => Props) {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  const camera = new PerspectiveCamera(38, 1, 0.01, 1000);
  camera.position.set(3, 1.2, 4);
  const scene = new Scene();
  const controls = new OrbitControls(camera, canvas);
  const fill = new HemisphereLight(0xe6efff, 0x978096, 1.8);
  const key = new DirectionalLight(0xffecd5, 2.4);
  const rim = new DirectionalLight(0x9fe5ff, 2.9);
  key.position.set(3, 4, 3);
  rim.position.set(-2, 1, -2);
  scene.add(fill, key, rim);
  let active: Preview | undefined;
  let mixer: AnimationMixer | undefined, skeleton: SkeletonHelper | undefined;
  let frame = 0, moved = false, previous = 0, position = 0, lastReport = 0;
  let prior: View | undefined;
  const draw = () => { if (active) renderer.render(scene, camera); };
  function frameObject() {
    if (!active) return;
    const size = new Box3().setFromObject(active.root, true).getSize(new Vector3()).length();
    const distance = size * 1.8 / Math.min(1, camera.aspect);
    controls.minDistance = size * 0.1;
    controls.maxDistance = distance * 8;
    camera.near = size / 1000;
    camera.far = distance * 30;
    camera.updateProjectionMatrix();
    const { position, target } = props().view;
    if (position && target) {
      camera.position.fromArray(position);
      controls.target.fromArray(target);
      moved = true;
    } else {
      controls.target.set(0, 0, 0);
      camera.position.set(0.4, 0.24, 1).normalize().multiplyScalar(distance);
      moved = false;
    }
    controls.update();
  }
  const resize = () => {
    const width = canvas.clientWidth, height = canvas.clientHeight;
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    if (!moved) frameObject();
    draw();
  };
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  resize();
  controls.addEventListener('change', draw);
  controls.addEventListener('end', () => {
    moved = true;
    props().update?.({ position: camera.position.toArray(), target: controls.target.toArray() });
  });
  const tick = (now: number) => {
    frame = 0;
    if (!active?.clips.length || !props().view.play || !mixer) return;
    if (previous) position = (position + Math.min((now - previous) / 1000, 0.12)) % active.clips[0]!.duration;
    previous = now;
    mixer.setTime(position);
    if (now - lastReport > 80) {
      lastReport = now;
      props().onTime?.(position);
    }
    draw();
    frame = requestAnimationFrame(tick);
  };
  const clear = () => {
    cancelAnimationFrame(frame);
    frame = 0;
    previous = 0;
    if (active) {
      mixer?.stopAllAction();
      mixer?.uncacheRoot(active.root);
      scene.remove(active.root);
    }
    if (skeleton) { scene.remove(skeleton); skeleton.dispose(); }
    active = undefined;
    mixer = undefined;
    skeleton = undefined;
  };
  return {
    refresh() {
      const { preview, view } = props();
      const changed = active !== preview;
      if (changed) {
        clear();
        active = preview;
        scene.add(preview.root);
        if (preview.clips[0]) {
          mixer = new AnimationMixer(preview.root);
          mixer.clipAction(preview.clips[0]).play();
        }
        skeleton = new SkeletonHelper(preview.root);
        skeleton.renderOrder = 10;
        scene.add(skeleton);
        frameObject();
      } else if (!view.position && prior?.position) frameObject();
      if (skeleton) skeleton.visible = view.joints;
      if (changed || view.wire !== prior?.wire) preview.root.traverse(node => {
        if (node instanceof Mesh) for (const material of [node.material].flat()) material.wireframe = view.wire;
      });
      if (changed || prior?.time !== view.time || view.play !== prior?.play) {
        position = view.time;
        mixer?.setTime(position);
      }
      prior = view;
      if (!view.play) { cancelAnimationFrame(frame); previous = 0; frame = 0; }
      else if (!frame && mixer) frame = requestAnimationFrame(tick);
      draw();
    },
    destroy() {
      observer.disconnect();
      clear();
      controls.dispose();
      renderer.dispose();
    },
  };
}

export function Viewport(props: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const live = useRef(props);
  live.current = props;
  const mounted = useRef<ReturnType<typeof mount>>(undefined);
  const [error, setError] = useState('');
  useEffect(() => {
    try { mounted.current = mount(canvas.current!, () => live.current); }
    catch { setError('This device cannot display 3D. Enable hardware acceleration and reload, or download your model.'); }
    return () => { mounted.current?.destroy(); mounted.current = undefined; };
  }, []);
  useEffect(() => { mounted.current?.refresh(); }, [props.preview, props.view]);
  return <>
    <canvas ref={canvas} aria-label={props.title ?? '3D workspace'} />
    {error && <p className="mesh-view-error" role="alert">{error}</p>}
  </>;
}
