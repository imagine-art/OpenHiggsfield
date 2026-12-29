import { Button, IconButton } from '@openhiggsfield/ui';
import { ZoomIn, ZoomOut } from 'lucide-react';
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';

export type PictureViewState = {zoom:number; x:number; y:number};
export const fitPicture:PictureViewState = {zoom:1,x:0,y:0};

/** Zoom the drawing surface, never the actual image. Pointer coordinates
 * remain relative to the full surface, including its part outside the frame. */
export function PictureView({ratio,view,onView,children,disabled}:{
  ratio:number; view:PictureViewState; onView:(v:PictureViewState)=>void; children:ReactNode; disabled?:boolean;
}) {
  const [pan,setPan] = useState(false);
  const start = useRef<{x:number; y:number}|null>(null);
  const mat = useRef<HTMLDivElement>(null);
  const {zoom,x,y}=view;
  useLayoutEffect(()=>{
    const el=mat.current!;
    el.scrollLeft=x*(el.scrollWidth-el.clientWidth);
    el.scrollTop=y*(el.scrollHeight-el.clientHeight);
  },[x,y,zoom,ratio]);
  const setZoom = (z:number) => {
    if (z===1) setPan(false);
    onView(z===1 ? fitPicture : {zoom:z,x:zoom===1?.5:x,y:zoom===1?.5:y});
  };
  return <>
    <div ref={mat} style={{width:'min(100%, '+63*ratio+'dvh)',aspectRatio:ratio,overflow:'auto',margin:'auto',direction:'ltr'}}
      onScroll={e=>{
        const el=e.currentTarget;
        const dx=el.scrollWidth-el.clientWidth, dy=el.scrollHeight-el.clientHeight;
        if (zoom>1 && (Math.abs(dx*x-el.scrollLeft)>.5 || Math.abs(dy*y-el.scrollTop)>.5))
          onView({zoom,x:dx?el.scrollLeft/dx:0,y:dy?el.scrollTop/dy:0});
      }}>
      <div style={{position:'relative',width:zoom*100+'%',aspectRatio:ratio}}>
        {children}
        {pan && zoom>1 && <div aria-label="Drag to pan" style={{position:'absolute',inset:0,cursor:'grab',touchAction:'none'}}
          onPointerDown={e=>{
            const el=mat.current!;
            start.current={x:e.clientX+el.scrollLeft,y:e.clientY+el.scrollTop};
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={e=>{
            if (start.current) mat.current?.scrollTo(start.current.x-e.clientX,start.current.y-e.clientY);
          }}
          onLostPointerCapture={()=>{start.current=null;}}/>}
      </div>
    </div>
    <div className="row wrap" style={{justifyContent:'center',padding:6}}>
      <IconButton label="Zoom out" disabled={disabled || zoom<=1} onClick={()=>setZoom(zoom/2)}><ZoomOut size={16}/></IconButton>
      <small>{zoom*100}%</small>
      <IconButton label="Zoom in" disabled={disabled || zoom>=8} onClick={()=>setZoom(zoom*2)}><ZoomIn size={16}/></IconButton>
      <Button size="small" disabled={disabled || zoom===1} onClick={()=>setZoom(1)}>Fit</Button>
      {zoom>1 && <Button size="small" disabled={disabled} aria-pressed={pan} onClick={()=>setPan(!pan)}>{pan?'Resume editing':'Pan'}</Button>}
    </div>
  </>;
}
