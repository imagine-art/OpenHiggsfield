import focus from './src/editor/viewport/camera/camera-focus.ts';
import orbit from './src/editor/viewport/camera/camera-orbit.ts';
import pan from './src/editor/viewport/camera/camera-pan.ts';
import look from './src/editor/viewport/camera/camera-look-around.ts';
import fly from './src/editor/viewport/camera/camera-fly.ts';
import zoom from './src/editor/viewport/camera/camera-zoom.ts';
import depth from './src/editor/viewport/camera/camera-depth.ts';
import transforms from './src/editor/viewport/gizmo/gizmo-transform.ts';
import cube from './src/editor/viewport/gizmo/gizmo-view-cube.ts';
import pick from './src/editor/viewport/viewport-pick.ts';
import tap from './src/editor/viewport/viewport-tap.ts';

export function registerViewport(editor) {
  for (const register of [tap, pick, transforms, depth, focus, pan, look, fly, zoom, orbit, cube]) {
    register(editor);
  }
}
