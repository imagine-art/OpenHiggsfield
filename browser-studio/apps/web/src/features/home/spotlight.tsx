import { Dialog } from '@openhiggsfield/ui';
import { ArrowUpRight, ChevronLeft, ChevronRight, Play } from 'lucide-react';
import { useRef, useState } from 'react';
import { sampleClip } from '../../kit/reel.ts';
import { movieCases } from '../../kit/guide-data.ts';
import { to } from '../../kit/router.ts';
import '@fontsource/anton/latin-400.css';
import './spotlight.css';

const usePrompt = (id: typeof movieCases[number][1]) =>
  to('ai/video', { prompt: movieCases.find(clip => clip[1] === id)![2] });
const shots = [
  { id: 'night-crossing', name: 'Night Crossing', action: 'Open studio', href: '#/cinema' },
  { id: 'amber-dunes', name: 'Amber Dunes', action: 'Try a camera move', href: '#/motion' },
  { id: 'violet-gate', name: 'Violet Gate', action: 'Use this prompt', href: usePrompt('violet-gate') },
  { id: 'studio-arc', name: 'Studio Arc', action: 'Create an ad', href: '#/studios/ads' },
  { id: 'after-hours', name: 'After Hours', action: 'Start for free', href: '#/home?start=film' },
  { id: 'ember-tide', name: 'Ember Tide', action: 'Use this prompt', href: usePrompt('ember-tide') },
] as const;
const wrap = (i: number) => (i + shots.length) % shots.length;
const poster = (id: string) => './reel/' + id + '.avif';

function Showreel({ close }: { close: () => void }) {
  const [index, set] = useState(0);
  const shot = shots[index]!;
  const [error, fail] = useState(false);
  const touch = useRef<{ x: number; y: number } | null>(null);
  function select(i: number) { fail(false); set(wrap(i)); }
  function step(by: number) { select(index + (document.documentElement.dir === 'rtl' ? -by : by)); }

  return <Dialog open title="Studio showreel" onClose={close} width={1024} plain>
    <div className="studio-reel" onTouchStart={e => {
      const point = e.touches[0];
      touch.current = e.touches.length === 1 && point ? { x: point.clientX, y: point.clientY } : null;
    }} onTouchEnd={e => {
      const point = e.changedTouches[0];
      if (!touch.current || !point) return;
      const dx = point.clientX - touch.current.x;
      if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(point.clientY - touch.current.y) * 2) step(dx < 0 ? 1 : -1);
      touch.current = null;
    }}>
      <video key={shot.id} src={sampleClip(shot.id)} poster={poster(shot.id)} controls autoPlay playsInline
        aria-label={shot.name} onError={() => fail(true)}
        onEnded={() => { if (index + 1 < shots.length) select(index + 1); }} />
      {error && <p role="alert">This clip could not play. Try the next shot.</p>}
      <div className="reel-controls">
        <button type="button" aria-label="Previous clip" onClick={() => select(index - 1)}><ChevronLeft size={18}/></button>
        <strong aria-live="polite">{shot.name}</strong>
        <button type="button" aria-label="Next clip" onClick={() => select(index + 1)}><ChevronRight size={18}/></button>
        <a href={shot.href} onClick={close}>{shot.action}<ArrowUpRight size={15}/></a>
      </div>
      <div className="shot-picker" role="group" aria-label="Featured shots" onKeyDown={e => {
        if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
        e.preventDefault();
        step(e.key === 'ArrowRight' ? 1 : -1);
        const group = e.currentTarget;
        requestAnimationFrame(() => group.querySelector<HTMLButtonElement>('[aria-pressed=true]')?.focus());
      }}>
        {shots.map((item, i) => <button type="button" className="shot-thumb" key={item.id} aria-pressed={i === index}
          aria-label={item.name} title={item.name} onClick={() => select(i)}>
          <img src={poster(item.id)} alt="" draggable={false}/>
        </button>)}
      </div>
    </div>
  </Dialog>;
}

export function Spotlight() {
  const [reel, show] = useState(false);

  return <section className="spotlight" aria-label="Studio spotlight">
    <div className="spotlight-art">
      <img src="./reel/home/apex.avif" alt="" fetchPriority="high" width={3136} height={1344}/>
    </div>
    <div className="spotlight-content">
      <div className="spotlight-kicker">
        <i aria-hidden="true"/><span>Free &amp; open source</span>
        <span className="spotlight-signup">No sign-up</span>
      </div>
      <h1 translate="no">Cinema <span>Studio</span></h1>
      <p>Direct your film from the first frame to the final cut. Control the cast, lighting, and camera in every shot.</p>
      <div className="spotlight-actions">
        <a href="#/cinema">Open studio <ArrowUpRight size={19} strokeWidth={2.25}/></a>
        <button type="button" aria-haspopup="dialog" onClick={() => show(true)}><Play size={14} fill="currentColor"/> Watch reel</button>
      </div>
    </div>
    {reel && <Showreel close={() => show(false)}/>}
  </section>;
}
