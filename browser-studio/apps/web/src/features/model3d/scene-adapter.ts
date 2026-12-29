import { registerViewport } from '@studio/playcanvas-editor';
import { Application, BoundingBox, Color, Entity, EventHandler, Gizmo, Quat, Vec3, type Asset as Container } from 'playcanvas';
import type { Input } from './mesh.ts';
import type { Model, View } from './project.ts';
import { actorFile, shotLights, type Actor, type Layout, type Pose } from './shot.ts';

interface Host {
  select(id: string): void;
  transform(actor: Actor): void;
  pose(value: Pose): void;
  interrupted(): void;
}
const vector = (values: number[]) => new Vec3().fromArray(values);
const rgb = (hex: number) => new Color((hex >> 16) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255);

function bounds(entity: Entity) {
  let box: BoundingBox | undefined;
  for (const render of entity.findComponents('render')) for (const mesh of render.meshInstances) {
    if (box) box.add(mesh.aabb);
    else box = mesh.aabb.clone();
  }
  return box ?? new BoundingBox(entity.getPosition().clone(), new Vec3(1, 1, 1));
}

function setTransform(entity: Entity, actor: Actor) {
  entity.setLocalPosition(vector(actor.position));
  entity.setLocalEulerAngles(vector(actor.rotation));
  entity.setLocalScale(vector(actor.scale));
}

export function openEditor(canvas: HTMLCanvasElement, host: Host) {
  const lifetime = new AbortController();
  const { signal } = lifetime;
  const app = new Application(canvas, { devtools: false, graphicsDeviceOptions: { antialias: true, alpha: false } });
  app.autoRender = false;
  const draw = () => { app.renderNextFrame = true; };
  const stage = new Entity('Stage', app);
  const camera = Object.assign(new Entity('Shot', app), { focus: new Vec3(), __editorCamera: true });
  camera.addComponent('camera', { clearColor: rgb(0x191c20), fov: 38, nearClip: 0.01, farClip: 10000 });
  camera.setPosition(0, 0, 6);
  app.root.addChild(stage);
  app.root.addChild(camera);
  for (const { position, intensity, color } of shotLights) {
    const light = new Entity('Studio light', app);
    light.addComponent('light', { type: 'directional', color: rgb(color), intensity });
    light.setLocalRotation(new Quat().setFromDirections(new Vec3(0, -1, 0), vector(position).normalize().mulScalar(-1)));
    app.root.addChild(light);
  }

  const layer = Gizmo.createLayer(app, 'Axis Gizmo Immediate');
  const settings: Record<string, unknown> = {
    'editor.zoomSensitivity': 4, 'editor.gizmoSize': 1, 'editor.gizmoPreset': 'default',
    'editor.showViewCube': true, 'editor.viewCubeSize': 0.8,
  };
  const preferences = Object.assign(new EventHandler(), {
    get: (key: string) => settings[key], emit: EventHandler.prototype.fire,
  });
  const entities = new Map<string, Entity>();
  const resources = new Map<Actor['file'], Container<'container'>>();
  let handles: ReturnType<typeof observe>[] = [];
  let tool: View['tool'];
  let dragging = false;
  // A focus transition, a wheel gesture and a drag can overlap.
  let cameraActions = 0;
  let previewing = false;
  let changed = false;
  let elapsed = 0;
  let generation = 0;
  const methods = new Map<string, (...args: any[]) => unknown>();
  const editor = Object.assign(new EventHandler(), {
    signal, emit: EventHandler.prototype.fire,
    call: (name: string, ...args: any[]) => methods.get(name)?.(...args),
    method: (name: string, fn: (...args: any[]) => unknown) => { methods.set(name, fn); },
    api: { globals: { history: { add: () => {
      const handle = handles[0];
      if (handle) host.transform(handle.value);
    } } } },
  });

  // PlayCanvas writes a transform many times during one drag. Its history event commits it once.
  function observe(actor: Actor, entity: Entity) {
    const handle = {
      entity, value: { ...actor }, history: { enabled: true },
      set: (property: 'position' | 'rotation' | 'scale', value: number[]) => { handle.value[property] = value; },
      latest: () => handle,
    };
    return handle;
  }
  const read = (): Pose => ({
    position: camera.getPosition().toArray(), rotation: camera.getRotation().toArray(), target: camera.focus.toArray(),
  });
  function setCamera(pose: Pose) {
    camera.setPosition(vector(pose.position));
    camera.setRotation(new Quat().fromArray(pose.rotation));
    camera.focus.copy(vector(pose.target));
    editor.fire('camera:change', camera);
    draw();
  }
  const selection = () => handles[0] && bounds(handles[0].entity);
  editor.method('viewport:app', () => app);
  editor.method('viewport:canvas', () => ({ dom: canvas, pixelRatio: 1 }));
  editor.method('layout.viewport', () => ({ dom: canvas.parentElement }));
  editor.method('viewport:render', draw);
  editor.method('settings:user', () => preferences);
  editor.method('camera:current', () => camera);
  editor.method('camera:history:start', () => {
    if (previewing) host.interrupted();
    cameraActions++;
  });
  editor.method('camera:history:stop', () => { cameraActions = Math.max(0, cameraActions - 1); elapsed = 0; });
  editor.method('gizmo:layers', () => layer);
  editor.method('gizmo:type', () => previewing ? 'camera' : tool);
  editor.method('selector:type', () => handles.length ? 'entity' : null);
  editor.method('selector:items', () => handles);
  editor.method('selection:aabb', selection);
  editor.method('entities:root', () => stage);
  editor.method('entities:aabb', () => bounds(stage));
  editor.on('gizmo:transform:drag', (active: boolean) => { dragging = active; });
  editor.on('viewport:pick:node', (entity: Entity) => {
    for (const [id, parent] of entities) if (entity === parent || entity.isDescendantOf(parent)) {
      host.select(id);
      return;
    }
  });
  registerViewport(editor);
  editor.fire('load');
  editor.fire('viewport:load', app);
  editor.fire('scene:load');
  editor.fire('permissions:writeState', true);
  editor.fire('settings:user:load');
  const resize = () => {
    const width = canvas.clientWidth, height = canvas.clientHeight;
    if (!width || !height) return;
    app.graphicsDevice.resizeCanvas(width, height);
    editor.fire('viewport:resize', width, height);
    draw();
  };
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  resize();

  // The upstream tap recognizer consumes mouse events. Bridge one-finger drags on touch screens.
  const touch = (event: PointerEvent) => {
    if (event.pointerType === 'mouse' || !event.isPrimary) return;
    if (event.type === 'pointerdown') {
      event.preventDefault();
      canvas.setPointerCapture(event.pointerId);
      editor.fire('viewport:hover', true);
    }
    const type = event.type === 'pointerdown' ? 'mousedown' : event.type === 'pointermove' ? 'mousemove' : 'mouseup';
    canvas.dispatchEvent(new MouseEvent(type, { bubbles: true, clientX: event.clientX, clientY: event.clientY, button: 0 }));
  };
  for (const name of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel'] as const) {
    canvas.addEventListener(name, touch, { signal });
  }
  canvas.addEventListener('contextmenu', event => event.preventDefault(), { signal });
  canvas.addEventListener('keydown', event => editor.fire('hotkey:shift', event.shiftKey), { signal });
  canvas.addEventListener('keyup', event => editor.fire('hotkey:shift', event.shiftKey), { signal });
  const lastPosition = camera.getPosition().clone(), lastRotation = camera.getRotation().clone();
  app.on('update', (dt: number) => {
    editor.fire('viewport:preUpdate', dt);
    editor.fire('viewport:update', dt);
    editor.fire('viewport:postUpdate', dt);
    if (app.renderNextFrame) editor.fire('viewport:gizmoUpdate');
    if (cameraActions || changed) {
      if (!lastPosition.equals(camera.getPosition()) || !lastRotation.equals(camera.getRotation())) {
        changed = true;
        elapsed = 0;
      }
      if (!cameraActions && changed && (elapsed += dt) > 0.06) {
        changed = false;
        host.pose(read());
      }
    }
    lastPosition.copy(camera.getPosition());
    lastRotation.copy(camera.getRotation());
  });
  app.start();

  function release(asset: Container<'container'>) {
    app.assets.remove(asset);
    asset.unload();
  }
  function clearActors() {
    handles = [];
    editor.fire('selector:change');
    for (const entity of entities.values()) entity.destroy();
    entities.clear();
  }
  async function load(model: Model, input: Input, layout: Layout) {
    const revision = ++generation;
    clearActors();
    for (const asset of resources.values()) release(asset);
    resources.clear();
    for (const actor of layout.actors) {
      let asset = resources.get(actor.file);
      if (!asset) {
        const file = await actorFile(model, input, actor.file);
        if (signal.aborted || generation !== revision) return;
        const url = URL.createObjectURL(file);
        try {
          asset = await new Promise<Container<'container'>>((resolve, reject) =>
            app.assets.loadFromUrlAndFilename(url, 'object.glb', 'container', (error, value) => {
              if (error || !value?.resource) reject(error ?? Error('Could not open the object.'));
              else resolve(value);
            }));
        } finally { URL.revokeObjectURL(url); }
        if (signal.aborted) return;
        if (generation !== revision) { release(asset); return; }
        resources.set(actor.file, asset);
      }
      const container = asset.resource!;
      const entity = new Entity(actor.name, app);
      const mesh = container.instantiateRenderEntity();
      entity.addChild(mesh);
      stage.addChild(entity);
      const clip = container.animations[0]?.resource;
      if (clip) {
        mesh.addComponent('anim');
        mesh.anim!.assignAnimation('Take', clip);
        mesh.anim!.baseLayer!.play('Take');
        mesh.anim!.baseLayer!.pause();
      }
      setTransform(entity, actor);
      entities.set(actor.id, entity);
      draw();
    }
  }
  function focus(factor?: number, all = false) {
    const box = all ? bounds(stage) : selection() ?? bounds(stage);
    const ratio = canvas.clientHeight / Math.max(1, canvas.clientWidth);
    const distance = factor ? Math.max(0.05, camera.getPosition().distance(camera.focus) * factor)
      : Math.max(0.1, box.halfExtents.length() * 3.6 * Math.max(1, ratio));
    editor.call('camera:focus', factor ? camera.focus.clone() : box.center, distance);
  }
  return {
    load, read, focus,
    aspect: () => canvas.clientWidth / Math.max(1, canvas.clientHeight),
    pending: () => changed ? read() : undefined,
    sync(layout: Layout, view: View) {
      if (dragging) return;
      const actor = layout.actors.find(item => item.id === view.selected) ?? layout.actors[0]!;
      for (const item of layout.actors) {
        const entity = entities.get(item.id);
        if (entity) setTransform(entity, item);
      }
      const selected = entities.get(actor.id);
      handles = selected ? [observe(actor, selected)] : [];
      tool = view.tool ?? 'translate';
      editor.fire('gizmo:snap', !!view.snap, 1);
      editor.fire('selector:change', 'entity');
      draw();
    },
    show(pose: Pose, progress: number, playing: boolean) {
      if (previewing !== playing) {
        previewing = playing;
        editor.fire('gizmo:type');
        editor.fire('viewport:fullscreenMode', playing);
      }
      if (!cameraActions && !changed) setCamera(pose);
      for (const entity of entities.values()) {
        const animation = entity.findComponent('anim')?.baseLayer;
        if (animation) animation.activeStateCurrentTime = progress * animation.activeStateDuration;
      }
      draw();
    },
    close() {
      lifetime.abort();
      observer.disconnect();
      clearActors();
      editor.fire('scene:unload');
      editor.off();
      preferences.off();
      for (const asset of resources.values()) release(asset);
      app.destroy();
    },
  };
}
