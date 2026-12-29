import { useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

export const parseSlides=(text:string)=>text.trim().split(/\n\s*\n/).filter(Boolean).map(part=>{
  const [title='',...lines]=part.split('\n');
  return {title:title.replace(/^#+\s*/,''),lines:lines.map(line=>line.replace(/^[-*]\s*/,''))};
});
const storage='studio.ideas.slides';
export function Slides() {
  const dialog=useRef<HTMLDialogElement>(null);
  const [text,edit]=useState(()=>{try{return localStorage.getItem(storage)??'';}catch{return '';}});
  const [warning,show]=useState('');
  const [index,select]=useState(0);
  const slides=parseSlides(text);
  const move=(step:number)=>select(i=>Math.min(slides.length-1,Math.max(0,i+step)));
  return <div className="ideas-compose ideas-deck">
    <textarea rows={2} value={text} maxLength={16000} aria-label="Slide outline" placeholder="Start with a title. Add a blank line between slides." onChange={e=>{
      edit(e.target.value);
      try{localStorage.setItem(storage,e.target.value);show('');}catch{show('Storage unavailable. Keep a copy of your outline.');}
    }}/>
    <div>
      <span role="status">{warning || slides.length+' slides'}</span>
      <button type="button" disabled={!slides.length} onClick={()=>{select(0);dialog.current?.showModal();}}>Present</button>
    </div>
    <dialog aria-label="Your presentation" ref={dialog} onKeyDown={e=>{
      if(e.key==='ArrowRight')move(1);
      if(e.key==='ArrowLeft')move(-1);
    }}>
      {slides.map((s,i)=><article key={i} data-active={i===index}><h2>{s.title}</h2>
        {s.lines.map((line,k)=><p key={k}>{line}</p>)}</article>)}
      <nav>
        <button aria-label="Previous slide" disabled={index===0} onClick={()=>move(-1)}><ChevronLeft/></button>
        {index+1} / {slides.length}
        <button aria-label="Next slide" disabled={index===slides.length-1} onClick={()=>move(1)}><ChevronRight/></button>
        <button onClick={()=>window.print()}>Print</button>
        <button onClick={()=>dialog.current?.close()}>Edit</button>
      </nav>
    </dialog>
  </div>;
}
