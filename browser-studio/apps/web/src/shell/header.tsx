import { Badge, IconButton } from '@openhiggsfield/ui';
import { sources } from '@openhiggsfield/studio-core';
import { ArrowUpRight, ChevronDown, FolderOpen, Languages, Menu as MenuIcon, Search, X } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { FEATURES } from '../features.ts';
import { useLive } from '../kit/live.ts';
import { useRoute } from '../kit/router.ts';
import { anySource, askForSource } from '../kit/studio.ts';
import { Logo } from './logo.tsx';
import { CreationMenu } from './creation-menu.tsx';
import { menus } from './menus.ts';
import { SearchPanel } from './search.tsx';
import { letter } from '../kit/shortcut.ts';

const NAV: { id: string; name: string; href: string; menu?: string; isNew?: boolean }[] = [
  { id: 'home', name: 'Home', href: '#/' }, { id: 'image', name: 'Image', href: '#/ai/image', menu: 'image' }, { id: 'video', name: 'Video', href: '#/ai/video', menu: 'video' }, { id: 'audio', name: 'Audio', href: '#/audio' }, { id: 'mcp', name: 'MCP', href: '#/mcp' }, { id: 'agent', name: 'Agentic', href: '#/supercomputer' },
  { id: 'studios', name: 'Studios', href: '#/generate', menu: 'studios', isNew: true }, { id: 'gpu', name: 'GPU', href: '#/gpu' }, { id: 'rates', name: 'Rates', href: '#/rates' }, { id: 'community', name: 'Community', href: '#/community', menu: 'community' }, { id: 'contests', name: 'Contests', href: '#/community/contests' }, { id: 'arena', name: 'Arena', href: '#/arena' }, { id: 'learn', name: 'Learn', href: '#/academy' }, { id: 'more', name: 'More', href: '#/apps', menu: 'more' },
];
const HOME_NAV = NAV.filter(item => ['home', 'image', 'video', 'audio', 'studios', 'community', 'more'].includes(item.id));

function MegaMenu({ id }: { id: string }) {
  return <CreationMenu key={id} kind={id} menu={menus[id]!()} />;
}
export function Header({ current }: { current: string }) {
  const home = current === 'home';
  const [open, setOpen] = useState<string>(); const [mobile, setMobile] = useState(false); const [search, setSearch] = useState(false); const timer = useRef(0); const route = useRoute(); const on = useLive(sources); const box = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    if (!home) return;
    const header = box.current!;
    const update = () => header.toggleAttribute('data-scrolled', window.scrollY > 20);
    update();
    window.addEventListener('scroll', update, { passive: true });
    return () => window.removeEventListener('scroll', update);
  }, [home]);
  useLayoutEffect(() => {
    if (!open) return;
    const position = () => {
      const anchor = box.current?.querySelector('nav a[aria-expanded=true]')?.getBoundingClientRect();
      if (anchor) box.current?.style.setProperty('--menu-center',(anchor.x + anchor.width / 2) + 'px');
    };
    position();
    window.addEventListener('resize',position);
    return () => window.removeEventListener('resize',position);
  },[open]);
  useEffect(() => { clearTimeout(timer.current); setOpen(undefined); setMobile(false); }, [route]);
  useEffect(() => { const key = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && letter(e) === 'k') { e.preventDefault(); setSearch(true); } if (e.key === 'Escape') {
      clearTimeout(timer.current);
      if (box.current?.querySelector('.mega')?.contains(document.activeElement)) box.current.querySelector<HTMLElement>('nav a[aria-expanded=true]')?.focus();
      box.current?.querySelector<HTMLButtonElement>('button[aria-label="Close menu"]')?.focus();
      setOpen(undefined);
      setMobile(false);
    } }; window.addEventListener('keydown', key); return () => window.removeEventListener('keydown', key); }, []);
  const show = (id: string | undefined, wait: number) => { clearTimeout(timer.current); timer.current = window.setTimeout(() => setOpen(id), wait); };
  return (
    <>
      <header className={home ? 'top top-home' : 'top'} ref={box} onPointerLeave={() => show(undefined, 160)}>
        <a href="#/" className="top-logo" aria-label="OpenHiggsfield home"><Logo size={home ? 36 : 28} /><strong className="only-small">OpenHiggsfield</strong></a>
        <nav aria-label="Main">{(home ? HOME_NAV : NAV).map((n) => <a key={n.id} href={n.href} aria-current={current === n.id ? 'page' : undefined} aria-expanded={n.menu ? open === n.menu : undefined} onClick={(e)=>{clearTimeout(timer.current);if(n.id!=='more')setOpen(undefined);if(n.id==='more'){e.preventDefault();clearTimeout(timer.current);setOpen('more');}}} onPointerEnter={(e) => { if (e.pointerType === 'mouse') show(n.menu, open ? 60 : 120); }} onKeyDown={(e) => { if (n.menu && e.key === 'ArrowDown') { e.preventDefault(); setOpen(n.menu); requestAnimationFrame(() => box.current?.querySelector<HTMLElement>('.mega a')?.focus()); } }}>{n.name}{home && n.menu && <ChevronDown size={13}/>}{!home && n.isNew && <Badge>New</Badge>}</a>)}<IconButton label="Search (⌘K)" onClick={() => setSearch(true)}><Search size={home ? 19 : 16} /></IconButton></nav>
        <div className="top-end"><IconButton label="Search" className="only-small mobile-search" onClick={() => setSearch(true)}><Search size={18} /></IconButton><a className="icon-btn not-small" href="#/languages" title="Languages" aria-label="Languages"><Languages size={16} /></a><a className="top-link top-soft not-small" title="Library" aria-label="Library" href="#/library"><FolderOpen size={14} />Library</a><a className="top-link top-soft top-price" href="#/editing-room">Edit video</a>{anySource(on) ? <a className="btn btn-soft top-go" href="#/sources"><i className="dot" />Sources</a> : <button type="button" className="btn btn-lime top-go" onClick={() => askForSource()}>Get started{home && <ArrowUpRight size={15}/>}</button>}<IconButton label={mobile ? 'Close menu' : 'Menu'} className="only-small" aria-expanded={mobile} onClick={() => setMobile(!mobile)}>{mobile ? <X size={20} /> : <MenuIcon size={20} />}</IconButton></div>
        {open && <div className="mega-wrap" onClick={e => {
          if ((e.target as HTMLElement).closest('a')) { clearTimeout(timer.current); setOpen(undefined); }
        }} onPointerEnter={() => clearTimeout(timer.current)}><MegaMenu id={open} /></div>}
      </header>
      {open && <div className="mega-shade" onClick={() => setOpen(undefined)} />}
      {mobile && <nav className="drawer" aria-label="Menu" onClick={e => { if ((e.target as HTMLElement).closest('a')) setMobile(false); }}>
        <button className="btn btn-soft" onClick={() => { setMobile(false); setSearch(true); }}><Search size={16}/>Search all tools</button>
        <div className="drawer-tools">{[['Image','ai/image','headshot'],['Video','ai/video','after-hours'],['Edit image','image-editing','colourise'],['AI Influencer','influencer','ugc']].map(([name,href,cover]) =>
          <a href={'#/' + href} key={name}><img src={'./reel/'+cover+'.avif'} alt=""/><span>{name}</span></a>)}</div>
        {[...NAV.filter(n=>!['more','image','video'].includes(n.id)), { id:'studio-list',name:'All studios',href:'#/studios' },
          ...FEATURES.filter(f=>!f.hidden && !['image-editing','influencer','cinema'].includes(f.id) && !NAV.some(n=>n.id===f.id)).map(f=>({id:f.id,name:f.name,href:'#/'+f.id}))]
          .map(n => <a key={n.id} href={n.href} aria-current={current === n.id ? 'page' : undefined} onClick={() => setMobile(false)}>{n.name}</a>)}
      </nav>}
      <SearchPanel open={search} onClose={() => setSearch(false)} />
    </>
  );
}
