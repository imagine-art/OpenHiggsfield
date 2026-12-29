import { useEffect, useRef, useState } from 'react';
import { Button } from '@openhiggsfield/ui';

const key = (id: string) => 'openhiggsfield.editor.export.' + id;
export function interruptedExport(id: string) {
  try { return localStorage.getItem(key(id)) === 'running'; }
  catch { return false; }
}
export function markExport(id: string, running: boolean) {
  try { if (running) localStorage.setItem(key(id), 'running'); else localStorage.removeItem(key(id)); }
  catch { /* The timeline stays in IndexedDB even if the browser restricts settings. */ }
}

export async function inspectLongVideo(file: File, signal: AbortSignal) {
  if (!file.size || !/^(video\/(mp4|quicktime)|)$/.test(file.type)) throw Error('Choose an MP4 or MOV video.');
  const { movieSource } = await import('@openhiggsfield/on-device');
  const details = await movieSource(file, signal);
  if (!details) throw Error('Could not find the video track. Use an MP4 with a readable frame index.');
  if (details.duration > 600.05) throw Error('Trim this video to ten minutes or less first.');
  if (details.hasAudio && !details.audio && file.size > 100 * 1024 * 1024)
    throw Error('For a large file, choose an MP4 with a single AAC soundtrack or a silent copy.');
  let estimate: StorageEstimate | undefined;
  try { estimate = await navigator.storage?.estimate?.(); }
  catch { throw Error('This browser blocked the storage estimate. Allow site storage and retry.'); }
  if (estimate?.quota && estimate.usage !== undefined && estimate.quota - estimate.usage < file.size)
    throw Error('There is not enough browser storage for this video. Free some space and try again.');
  signal.throwIfAborted();
  return details.duration;
}

export function LongVideo({ add }: { add: (file: File, seconds: number) => Promise<void> }) {
  const file = useRef<HTMLInputElement>(null);
  const [error, fail] = useState('');
  const [busy, status] = useState('');
  const control = useRef<AbortController | undefined>(undefined);
  useEffect(() => () => control.current?.abort(), []);
  async function choose(clip: File) {
    if (control.current) return;
    const job = control.current = new AbortController();
    fail(''); status('Checking video');
    try {
      const duration = await inspectLongVideo(clip, job.signal);
      status('Saving video');
      await add(clip, duration);
    } catch (e) { if (!job.signal.aborted) fail((e as Error).message); }
    finally { control.current = undefined; status(''); }
  }
  return <div className="stack long-video">
    <input type="file" hidden ref={file} accept="video/mp4,video/quicktime" aria-label="Long video file"
      onChange={e => { const item = e.target.files?.[0]; e.target.value = ''; if (item) void choose(item); }} />
    {busy ? <div role="status">{busy}{busy === 'Checking video' && <Button size="small" onClick={() => control.current?.abort()}>Stop</Button>}</div>
      : <Button size="small" onClick={() => file.current?.click()}>Add a long video</Button>}
    <small className="dim">Up to 10 minutes, including files over 100 MB. Use an MP4 with AAC sound.</small>
    <a href="#/studios/shorts/highlights">Find highlights in a longer recording</a>
    {error && <small role="alert">{error}</small>}
  </div>;
}
