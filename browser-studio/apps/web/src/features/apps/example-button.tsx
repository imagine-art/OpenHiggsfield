import {toast} from '@openhiggsfield/ui';
import {useEffect,useRef,useState} from 'react';
import {toMedia,type Media} from '../../kit/media.ts';

export function ExampleButton({onPick}:{onPick:(media:Media)=>void}){
  const pending=useRef<AbortController|null>(null);
  const [busy,setBusy]=useState(false);
  useEffect(()=>()=>pending.current?.abort(),[]);
  async function pick(){
    const controller=new AbortController();
    pending.current=controller;
    setBusy(true);
    try {
      const res=await fetch('./reel/figurine.jpg',{signal:controller.signal,mode:'same-origin'});
      if(!res.ok||!res.headers.get('content-type')?.startsWith('image/'))throw Error('Missing illustration');
      const file=await res.blob();
      if(!controller.signal.aborted)onPick(toMedia(file,'Studio figure.jpg'));
    }catch{
      if(!controller.signal.aborted)toast('The example could not open. Choose a picture from your device.',{bad:true});
    }finally{
      if(!controller.signal.aborted)setBusy(false);
      pending.current=null;
    }
  }
  return <button type="button" className="app-example" onClick={()=>void pick()} disabled={busy}>{busy?'Opening…':'Use sample'}</button>;
}
