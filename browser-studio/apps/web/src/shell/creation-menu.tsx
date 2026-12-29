import { useState } from 'react';
import {
  Aperture, ArrowUpRight, Camera, ChevronDown, Clapperboard, Film, Focus, Frame, Grid2X2,
  Layers, Maximize, Mic, Network, PanelsTopLeft, Palette, Play, Shirt, Sparkles, Sun, WandSparkles,
  Users, Bookmark, CircleUserRound, Trophy, BookOpen, Cpu, Images, MessageCircle, Settings, Languages, Folder
} from 'lucide-react';
import { MakerMark } from '../kit/model-pick.tsx';
import { covers, type Link, type Menu } from './menus.ts';

const icons: Record<string, typeof Sun> = {
  '#/upscale': Maximize, '#/layers': Layers, '#/moodboard': Palette, '#/apps/relight': Sun,
  '#/apps/outfit': Shirt, '#/image': Aperture, '#/apps': Grid2X2, '#/motion': Camera,
  '#/ai/video/recreate': WandSparkles, '#/anime-studio': Sparkles, '#/editing-room': Clapperboard,
  '#/reframe': Focus, '#/motion-design': Play, '#/storyboard': PanelsTopLeft,
  '#/canvas': Network, '#/video/lip-sync': Mic, '#/video': Film, '#/apps/animate': Frame,
  '#/community': Users, '#/community/saved': Bookmark, '#/profile': CircleUserRound,
  '#/community/contests': Trophy, '#/learn': BookOpen, '#/gpu': Cpu, '#/community/examples': Images,
  '#/community/cloud': Images,
  '#/canvas/room': MessageCircle, '#/sources':Settings, '#/languages':Languages, '#/library':Folder,
  '#/effects':Sparkles, '#/studios':Clapperboard
};

function Column({ title, links, limit }: { title: string; links: Link[]; limit: number }) {
  const [expanded, change] = useState(false);
  const models = title === 'Models';
  return <section className="creator-links">
    <h3 className="label">{title}</h3>
    {(expanded ? links : links.slice(0, limit)).map(link => {
      const Icon = icons[link.href] ?? ArrowUpRight;
      return <a href={link.href} key={link.href} title={link.about}
        {...(link.href.startsWith('https:') ? {target:'_blank',rel:'noreferrer'} : {})}>
        {models ? <MakerMark name={link.about || link.name} size={20} /> : <Icon size={17} />}
        <span>{link.name}</span>
      </a>;
    })}
    {links.length > limit && <button type="button" aria-label={(expanded ? 'Fewer ' : 'More ') + title.toLowerCase()}
      aria-expanded={expanded} onClick={() => change(!expanded)}>
      {expanded ? 'Less' : 'More'} <ChevronDown size={14} />
    </button>}
  </section>;
}

export function CreationMenu({ kind, menu }: { kind: string; menu: Menu }) {
  return <div className={'mega creation-menu mega-' + kind}>
    <div className="mega-cards">
      {menu.cards.map(card => <a key={card.href} href={card.href} className="mega-card" title={card.about}>
        <img className="art" src={'./reel/' + covers[card.href] + '.jpg'} alt="" />
        <strong>{card.name}</strong>
      </a>)}
    </div>
    {menu.columns.length > 0 && <div className="creator-columns">{menu.columns.map(column => <Column key={column.title} limit={kind==='more'?2:5} {...column} />)}</div>}
  </div>;
}
