// @theatre/core 0.7.2 (Apache-2.0), npm gitHead 2351a2c0191afbadacb3f79e611a4788610bb343.
// Core caches immutable projects by ID.
// Terminating this worker releases the previous project's sheets on a timing
// edit or when leaving the editor, without retaining a registry of old drafts.
import { createRafDriver, getProject, onChange } from '@theatre/core';
import type { Curve } from './paint.ts';
import type { Frame, Input, Program, SceneTiming, TrackTiming } from './sequence.ts';

const linear: Curve = [0, 0, 1, 1];
function track(points: [number, number][], [x1, y1, x2, y2]: Curve) {
  return {
    type: 'BasicKeyframedTrack',
    keyframes: points.map(([position, value], i) => ({
      id: 'key' + i, type: 'bezier', position, value,
      handles: [x2, y2, x1, y1], connectedRight: i < points.length - 1,
    })),
  };
}

function animate(layer: TrackTiming, scene: SceneTiming, span: number) {
  // The last visible frame is the endpoint even when a cut follows it.
  const start = span * layer.start / 100;
  const end = span * layer.end / 100;
  const data: Record<string, ReturnType<typeof track>> = {
    progress: track([[start, 0], [end, 1]], linear),
  };
  const entrance = (rate: number, delay = 0, index = 0) => {
    const second = (fraction: number) => start + (end - start) * fraction / scene.speed;
    data['enter' + index] = track([[second(delay), 0], [second(delay + 1/rate), 1]], scene.curve);
  };
  switch (layer.kind) {
    case 'eyebrow': entrance(6); break;
    case 'title':
      if (scene.mode === 'type') {
        // Precompile all allowed lines and bars so typing never resets playback.
        for (let i = 0; i < 6; i++) entrance(3.3, .06 * i, i);
      } else if (scene.mode === 'logo') entrance(3, .18);
      else entrance(6);
      break;
    case 'graphic':
      if (scene.mode === 'chart') {
        for (let i = 0; i < 8; i++) entrance(2.7, .045 * i, i);
      } else entrance(2.2);
      break;
    case 'text': entrance(4); break;
  }
  const keys = layer.keys;
  if (keys?.length) {
    for (const field of ['x','y','size','rotation','opacity'] as const)
      data[field] = track(keys.map(k => [span * k.time, k[field]]), scene.curve);
  }
  return {
    trackData: data,
    trackIdByPropPath: Object.fromEntries(Object.keys(data).map(name => [JSON.stringify([name]), name])),
  };
}

async function open({scenes, example, fps}: Program) {
  const duration = scenes.reduce((sum, scene) => sum + scene.seconds, 0);
  const sheet = (length: number, tracksByObject: Record<string, ReturnType<typeof animate>>) => ({
    staticOverrides: {byObject: {}},
    sequence: {type: 'PositionalSequence', length, subUnitsPerUnit: fps, tracksByObject},
  });
  const inputs = example ? [...scenes, example] : scenes;
  const sheets = inputs.map(scene => sheet(scene.seconds,
    Object.fromEntries(scene.layers.map((layer,i) => ['Layer ' + i, animate(layer, scene, scene.seconds - 1/fps)]))));
  const project = getProject('Motion design', {
    state: {
      definitionVersion: '0.4.0', revisionHistory: [],
      sheetsById: {Playback: sheet(duration, {}), ...Object.fromEntries(sheets.map((s,i) => ['Scene ' + i, s]))},
    },
  });
  await project.ready;
  const scenesAt = sheets.map((s,i) => {
    const timeline = project.sheet('Scene ' + i);
    const objects = Object.entries(s.sequence.tracksByObject).map(([key, tracks]) => {
      const values = Object.fromEntries(Object.keys(tracks.trackData).map(name => [name, 0]));
      return timeline.object(key, values);
    });
    return (second:number) => {
      timeline.sequence.position = second;
      return objects.map(obj => obj.value as Record<string,number>);
    };
  });
  function read(at:number, preview:boolean): Frame {
    let n = at;
    for (const [index, scene] of scenes.entries()) {
      const count = fps * scene.seconds;
      if (n < count) return {
        at, layers: scenesAt[index]!(n/fps),
        example: example && preview ? scenesAt[scenes.length]!(n/(count-1)*(example.seconds-1/fps)) : undefined,
      };
      n -= count;
    }
    throw Error('Move the playhead inside a scene.');
  }

  const clock = project.sheet('Playback').sequence;
  // Workers have no window. Supply Core with its documented custom RAF clock.
  let cancel = () => { /* no tick scheduled yet */ };
  const driver = createRafDriver({
    start() {
      const next = () => {
        if (typeof requestAnimationFrame === 'function') {
          const handle = requestAnimationFrame(tick);
          cancel = () => cancelAnimationFrame(handle);
        } else {
          const handle = setTimeout(() => tick(performance.now()), 1000 / fps);
          cancel = () => clearTimeout(handle);
        }
      };
      function tick(time: number) { next(); driver.tick(time); }
      next();
    },
    stop() { cancel(); },
  });
  let unsubscribe: (() => void) | undefined;
  return ({id, action, at}: Exclude<Input, {action:'open'}>) => {
    unsubscribe?.();
    unsubscribe = undefined;
    clock.pause();
    if (action !== 'play') {
      self.postMessage({id, frame: read(at, action === 'seek')});
      return;
    }
    clock.position = at / fps;
    let last = -1;
    unsubscribe = onChange(clock.pointer.position, seconds => {
      const n = Math.min(duration * fps - 1, Math.floor(seconds * fps));
      if (n === last) return;
      last = n;
      self.postMessage({id, frame: read(n, true)});
    }, driver);
    return clock.play({iterationCount: Infinity, rafDriver: driver});
  };
}

let controller: ReturnType<typeof open>;
self.onmessage = async ({data}:MessageEvent<Input>) => {
  try {
    if (data.action === 'open') {
      controller = open(data.program);
      await controller;
    } else {
      const run = await controller;
      await run(data);
    }
  } catch {
    self.postMessage({error: 'Could not load this animation. Retry or undo the last timing change.'});
  }
};
