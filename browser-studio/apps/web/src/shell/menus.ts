/** What the header menus and the footer show. */
import type { Scene } from '@openhiggsfield/scenes';
import { studioTools } from '../kit/studio-destinations.ts';
import { STUDIO_ART } from '../kit/fan.tsx';
import type { ModelSpec } from '@openhiggsfield/contracts';
import { STUDIOS } from '@openhiggsfield/catalog';
import { modelRoute } from '../kit/model-route.ts';
import { modelsOf } from '../kit/studio.ts';
export interface Link { name: string; href: string; about?: string; isNew?: boolean; scene?: string; art?: Partial<Scene> }
export const covers: Record<string, string> = {
  '#/ai/image': 'headshot', '#/ai/video': 'violet-gate', '#/influencer': 'ugc',
  '#/video/edit': 'studio/editing-room', '#/generate': 'studio/series',
  '#/image': 'headshot', '#/image-editing': 'colourise', '#/character': 'character-sheet', '#/layers': 'packshots', '#/upscale': 'repair',
  '#/video': 'video-scene', '#/motion': 'world-tunnel-2', '#/effects': 'effects/turning-metal', '#/video/recreate': 'video-face',
  '#/cinema': 'studio/series', '#/studios/anime': 'studio/anime', '#/studios/ads': 'studio-arc',
  '#/studios/marketing': 'billboard', '#/studios/musical': 'world-stage', '#/studios/short-drama': 'studio/short-drama',
  '#/studios/shorts': 'studio/shorts', '#/editor': 'studio/editing-room',
  '#/studios/property': 'interior', '#/studios/content-factory': 'poster', '#/studios/faceless': 'voxel',
  '#/community/creators': 'ugc', '#/community/generations': 'night-crossing', '#/community/projects': 'storyboard-sheet',
  '#/editing-room': 'studio/editing-room', '#/mcp': 'studio/mcp', '#/canvas/room': 'studio/live-canvas', '#/arena': 'studio/arena'
};
export interface Menu { cards: Link[]; columns: { title: string; links: Link[] }[] }
export function makers(kind:'image'|'video', count:number, catalogueOnly=false): Link[] {
  const list=modelsOf(kind);
  // Paired models already have a setup entry. Avoid linking to another provider's
  // variant of the same name from the public directory.
  const paired=new Set(catalogueOnly?list.filter(m=>m.provider==='device').map(m=>m.name):[]);
  const seen=new Set<string>();
  const out:ModelSpec[]=[];
  for(const m of list){
    const key=m.maker||m.name;
    if(seen.has(key)||paired.has(m.name))continue;
    seen.add(key);
    out.push(m);
    if(out.length===count)break;
  }
  return out.map(m=>({name:m.name,about:m.maker,href:modelRoute(m)}));
}
export const studioLinks: Link[] = [{ name: 'Cinema Studio', href: '#/cinema', about: 'Direct a film shot by shot', art: { world: 'signal', mood: 'dusk', seed: 0.31 } }, ...STUDIOS.map((s) => ({ name: s.name, href: `#/studios/${s.id}`, about: s.card, art: STUDIO_ART[s.id]! })), { name: 'Editing Room', href: '#/editor', about: 'Cut, sound, titles', scene: 'Editing room stage' }];
// Keep all working destinations available when the compact header is open.
studioLinks.splice(7,0,studioLinks.pop()!);
export const menus: Record<string, () => Menu> = {
  image: () => ({
    cards: [
      { name: 'Create Image', href: '#/ai/image' },
      { name: 'Edit Image', href: '#/image-editing' },
      { name: 'Elements', href: '#/character' },
      { name: 'AI Influencer', href: '#/influencer' }
    ],
    columns: [
      { title: 'Features', links: [
        { name: 'Upscale', href: '#/upscale' },
        { name: 'Layers', href: '#/layers', about: 'Cut out or erase' },
        { name: 'Moodboards', href: '#/moodboard' },
        { name: 'Relight', href: '#/apps/relight' },
        { name: 'Outfit swap', href: '#/apps/outfit' },
        { name: 'Image tools', href: '#/image' },
        { name: 'All apps', href: '#/apps' }
      ] },
      { title: 'Models', links: makers('image', 9) }
    ]
  }),
  video: () => ({
    cards: [
      { name: 'Create Video', href: '#/ai/video' },
      { name: 'Edit Video', href: '#/video/edit' },
      { name: 'Cinema Studio', href: '#/generate' },
      { name: 'Effects', href: '#/effects' }
    ],
    columns: [
      { title: 'Features', links: [
        { name: 'Camera Moves', href: '#/motion' },
        { name: 'Recreate', href: '#/ai/video/recreate' },
        { name: 'Anime Studio', href: '#/anime-studio' },
        { name: 'Editing Room', href: '#/editing-room' },
        { name: 'Match cuts', href: '#/katana' },
        { name: 'Clips side by side', href: '#/video/side-by-side' },
        { name: 'Reframe', href: '#/reframe' },
        { name: 'Steady a clip', href: '#/video/steady' },
        { name: 'Edit a moment', href: '#/editing-room?tool=moments' },
        { name: 'Motion Design', href: '#/motion-design' },
        { name: 'Storyboard Generator', href: '#/storyboard' },
        { name: 'Canvas', href: '#/canvas' },
        { name: 'Lip sync', href: '#/video/lip-sync' },
        { name: 'Talking photo', href: '#/apps/talking' },
        { name: 'Animate a photo', href: '#/apps/animate' },
        { name: 'Video tools', href: '#/video' }
      ] },
      { title: 'Models', links: makers('video', 9) }
    ]
  }),
  community: () => ({
    cards: [
      { name:'Creators',href:'#/community/creators' },
      { name:'Shots',href:'#/community/generations' },
      { name:'Projects',href:'#/community/projects' }
    ],
    columns: [
      { title:'Explore', links:[
        {name:'Community',href:'#/community'}, {name:'Contests',href:'#/community/contests'},
        {name:'Example films',href:'#/community/examples'}, {name:'Cloud library',href:'#/community/cloud'}, {name:'Grants',href:'#/grants'}, {name:'Saved',href:'#/community/saved'}
      ] },
      { title:'Connect',links:[
        {name:'Guides',href:'#/learn'}, {name:'Discord',href:'https://discord.gg/ETFn9MzWvG'},
        {name:'Live Canvas',href:'#/canvas/room'}, {name:'Profile',href:'#/profile'}
      ] }
    ]
  }),
  studios: () => ({cards:studioLinks,columns:[]}),
  more: () => ({
    cards: [
      {name:'Editing Room',href:'#/editing-room'}, {name:'MCP & API',href:'#/mcp'},
      {name:'Live Canvas',href:'#/canvas/room'}, {name:'Arena',href:'#/arena'}
    ],
    columns:[
      {title:'Tools',links:[
        {name:'3D Studio',href:'#/image-to-3d'}, {name:'Playables',href:'#/playable'},
        {name:'Product link to ad',href:'#/url-to-video'}, {name:'Brand kits',href:'#/marketing-automation'},
        {name:'Effects',href:'#/effects'}, {name:'Canvas',href:'#/canvas'},
        {name:'All studios',href:'#/studios'}, {name:'Motion Design',href:'#/motion-design'},
        {name:'Storyboard Generator',href:'#/storyboard'}, {name:'Marketing Studio',href:'#/studios/marketing'},
        {name:'Upscale',href:'#/upscale'}, {name:'Elements',href:'#/character'},
        {name:'Moodboards',href:'#/moodboard'}, {name:'Community',href:'#/community'},
        ...studioTools
      ]},
      {title:'Workspace',links:[
        {name:'Team workspace',href:'#/team'}, {name:'Host plugins',href:'#/plugins'},
        {name:'Agent skills',href:'#/skills'}, {name:'Account',href:'#/account'},
        {name:'Apps',href:'#/apps'}, {name:'GPU',href:'#/gpu'},
        {name:'Sources',href:'#/sources'}, {name:'Library',href:'#/library'},
        {name:'Profile',href:'#/profile'}, {name:'Projects',href:'#/community/projects'},
        {name:'Languages',href:'#/languages'}, {name:'Studio tools',href:'#/todo'},
        {name:'Rates',href:'#/rates'}, {name:'Agentic',href:'#/supercomputer'},
        {name:'Learn',href:'#/academy'},
        {name:'GitHub',href:'https://github.com/imagine-art/OpenHiggsfield'},
        {name:'Discord',href:'https://discord.gg/ETFn9MzWvG'}
      ]}
    ]
  })
};
