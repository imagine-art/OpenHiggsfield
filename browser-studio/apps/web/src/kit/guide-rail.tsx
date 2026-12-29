import useEmblaCarousel from 'embla-carousel-react';
import {ArrowLeft, ArrowRight} from 'lucide-react';
import {useEffect, useState, type ReactNode} from 'react';

const positions = new Map<string,number>();

/** Keep the carousel API out of individual guides and tool cards. */
export function GuideRail({name, children, className='',remember=false}:{name:string;children:ReactNode;className?:string;remember?:boolean}) {
  const [startIndex] = useState(() => remember ? positions.get(name) ?? 0 : 0);
  const [viewport, rail] = useEmblaCarousel({align:'start', containScroll:'trimSnaps', startIndex,
    direction:document.documentElement.dir === 'rtl' ? 'rtl' : 'ltr'});
  const [can, setCan] = useState({prev:false,next:false});
  useEffect(()=>{
    if(!rail)return;
    const sync=()=>{
      if(remember) positions.set(name,rail.selectedScrollSnap());
      setCan({prev:rail.canScrollPrev(),next:rail.canScrollNext()});
    };
    sync();
    rail.on('select',sync).on('reInit',sync);
    return ()=>{rail.off('select',sync).off('reInit',sync)};
  },[rail,remember,name]);
  function scroll(direction:'scrollNext'|'scrollPrev'){
    rail?.[direction](matchMedia('(prefers-reduced-motion: reduce)').matches);
  }
  return <div className={'guide-rail '+className} aria-label={name} role="region">
    <div ref={viewport} className="guide-viewport"><div className="guide-track">{children}</div></div>
    {(can.prev||can.next)&&<div className="guide-arrows">
      <button disabled={!can.prev} aria-label={'Previous '+name} onClick={()=>scroll('scrollPrev')}><ArrowLeft size={18}/></button>
      <button disabled={!can.next} aria-label={'Next '+name} onClick={()=>scroll('scrollNext')}><ArrowRight size={18}/></button>
    </div>}
  </div>
}
