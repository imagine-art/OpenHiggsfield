import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Button, toast } from '@openhiggsfield/ui';
import { addCreation } from '@openhiggsfield/studio-core';
import { fileName, save } from '../../kit/media.ts';
import { previewPage } from './package.ts';
import type { Project } from './project.ts';

type Status = 'opening' | 'ready' | 'recording' | 'failed' | 'starting' | 'finishing';
export function Preview({ project, lock, result }: {
  project: Project; lock?: (locked: boolean) => void; result?: (score:number,won:boolean)=>void;
}) {
  const player = useRef<HTMLIFrameElement>(null);
  const [restart, reset] = useState(0);
  const [status, change] = useState<Status>('opening');
  const [capture, enable] = useState(false);
  const [wide, rotate] = useState(false);
  const srcDoc = useMemo(() => previewPage(project), [project]);
  const current = useRef(project);
  current.current = project;
  const onResult = useRef(result);
  onResult.current = result;
  const busy = ['recording','starting','finishing'].includes(status);
  useEffect(() => {
    lock?.(busy);
    return () => lock?.(false);
  }, [busy,lock]);
  useLayoutEffect(() => {
    change('opening');
    const timeout = window.setTimeout(() => change('failed'), 9000);
    const listen = async (event: MessageEvent) => {
      if (!player.current || event.source !== player.current.contentWindow || event.origin !== 'null') return;
      const message = event.data;
      const project = current.current;
      switch (message?.playable) {
        case 'score':
          if (Number.isSafeInteger(message.score) && message.score>=0 && typeof message.won==='boolean')
            onResult.current?.(message.score,message.won);
          break;
        case 'ready':
          clearTimeout(timeout);
          change('ready');
          enable(message.recording === true);
          break;
        case 'destination':
          toast(project.network === 'meta' ? 'In an ad, Meta opens the selected app.' :
            project.destination ? 'In an ad, this opens '+project.destination : 'Add a destination before exporting the ad.');
          break;
        case 'recording':
          change('recording');
          break;
        case 'failed':
          change('ready');
          toast('The recording stopped. Try a shorter run in another browser.', {bad:true});
          break;
        case 'clip': {
          change('ready');
          const blob = message.blob;
          if (!(blob instanceof Blob) || !blob.size || !/^video\/(webm|mp4)\b/i.test(blob.type)) {
            toast('This browser could not save a clip. Try another browser.', {bad:true});
            return;
          }
          save(blob, fileName(project.title,blob.type));
          try {
            await addCreation(blob,{kind:'video',from:'playable',modelName:'Playables',prompt:project.title,aspect:'9:16'});
            toast('Recording saved to your library.');
          } catch { toast('The clip downloaded. Free browser storage to keep it in your library.',{bad:true}); }
          break;
        }
      }
    };
    window.addEventListener('message', listen);
    return () => { clearTimeout(timeout); window.removeEventListener('message', listen); };
  }, [srcDoc,restart]);
  return <section className="play-screen stack">
    <div className="row between wrap">
      <h2>Try it here</h2>
      <div className="row">
        <Button size="small" disabled={busy} onClick={() => rotate(!wide)}>{wide?'Portrait':'Landscape'}</Button>
        <Button size="small" disabled={busy} onClick={() => reset(n=>n+1)}>Restart</Button>
      </div>
    </div>
    <div className="play-holder" data-wide={wide}>
      <iframe ref={player} key={restart} title="Interactive preview" sandbox="allow-scripts" referrerPolicy="no-referrer" srcDoc={srcDoc} />
    </div>
    {status==='failed' && <p role="alert">Could not start the preview. Reload the page or restart the preview.</p>}
    {capture && lock && <div className="row wrap">
      <Button disabled={status !== 'ready' && status !== 'recording'} onClick={() => {
        const starting = status==='ready';
        change(starting?'starting':'finishing');
        player.current?.contentWindow?.postMessage(starting?'record':'finish','*');
      }}>{busy?'Stop recording':'Record preview'}</Button>
      <span className="small dim" role="status">{status==='recording'?'Recording…':'Silent portrait video · up to 90 seconds'}</span>
    </div>}
    {project.mode==='ads' && <p className="small dim">The preview keeps the end button on this page.</p>}
  </section>;
}
