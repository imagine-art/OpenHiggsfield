import {Button} from '@openhiggsfield/ui';
import {useEffect,useRef,useState} from 'react';
import {type Media,toMedia} from '../../kit/media.ts';

type Job=(signal:AbortSignal,status:(text:string)=>void)=>Promise<string>;

export function useAudioJob() {
  const task=useRef<AbortController|null>(null);
  const [busy,wait]=useState(false);
  const [note,report]=useState('');
  const [failed,fail]=useState(false);
  useEffect(()=>()=>{task.current?.abort();task.current=null;},[]);
  async function run(job:Job){
    if(task.current)return;
    const controller=new AbortController();
    task.current=controller;
    wait(true);fail(false);report('Preparing');
    try {
      const message=await job(controller.signal,report);
      if(task.current===controller)report(message);
    } catch(e) {
      if(task.current===controller) {
        fail(!controller.signal.aborted);
        report(controller.signal.aborted?'Stopped. Check any submitted paid jobs before retrying.':(e as Error).message);
      }
    } finally {
      if(task.current===controller){task.current=null;wait(false);}
    }
  }
  return {busy,run,report, status:<>
    {busy&&<Button onClick={()=>task.current?.abort()}>Stop</Button>}
    {note&&<p className="small" role={failed?'alert':'status'}>{note}</p>}
  </>};
}

export function Recorder({onPick,onBusy,limit=300}:{onPick:(value:Media)=>void;onBusy:(busy:boolean)=>void;limit?:number}) {
  const active=useRef<MediaRecorder|null>(null);
  const timer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined);
  const present=useRef(false);
  const [error,raise]=useState('');
  const [state,show]=useState<'idle'|'request'|'recording'>('idle');
  useEffect(()=>{
    present.current=true;
    return ()=>{
      present.current=false;
      clearTimeout(timer.current);
      const recorder=active.current;
      if(recorder){
        recorder.onstop=recorder.onerror=recorder.ondataavailable=null;
        if(recorder.state!=='inactive')recorder.stop();
        recorder.stream.getTracks().forEach(track=>track.stop());
      }
    };
  },[]);
  async function record() {
    if(state!=='idle')return;
    raise('');show('request');onBusy(true);
    let stream:MediaStream|undefined;
    try {
      stream=await navigator.mediaDevices.getUserMedia({audio:true});
      if(!present.current) {stream.getTracks().forEach(track=>track.stop());return;}
      const recorder=new MediaRecorder(stream);
      active.current=recorder;
      const chunks:Blob[]=[];
      recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};
      let failed=false;
      recorder.onerror=()=>{failed=true;raise('Recording stopped unexpectedly. Check your microphone and try again.');};
      recorder.onstop=()=>{
        clearTimeout(timer.current);
        recorder.stream.getTracks().forEach(track=>track.stop());
        active.current=null;
        if(!present.current)return;
        show('idle');onBusy(false);
        if(failed)return;
        try {
          if(!chunks.length)throw Error('No audio was captured. Record a longer sample.');
          const type=chunks[0]!.type||recorder.mimeType;
          const ext=type.includes('mp4')?'m4a':type.includes('ogg')?'ogg':'webm';
          onPick(toMedia(new Blob(chunks,{type}),'Microphone.'+ext));
        }catch(e){raise((e as Error).message);}
      };
      recorder.start();
      timer.current=setTimeout(()=>{if(recorder.state==='recording')recorder.stop();},limit*1000);
      show('recording');
    } catch {
      stream?.getTracks().forEach(track=>track.stop());
      active.current=null;
      if(present.current){raise('Allow microphone access or choose a recording.');show('idle');onBusy(false);}
    }
  }
  if(!navigator.mediaDevices?.getUserMedia||typeof MediaRecorder==='undefined')
    return <small>Recording needs a recent browser on a secure page. You can still upload a file.</small>;
  return <>
    {state==='recording'?<Button onClick={()=>{if(active.current?.state==='recording')active.current.stop();}}>Stop recording</Button>:
      <Button disabled={state==='request'} onClick={()=>void record()}>{state==='request'?'Waiting for permission':'Record with microphone'}</Button>}
    {error&&<small role="alert">{error}</small>}
  </>;
}
