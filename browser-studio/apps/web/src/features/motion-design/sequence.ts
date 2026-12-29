import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { curves, type Curve, type Design, type Layer } from './paint.ts';
import { chartExample, frameKeys, type Composition } from './project.ts';

// Only send timing data. Logos, drafts, strings and edited artwork stay on the
// main thread. Moving an unkeyed layer or changing a colour needs no recompile.
export type TrackTiming = Pick<Layer, 'kind'|'start'|'end'|'keys'>;
export interface SceneTiming {
  mode: Design['mode']; seconds: number; speed:number; curve:Curve;
  layers:TrackTiming[];
}
export interface Program { scenes:SceneTiming[]; fps:number; example?:SceneTiming }
export interface Frame { at:number; layers:Record<string,number>[]; example?:Record<string,number>[] }
export type Input = {action:'open'; program:Program} | {action:'play'|'seek'|'export'; at:number; id:number};
type Output = {error:string} | {id:number;frame:Frame};
function timing(scene:Design, fps:number):SceneTiming {
  return {
    mode:scene.mode, seconds:scene.seconds, speed:scene.speed, curve:scene.curve ?? curves.Quick!,
    layers:scene.layers!.map(({kind,start,end,keys}) => ({
      kind,start,end,keys:keys && frameKeys(keys,scene.seconds*fps),
    })),
  };
}
export function useSequence(project:Composition, example:boolean, ready:boolean, playing:boolean, at:number, seek:(n:number)=>void) {
  const [retry, restart] = useState(0);
  const [error, warn] = useState('');
  const [current, show] = useState<{program:string; frame:Frame}>();
  const worker = useRef<Worker>(undefined);
  const request = useRef(0);
  const preview = useRef(0);
  const pending = useRef<{id:number; resolve:(frame:Frame)=>void; reject:(e:Error)=>void}>(undefined);
  const paused = playing ? undefined : at;
  const program = useMemo(() => ready ? JSON.stringify({
    fps:project.fps, scenes:project.scenes.map(scene => timing(scene,project.fps)),
    example:example ? timing(chartExample,project.fps) : undefined,
  } satisfies Program) : '',[ready,project,example]);
  useLayoutEffect(() => {
    if (!program) return;
    warn('');
    let engine: Worker | undefined;
    const close = (message:string) => {
      if (engine !== worker.current) return;
      engine?.terminate();
      worker.current = undefined;
      pending.current?.reject(Error(message));
      pending.current = undefined;
    };
    const fail = (message:string) => {
      if (engine !== worker.current) return;
      close(message);
      warn(message);
    };
    try {
      engine = new Worker(new URL('./theatre.worker.ts', import.meta.url), {type:'module'});
      worker.current = engine;
      engine.onerror = engine.onmessageerror = () => fail('Could not open the animation engine. Retry or reload Motion Design.');
      engine.onmessage = ({data}:MessageEvent<Output>) => {
        if (engine !== worker.current) return;
        if ('error' in data) { fail(data.error); return; }
        if (data.id === pending.current?.id) {
          pending.current.resolve(data.frame);
          pending.current = undefined;
        } else if (data.id === preview.current) {
          show({program, frame:data.frame});
          seek(data.frame.at);
        }
      };
      engine.postMessage({action:'open', program:JSON.parse(program)} satisfies Input);
    } catch { fail('Allow workers in this browser and retry to open your animation.'); }
    return () => close('The animation was closed.');
  },[program,retry,seek]);
  // Invalidate previous playback messages before a scrub or pause can paint.
  useLayoutEffect(() => {
    preview.current = ++request.current;
    worker.current?.postMessage({action:playing ? 'play' : 'seek', at, id:preview.current} satisfies Input);
  },[program,retry,paused,playing,seek]);
  const sample = (n:number, signal:AbortSignal) => new Promise<Frame>((resolve,reject) => {
    signal.throwIfAborted();
    if (!worker.current) { reject(Error('Reopen the animation and try exporting again.')); return; }
    const id = ++request.current;
    const stop = () => {
      if (pending.current?.id === id) pending.current = undefined;
      reject(signal.reason);
    };
    signal.addEventListener('abort',stop,{once:true});
    pending.current = {
      id,
      resolve(frame) { signal.removeEventListener('abort',stop); resolve(frame); },
      reject(error) { signal.removeEventListener('abort',stop); reject(error); },
    };
    worker.current.postMessage({action:'export',at:n,id} satisfies Input);
  });
  return {frame:current?.program === program && current.frame.at === at ? current.frame : undefined,
    sample,error,retry:()=>restart(n=>n+1)};
}
