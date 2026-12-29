// @excalidraw/excalidraw 0.18.1, MIT (see EXCALIDRAW-LICENSE.txt).
// https://github.com/excalidraw/excalidraw/tree/a2ec2889babf7d2295469c6d90ebe77fae57df84
import { CaptureUpdateAction, Excalidraw, sceneCoordsToViewportCoords } from '@excalidraw/excalidraw';
import type { AppState, ExcalidrawImperativeAPI, PointerDownState } from '@excalidraw/excalidraw/types';
import type { ExcalidrawElement } from '@excalidraw/excalidraw/element/types';
import { picturePoint, type Point } from '@openhiggsfield/studio-core';
import { useLayoutEffect, useRef, useState } from 'react';

// The studio provides the toolbar and lettering. Neither shape tool needs
// a web font, and no font request should ever go to the default CDN.
(window as Window & { EXCALIDRAW_ASSET_PATH?: string }).EXCALIDRAW_ASSET_PATH = new URL('.', document.baseURI).href;

interface Props {
  width: number;
  height: number;
  zoom: number;
  tool: 'box' | 'brush' | 'mask';
  disabled: boolean;
  render: (g: CanvasRenderingContext2D, points: Point[]) => void;
  commit: (points: Point[]) => void;
  undo: () => void;
  redo: () => void;
}

// The editor covers only the visible viewport, even at 8×. Strokes belong
// to the full image, in the same coordinates as older drafts and ORA masks.
function path(element: ExcalidrawElement, point: (x: number, y: number) => Point) {
  if (element.type === 'rectangle')
    return [point(element.x, element.y), point(element.x + element.width, element.y + element.height)];
  if (element.type !== 'freedraw') return [];
  return element.points.map(([x, y]) => point(element.x + x, element.y + y));
}

export default function DrawingSurface({width,height,zoom,tool,disabled,render,commit,undo,redo}: Props) {
  const [api, setApi] = useState<ExcalidrawImperativeAPI>();
  const photo = useRef<HTMLCanvasElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const drawing = useRef<PointerDownState | null>(null);
  const lastVersion = useRef<number | undefined>(undefined);
  const type = tool === 'box' ? 'rectangle' : 'freedraw';

  // The live matte must use the same hide/restore brush as extraction and export.
  const draw = (points: Point[]) => {
    const g = photo.current?.getContext('2d');
    if (!g) return;
    g.clearRect(0, 0, width, height);
    render(g, points);
  };
  useLayoutEffect(() => { draw([]); }, [width,height,render]);
  useLayoutEffect(() => { api?.refresh(); }, [api,zoom]);
  function coordinates(state: AppState) {
    const bounds = photo.current!.getBoundingClientRect();
    return (sceneX: number, sceneY: number) => {
      const {x,y} = sceneCoordsToViewportCoords({sceneX,sceneY}, state);
      return picturePoint(x,y,bounds);
    };
  }
  function clearGesture() {
    drawing.current = null;
    // Excalidraw enables pen-only input on first stylus use. Our single brush
    // also needs to accept a finger again once the pen stroke ends.
    api?.updateScene({elements:[],appState:{selectedElementIds:{},newElement:null,penMode:false,cursorButton:'up'},
      captureUpdate:CaptureUpdateAction.NEVER});
    api?.history.clear();
    draw([]);
  }
  function finish(state: PointerDownState) {
    // A cancelled stroke can deliver its cleanup callback on the next press.
    if (!api || drawing.current !== state || !photo.current) return;
    const {origin} = state;
    const point = coordinates(api.getAppState());
    const element = api.getSceneElements().at(-1);
    const points = element && element.type === type ? path(element,point) : [];
    // A tap is a single dab. The freehand editor can omit tiny elements
    // or emit a pair of nearly coincident points to represent one.
    const start = point(origin.x,origin.y);
    const tap = !points.length || (type === 'freedraw' && points.every(p =>
      Math.hypot((p.x-start.x)*width,(p.y-start.y)*height) < .01));
    clearGesture();
    if (!disabled) commit(tap ? [start] : points);
  }

  return <>
    <canvas ref={photo} className="layers-photo" width={width} height={height} aria-hidden />
    <div ref={host} className="layers-drawing" style={{width:100/zoom+'%',height:100/zoom+'%'}} inert={disabled}
      onWheelCapture={e=>e.stopPropagation()}
      onDoubleClickCapture={e=>e.stopPropagation()}
      onDropCapture={e=>{e.preventDefault();e.stopPropagation();}}
      onContextMenuCapture={e=>{e.preventDefault();e.stopPropagation();}}
      onPointerEnter={()=>api?.refresh()}
      onPointerDownCapture={e=>{if (!e.isPrimary || e.button !== 0) e.stopPropagation();}}
      onPointerMoveCapture={e=>{if (!e.isPrimary) e.stopPropagation();}}
      onPointerUpCapture={e=>{if (!e.isPrimary) e.stopPropagation();}}
      onPointerCancelCapture={e=>{if (e.isPrimary) clearGesture();}}
      onKeyDownCapture={e=>{
        e.stopPropagation();
        if (!(e.metaKey || e.ctrlKey)) return;
        const key = e.key.toLowerCase();
        if (key === 'z' || key === 'y') {
          e.preventDefault();
          if (!disabled && !drawing.current) (e.shiftKey || key === 'y' ? redo : undo)();
        }
      }}>
      <Excalidraw excalidrawAPI={setApi} zenModeEnabled gridModeEnabled={false} objectsSnapModeEnabled={false}
        handleKeyboardGlobally={false} aiEnabled={false} validateEmbeddable={false} onPaste={()=>false}
        UIOptions={{tools:{image:false},canvasActions:{export:false,loadScene:false,saveToActiveFile:false,saveAsImage:false}}}
        initialData={{appState:{
          activeTool:{type,locked:true,customType:null,lastActiveTool:null},
          viewBackgroundColor:'transparent',currentItemRoughness:0,currentItemStrokeWidth:1,
          currentItemRoundness:'sharp',currentItemStrokeColor:'#d1fe17',currentItemBackgroundColor:'transparent',
        }}}
        onPointerDown={(_,state)=>{drawing.current=state;lastVersion.current=undefined;}}
        onChange={(_,state)=>{
          if (state.isLoading || !host.current) return;
          if (!drawing.current && state.activeTool.type !== type) api?.setActiveTool({type,locked:true});
          const surface = host.current.querySelector('canvas.interactive');
          if (surface && !surface.classList.contains('paint-surface')) {
            surface.classList.add('paint-surface');
            surface.setAttribute('aria-label',tool === 'box' ? 'Draw a selection box' : tool === 'mask' ? 'Paint the mask' : 'Paint a selection');
          }
          const element=state.newElement;
          if (!drawing.current || element?.type !== type || lastVersion.current === element.version) return;
          lastVersion.current=element.version;
          draw(path(element,coordinates(state)));
        }}
        onPointerUp={(_,state)=>queueMicrotask(()=>finish(state))}/>
    </div>
  </>;
}
