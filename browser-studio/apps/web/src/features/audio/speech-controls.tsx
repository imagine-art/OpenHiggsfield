import type { Creation } from '@openhiggsfield/contracts';
import { browserSpeech, providerById } from '@openhiggsfield/providers';
import { Button } from '@openhiggsfield/ui';
import { useEffect, useRef, useState } from 'react';
import { useAsset } from '../../kit/live.ts';
import { to } from '../../kit/router.ts';
import { askForSource, contextOf } from '../../kit/studio.ts';

export const SCRIPT = 'The first lights came on in the harbour. Out past the pier, a little boat was heading home.';

export function ConnectSound({ id }: { id: string }) {
  const provider = providerById(id);
  if (!provider) return <a href="#/sources" className="btn btn-soft">Choose a source</a>;
  const label = 'Set up ' + provider.name + (provider.local ? ' on this computer' : ' with your key');
  return <Button className="voice-connect" onClick={() => askForSource(provider.local ?
    'Connect ' + provider.name + ' to use the selected model on this computer.' :
    'Connect ' + provider.name + ' for this tool. You will review each paid request before it is sent.', id)}>
    {label}
  </Button>;
}

/** Auditions are short-lived. Generating a full script goes through the regular library queue. */
export function Audition({ voice, speed, text, disabled }: { voice: string; speed: string; text: string; disabled: boolean }) {
  const [url, show] = useState('');
  const [status, tell] = useState('');
  const [busy, wait] = useState(false);
  const [error, fail] = useState(false);
  const job = useRef<AbortController | null>(null);
  const phrase = text.trim().slice(0, 120) || SCRIPT;
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);
  useEffect(() => {
    show(''); tell(''); wait(false); fail(false);
    return () => { job.current?.abort(); job.current = null; };
  }, [voice, speed, phrase]);

  async function listen() {
    if (job.current) return;
    const control = new AbortController();
    job.current = control;
    wait(true); fail(false); show('');
    try {
      const provider = providerById(browserSpeech.provider)!;
      const [render] = await provider.generate({ model: browserSpeech, prompt: phrase, voice, extras: { speed } },
        { ...contextOf(provider.id), signal: control.signal, onStatus: note => { if (!control.signal.aborted) tell(note); } });
      control.signal.throwIfAborted();
      if (!render?.blob.size) throw Error('The preview is empty. Try another voice.');
      show(URL.createObjectURL(render.blob));
      tell('');
    } catch (reason) {
      if (control === job.current) {
        fail(!control.signal.aborted);
        tell(control.signal.aborted ? 'Preview stopped.' : (reason as Error).message);
      }
    } finally {
      if (control === job.current) { job.current = null; wait(false); }
    }
  }

  return <div className="voice-audition">
    {busy ? <Button size="small" onClick={() => job.current?.abort()}>Stop preview</Button> :
      <Button size="small" disabled={disabled} onClick={() => void listen()}>Preview voice</Button>}
    {status && <small role={error ? 'alert' : 'status'}>{status}</small>}
    {url && <audio src={url} aria-label="Voice preview" autoPlay controls />}
  </div>;
}

export function LatestSound({ sound }: { sound: Creation }) {
  const url = useAsset(sound.assetId);
  return <section className="panel voice-take">
    <strong className="cut">{sound.title || sound.prompt || sound.modelName}</strong>
    {url && <audio aria-label="Latest recording" src={url} controls />}
    <div className="row wrap">
      <a className="btn btn-soft btn-small" href={to('lipsync-studio', { audio: sound.id })}>Use in lip sync</a>
      <a className="btn btn-soft btn-small" href={to('editor', { add: sound.id })}>Add to Editing Room</a>
    </div>
  </section>;
}
