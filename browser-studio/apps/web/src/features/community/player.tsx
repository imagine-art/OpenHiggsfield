import { get, set } from 'idb-keyval';
import { useEffect, useRef, useState } from 'react';

export function Player({ id, src, title }: { id: string; src: string; title: string }) {
  const player = useRef<HTMLVideoElement>(null);
  const [failed, setFailed] = useState(false);
  const [storage, setStorage] = useState(true);
  const key = 'studio.community.playback.' + id;
  useEffect(() => {
    const element = player.current;
    if (!element) return;
    const store = () => {
      if (element.readyState < 1) return;
      void set(key, element.ended ? 0 : element.currentTime).catch(() => setStorage(false));
    };
    window.addEventListener('pagehide', store);
    element.addEventListener('pause', store);
    return () => {
      window.removeEventListener('pagehide', store);
      element.removeEventListener('pause', store);
      store();
    };
  }, [key]);
  return <>
    <video className="show-player" aria-label={title} ref={player} src={src} controls autoPlay muted playsInline
      onError={() => setFailed(true)} onCanPlay={() => setFailed(false)}
      onLoadedMetadata={e => {
        const el = e.currentTarget;
        void get<number>(key).then(time => {
          if (el === player.current && el.currentTime < 0.5 && time && time > 0 && time < el.duration - 0.25) el.currentTime = time;
        }).catch(() => setStorage(false));
      }}/>
    {failed && <p role="alert">This clip could not play. Check your connection and reopen the film.</p>}
    {!storage && <p className="small dim" role="status">Allow browser storage to resume this video where you left off.</p>}
  </>;
}
