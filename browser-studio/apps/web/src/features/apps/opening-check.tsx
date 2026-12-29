import {useEffect,useRef,useState} from 'react';
import {measureOpening,type OpeningReport} from './opening.ts';

const percent=(value:number)=>(100*value).toFixed(1)+'%';
function Report({report}:{report:OpeningReport}){
  const {width,height,seconds,samples,firstMotion,largestChange}=report;
  const first=samples[0]!;
  const file='data:application/json;charset=utf-8,'+encodeURIComponent(JSON.stringify(report,null,2));
  return <div className="opening-result">
    <strong>{width} × {height} · {samples.length} frames over {seconds.toFixed(2)} s</strong>
    <dl>
      <dt>First frame</dt>
      <dd>{percent(first.contrast)} contrast. {first.brightness<.12?'Try a brighter first frame.':first.contrast<.12?'Try separating the subject from its background.':'The brightness varies across the frame.'}</dd>
      <dt>Movement</dt>
      <dd>{samples.length<2?'Too short to compare frames.':firstMotion===null?'No strong change. Try starting on a gesture.':'First clear change around '+firstMotion.toFixed(2)+' s.'}</dd>
      {samples.length>1&&<><dt>Largest change</dt>
        <dd>{percent(largestChange.change)} at {largestChange.time.toFixed(2)} s. {largestChange.change>=.12?'Check for a cut, flash or sudden camera move.':'The sampled frames shift gradually.'}</dd></>}
    </dl>
    <p className="dim">Every quarter second we compare brightness with the previous sample. Three percent change marks movement. Fast events between frames can be missed.</p>
    <a className="btn" href={file} download="opening.json">Save opening report</a>
  </div>;
}

export function OpeningCheck({file}:{file:Blob}){
  const active=useRef<AbortController|null>(null);
  const [report,setReport]=useState<OpeningReport>();
  const [progress,setProgress]=useState<number>();
  const [error,setError]=useState('');
  useEffect(()=>()=>active.current?.abort(),[]);
  const check=async()=>{
    active.current?.abort();
    const controller=new AbortController();
    active.current=controller;
    setProgress(0);setError('');setReport(undefined);
    try {
      const next=await measureOpening(file,controller.signal,setProgress);
      if(!controller.signal.aborted)setReport(next);
    }catch(e){
      if(active.current===controller)setError(controller.signal.aborted?'Check stopped. Your clip is still here.':e instanceof Error?e.message:'Try another clip.');
    }finally{
      if(active.current===controller){active.current=null;setProgress(undefined);}
    }
  };
  return <section className="opening-check">
    <h2>Check the opening</h2>
    <p>Measure up to three seconds in this tab. This check cannot predict views.</p>
    {progress===undefined?<button className="btn" type="button" onClick={()=>void check()}>{error?'Retry check':report?'Check again':'Measure this clip'}</button>:
      <div className="row"><progress value={progress} max={1} aria-label="Frames measured"/><button className="chip" onClick={()=>active.current?.abort()}>Stop</button></div>}
    {error&&<p role="alert">{error}</p>}
    {report&&<Report report={report}/>}
    <p className="dim">Optional remix below. Generating a new version uses your selected video source.</p>
  </section>;
}
