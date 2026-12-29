import { useEffect, useRef, useState } from 'react';
import { drawCards } from './composite.ts';
import { productText, words, type Variant } from './document.ts';

export function Preview({version:v}:{version?:Variant}) {
  const ref = useRef<HTMLDivElement>(null);
  const [problem,say] = useState('');
  useEffect(()=>{
    const place = ref.current;
    say('');
    place?.replaceChildren();
    if (!place || !v?.product.photo) return;
    let here=true;
    const timer = window.setTimeout(()=>void drawCards(v).then(({first,last})=>{
      if (!here) return;
      first.setAttribute('aria-label','Opening card');
      place.append(first);
      if (last) {
        last.setAttribute('aria-label','End card');
        place.append(last);
      }
    },err=>{if(here)say(err.message);}),160);
    return ()=>{here=false;clearTimeout(timer);};
  },[v]);
  return <div className="ad-proof">
    <div ref={ref} className="ad-cards"/>
    {v?.product.photo && <p className="small ad-version" aria-live="polite">
      {[productText(v).name,words(v).offer,v.presenter?.name,v.copy.language,v.ratio].filter(Boolean).join(' · ')}
    </p>}
    {!v?.product.photo && <div className="ad-blank"><img src="./reel/product-shot.jpg" alt="Example product lighting"/><span>Example photo</span></div>}
    {problem && <p role="alert">{problem}</p>}
  </div>;
}
