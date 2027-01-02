import { APPS, EFFECTS, MOVES, STUDIOS, STYLES } from '@openhiggsfield/catalog';
import { Dialog, SearchBox } from '@openhiggsfield/ui';
import { useMemo, useRef, useState } from 'react';
import { FEATURES } from '../features.ts';
import { FILMS } from '../kit/films.ts';
import { useLive } from '../kit/live.ts';
import { modelRoute } from '../kit/model-route.ts';
import { to } from '../kit/router.ts';
import { modelLists } from '../kit/studio.ts';
import { pluginLinks } from '../kit/plugin-links.ts';
import { studioTools } from '../kit/studio-destinations.ts';
import { useWork } from '../kit/work.ts';

interface Hit { name: string; about: string; href: string; kind: string }
const ALL: Hit[] = [
  ...studioTools, ...pluginLinks,
  { name: 'Create Image', about: 'Generate an image', href: '#/ai/image', kind: 'Tool' },
  { name: 'Create Video', about: 'Generate a video', href: '#/ai/video', kind: 'Tool' },
  { name: 'Edit Video', about: 'Change an existing clip', href: '#/video/edit', kind: 'Tool' },
  { name: 'Steady a clip', about: 'Stabilize shaky handheld video in the browser', href: '#/video/steady', kind: 'Tool' },
  { name: 'Remove background noise', about: 'Clean hiss, fans and hum from a recording or video in the browser', href: '#/audio/clean', kind: 'Tool' },
  { name: 'Animatic audio', about: 'Storyboard soundtrack, shot narration and video export', href: '#/storyboard-generator?mode=animatic', kind: 'Tool' },
  { name: 'Edit a moment', about: 'Relight, colour, move camera, change angle or focus on the timeline', href: '#/editing-room?tool=moments', kind: 'Tool' },
  { name: 'Live Canvas', about: 'Collaborate on a shared graph', href: '#/canvas/room', kind: 'Tool' },
  { name: 'Projects', about: 'Share a film, timeline or graph', href: '#/community/projects', kind: 'Tool' },
  ...FEATURES.filter(x => !x.hidden).map(x => ({ name: x.name, about: x.about, href: '#/' + x.id, kind: 'Page' })),
  ...STUDIOS.map(s => ({ name: s.name, about: s.about, href: '#/studios/' + s.id, kind: 'Studio' })),
  ...APPS.map(a => ({ name: a.name, about: a.about, href: '#/apps/' + a.id, kind: 'App' })),
  ...EFFECTS.map(e => ({ name: e.name, about: e.about, href: to('effects', { use: e.id }), kind: 'Effect' })),
  ...MOVES.map(m => ({ name: m.name, about: 'Camera move', href: to('motion', { move: m.id }), kind: 'Move' })),
  ...STYLES.map(s => ({ name: s.name, about: s.category, href: to('ai/image', { style: s.id }), kind: 'Style' })),
  ...FILMS.map(f => ({ name: f.title, about: f.description, href: to('community/examples', { q: f.title }), kind: 'Example' })),
];
export function ranked(list: Hit[], query: string) {
  const w = query.trim().toLowerCase();
  if (!w) return list.filter(h => h.kind === 'Page').slice(0, 10);
  return list.map(h => ({ h, n: h.name.toLowerCase() === w ? 0 : h.name.toLowerCase().startsWith(w) ? 1 : h.name.toLowerCase().includes(w) ? 2 : h.about.toLowerCase().includes(w) ? 3 : 9 }))
    .filter(x => x.n < 9).sort((a, b) => a.n - b.n).slice(0, 24).map(x => x.h);
}

export function SearchPanel({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [find, setFind] = useState('');
  const [position, set] = useState(0);
  const work = useWork();
  const lists = useLive(modelLists);
  const items = useRef<HTMLDivElement>(null);
  const all = useMemo(() => [
    ...work, ...ALL,
    ...Object.values(lists).flatMap(l => l.models).filter(m => (m.output === 'image' || m.output === 'video') && (!m.slots.audio?.required || m.id === 'lip-sync'))
      .map(m => ({ name: m.name, about: [m.maker, m.provider, m.output].filter(Boolean).join(' · '), href: modelRoute(m), kind: 'Model' }))
  ], [work, lists]);
  const hits = useMemo(() => ranked(all, find), [all, find]);
  const active = Math.min(position, hits.length - 1);
  const close = () => { setFind(''); set(0); onClose(); };
  return <Dialog open={open} onClose={close} title="Search" width={580}><div className="stack">
    <SearchBox value={find} onChange={value => { setFind(value); set(0); if (items.current) items.current.scrollTop = 0; }}
      label="Tools, models, styles and projects" data-focus
      onKeyDown={e => {
        if (e.nativeEvent.isComposing || !hits.length) return;
        if (e.key === 'Enter') { e.preventDefault(); window.location.hash = hits[active]!.href.slice(1); close(); }
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          e.preventDefault();
          const next = (active + (e.key === 'ArrowDown' ? 1 : -1) + hits.length) % hits.length;
          set(next);
          items.current?.children[next]?.scrollIntoView({ block: 'nearest' });
        }
      }}/>
    <div className="hits" ref={items}>{hits.map((h, i) =>
      <a key={h.kind + h.href + h.name} className="menu-item" href={h.href} onClick={close} aria-current={i === active ? 'true' : undefined}>
        <span><strong>{h.name}</strong><small className="faint">{h.about}</small></span><span className="end">{h.kind}</span>
      </a>)}
      {!hits.length && <p className="dim" style={{ padding: 12 }}>Nothing found.</p>}
    </div>
  </div></Dialog>;
}
