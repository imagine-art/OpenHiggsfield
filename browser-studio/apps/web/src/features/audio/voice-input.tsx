import encodeWave from 'audiobuffer-to-wav';
import { Button } from '@openhiggsfield/ui';
import { Mic } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { toMedia, type Media } from '../../kit/media.ts';

/** Convert the microphone's native container into a WAV the model accepts. */
async function wave(blob: Blob) {
  const context = new OfflineAudioContext(1, 1, 24000);
  const decoded = await context.decodeAudioData(await blob.arrayBuffer());
  if (!decoded.length) throw Error('Empty recording.');
  return new Blob([encodeWave(decoded)], { type: 'audio/wav' });
}

interface Recording { recorder?: MediaRecorder; timer?: number; stream?: MediaStream }

export function RecordVoice({ onReady, onBusy }: { onReady: (media: Media) => void; onBusy: (busy: boolean) => void }) {
  const [status, change] = useState<'ready' | 'asking' | 'live' | 'encoding'>('ready');
  const [error, fail] = useState('');
  const active = useRef<Recording | null>(null);

  function release() {
    const job = active.current;
    active.current = null;
    if (!job) return;
    window.clearTimeout(job.timer);
    if (job.recorder && job.recorder.state !== 'inactive') job.recorder.stop();
    job.stream?.getTracks().forEach(track => track.stop());
  }
  useEffect(() => release, []);

  function reset() {
    release(); onBusy(false); change('ready');
  }
  async function start() {
    if (active.current) return;
    const job: Recording = {};
    active.current = job;
    change('asking'); fail(''); onBusy(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (active.current !== job) { stream.getTracks().forEach(track => track.stop()); return; }
      job.stream = stream;
      const recorder = job.recorder = new MediaRecorder(stream);
      const chunks: Blob[] = [];
      recorder.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
      recorder.onerror = () => {
        if (active.current === job) { reset(); fail('The microphone stopped. Record again or upload a WAV file.'); }
      };
      recorder.onstop = async () => {
        if (active.current !== job) return;
        stream.getTracks().forEach(track => track.stop());
        change('encoding');
        try {
          const blob = await wave(new Blob(chunks, { type: recorder.mimeType }));
          if (active.current === job) onReady(toMedia(blob, 'microphone.wav'));
        } catch {
          if (active.current === job) fail('The recording could not be read. Try a longer take or upload a WAV file.');
        } finally { if (active.current === job) reset(); }
      };
      recorder.start();
      change('live');
      job.timer = window.setTimeout(() => { if (recorder.state === 'recording') recorder.stop(); }, 180000);
    } catch {
      if (active.current === job) { reset(); fail('Allow microphone access in this browser or upload a recording.'); }
    }
  }

  if (!navigator.mediaDevices?.getUserMedia || !globalThis.MediaRecorder || !globalThis.OfflineAudioContext) return null;
  return <>
    <div className="row wrap">
      {status === 'ready' && <Button size="small" onClick={() => void start()}><Mic size={15} />Record a sample</Button>}
      {status === 'asking' && <small role="status">Waiting for microphone access…</small>}
      {status === 'live' && <>
        <small role="status">Recording up to three minutes</small>
        <Button size="small" onClick={() => {
          const recorder = active.current?.recorder;
          if (recorder?.state === 'recording') recorder.stop();
        }}>Finish recording</Button>
      </>}
      {status === 'encoding' && <small role="status">Preparing the recording…</small>}
      {status !== 'ready' && <Button size="small" onClick={reset}>Cancel recording</Button>}
    </div>
    {error && <p className="bad-text small" role="alert">{error}</p>}
  </>;
}
