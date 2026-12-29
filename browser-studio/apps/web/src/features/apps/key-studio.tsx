import {useEffect,useRef,useState} from 'react';
import {extractSequence,pickColor,readKeySource,removeColor,type KeySource} from './key-color.ts';

export function KeyStudio({file}:{file:Blob}){
  const [source,setSource]=useState<KeySource>();
  const canvas=useRef<HTMLCanvasElement>(null);
  const active=useRef<AbortController|null>(null);
  const [color,selectColor]=useState('#00ff00');
  const [amount,threshold]=useState(25);
  const [start,from]=useState('0');
  const [seconds,length]=useState(1);
  const [count,progress]=useState('');
  const [zip,output]=useState('');
  const [error,fail]=useState('');
  const [attempt,retry]=useState(0);
  useEffect(()=>{
    const control=new AbortController();
    fail('');
    void readKeySource(file,control.signal).then(result=>{
      if(control.signal.aborted)return;
      setSource(result);
      selectColor(pickColor(result.pixels,1,1));
    },e=>{if(!control.signal.aborted)fail(e instanceof Error?e.message:'Choose another clip.')});
    return ()=>{control.abort();active.current?.abort()};
  },[file,attempt]);
  useEffect(()=>()=>{if(zip)URL.revokeObjectURL(zip)},[zip]);
  useEffect(()=>{
    if(!source||!canvas.current)return;
    const {width,height,data}=source.pixels;
    const ctx=canvas.current.getContext('2d');
    if(!ctx)return;
    const matte=new ImageData(new Uint8ClampedArray(data),width,height);
    removeColor(matte.data,color,amount);
    ctx.putImageData(matte,0,0);
  },[color,amount,source]);
  const write=async()=>{
    if(active.current)return;
    const control=new AbortController();
    active.current=control;
    fail('');output('');progress('Preparing frames…');
    try{
      const next=await extractSequence(file,{color,amount,seconds,start:start.trim()?Number(start):NaN},control.signal,(n,all)=>progress('Frame '+n+' of '+all));
      if(!control.signal.aborted)output(URL.createObjectURL(next));
    }catch(e){
      fail(control.signal.aborted?'Stopped. You can change the settings and try again.':e instanceof Error?e.message:'Try a shorter clip.');
    }finally{progress('');active.current=null}
  };
  return <section className="color-key">
    <h2>Remove one color locally</h2>
    <p>For a plain backdrop, tap its color in the opening frame. Adjust the range to clear similar colors. The checkerboard marks transparent pixels.</p>
    {!source&&!error&&<p role="status">Opening clip…</p>}
    {source&&<>
      <canvas width={source.pixels.width} height={source.pixels.height} ref={canvas} aria-label="First frame with selected color removed"
        onClick={e=>{
          if(count)return;
          const r=e.currentTarget.getBoundingClientRect();
          selectColor(pickColor(source.pixels,(e.clientX-r.left)*source.pixels.width/r.width,(e.clientY-r.top)*source.pixels.height/r.height));
          output('');
        }}/>
      <fieldset disabled={Boolean(count)} onChange={()=>output('')}>
        <label>Backdrop<input type="color" value={color} onChange={e=>selectColor(e.target.value)}/></label>
        <label>Range · {amount}<input type="range" min={0} max={160} value={amount} onChange={e=>threshold(Number(e.target.value))}/></label>
        <label>Start in seconds<input className="input" type="number" min={0} step={.125} max={source.duration} value={start} onChange={e=>from(e.target.value)}/></label>
        <label>Clip length<select className="input" value={seconds} onChange={e=>length(Number(e.target.value))}>
          {[1,2,4].map(n=><option key={n} value={n}>{n} s</option>)}
        </select></label>
      </fieldset>
      <p>Up to {source.duration.toFixed(2)} s available. Save up to four seconds as a ZIP of transparent PNGs at 8 frames per second, at most 640 px on the long side. No audio.</p>
      {count?<div className="row"><span role="status">{count}</span><button type="button" className="chip" onClick={()=>active.current?.abort()}>Stop</button></div>:
        <button type="button" className="btn" onClick={()=>void write()}>Prepare transparent frames</button>}
      {zip&&<a className="btn" download="transparent-frames.zip" href={zip}>Save transparent frames</a>}
    </>}
    {error&&<p role="alert">{error}</p>}
    {!source&&error&&<button type="button" className="chip" onClick={()=>retry(attempt+1)}>Retry preview</button>}
    <p className="dim">For a moving or uneven background, choose a video matting source below.</p>
  </section>;
}
