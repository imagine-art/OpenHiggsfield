import { APPS, APP_GROUPS, type AppData } from '@openhiggsfield/catalog';
import { Empty, SearchBox } from '@openhiggsfield/ui';
import { ChevronRight, LayoutGrid, Play } from 'lucide-react';
import { useLayoutEffect, useRef, useState } from 'react';
import { MoreTools } from './more-tools.tsx';
import { to } from '../../kit/router.ts';

const featured = ['storyboard-sheet','expand','new-angle','nine-angles','relight'];
const recent = ['sticker','game-intro','product-shot','pose','hair','unbox','colourise','relight','poster','seamless',
  'voxel','character-sheet','emoji','animate','comic','figurine','older','outfit','cover','season'];
const slugs = ['camera-motion','enhance-style','face-identity','video-editing','ads-products','games-characters','extras','trending-templates'];
const captions = [
  'Frame a subject from a new point of view.',
  'Restore detail and explore a new finish.',
  'Try new outfits, hairstyles and poses.',
  'Cut scenes together or restyle a clip.',
  'Light, stage and show your product.',
  'Draw a character or build a small world.',
  'Make stickers, posters and ambient sound.',
  'A selection of studio tools to try together.'
];
export const categories=['All',...APP_GROUPS,'Studio picks'];
export function groupOf(slug:string) {
  const index=slugs.indexOf(slug);
  return index<0 ? undefined : categories[index+1];
}
export function directoryLink(group:string,q:string) {
  const slug=slugs[categories.indexOf(group)-1];
  return to('apps'+(slug?'/'+slug:''),{q});
}
const picks=(ids:string[])=>ids.map(id=>APPS.find(app=>app.id===id)!);
function sectionApps(group:string) {
  if(group==='Studio picks')return picks(recent);
  const same=APPS.filter(app=>app.group===group);
  switch(group) {
    case 'Professional': return picks(['new-angle','nine-angles','headshot','interior','storyboard-sheet','sketch','expand','relight','colourise']);
    case 'Face & Identity': return picks(['face-swap','older','outfit','hair','pose','together']);
    case 'Video Editing': return picks(['animate','video-face','start-end','video-restyle','video-scene','video-clean']);
    case 'Ads & Products': return [...same,...picks(['talking','poster','cover','sticker','seamless','miniature','relight','animate','new-angle','nine-angles','video-clean','restyle'])];
    case 'Games & Characters': return [...same,...picks(['character-sheet','sketch','emoji','pose'])];
    case 'Extras': return same.filter(a=>!['poster','cover'].includes(a.id));
    default: return same;
  }
}

const heroLabels:Record<string,string>={'new-angle':'Photo',relight:'Light'};
const gridLabels:Record<string,string>={
  'new-angle':'Photo','nine-angles':'Grid',skin:'Detail',relight:'Light',colourise:'Colour',
  'face-swap':'2 photos','product-shot':'Photo',
};
function Tile({app,group,search,withAction}:{app:AppData;group:string;search:string;withAction:boolean}) {
  const href=to('apps/'+app.id,{q:search,group:group==='All'?undefined:group});
  const badge=withAction?heroLabels[app.id]:group!=='All'&&group!=='Studio picks'&&gridLabels[app.id];
  return <a href={href} className="tool-card" aria-label={app.name} title={app.about}>
    <div className="tool-image">
      <img alt="" loading="lazy" src={'./reel/'+app.id+'.jpg'} />
      {badge&&<b className={['Photo','2 photos','Colour'].includes(badge)?'violet':''}>{badge}</b>}
    </div>
    <h3>{app.name}</h3><p>{app.about}</p>
    {withAction&&<span><Play size={14} fill="currentColor" /> Open tool</span>}
  </a>;
}

export function Directory({ group, initial='' }:{group:string;initial?:string}) {
  const [search,setSearch]=useState(initial);
  const categoryBar=useRef<HTMLElement>(null);
  const all=group==='All';
  const query=search.trim().toLowerCase();
  const choose=(name:string)=>{ location.hash=directoryLink(name,search); };
  function filter(q:string) {
    setSearch(q);
    history.replaceState(history.state,'',directoryLink(group,q));
  }
  useLayoutEffect(()=>{
    const nav=categoryBar.current;
    const active=nav?.querySelector<HTMLElement>('[aria-pressed=true]');
    if(nav&&active) nav.scrollLeft=Math.max(0,active.offsetLeft+active.offsetWidth-nav.clientWidth+4);
  },[group]);
  const sections=(all?categories.slice(1):[group]).flatMap(name=>{
    const available=sectionApps(name);
    const visible=query?available.filter(a=>(a.name+' '+a.about).toLowerCase().includes(query)):
      all?(name==='Professional'?picks(featured):available.slice(0,5)):available;
    if(!visible.length||(query&&all&&name==='Studio picks'))return [];
    return [{name,visible}];
  });
  return <><div className="app-directory">
    <LayoutGrid className="dir-icon" size={28} aria-hidden/>
    <h1 className="display">Create with <span className="title-lime">OpenHiggsfield Apps</span></h1>
    <p className="dim">Choose a tool to frame a portrait, style a product or turn a photo into a short film.</p>
    <div className="app-filters">
      <SearchBox value={search} onChange={filter} label="Search" />
      <nav aria-label="App categories" ref={categoryBar}>
        {categories.map(name=><button key={name} type="button" aria-pressed={group===name} onClick={()=>choose(name)}>{name}</button>)}
      </nav>
    </div>
    <div className="tool-groups">
      {sections.map(({name,visible},index)=>{
        const strip=all&&!query;
        return <section key={name} data-category={slugs[categories.indexOf(name)-1]} className={strip?'tool-group strip':'tool-group'}>
          <header>
            <div><h2 className="display">{name}</h2><p>{captions[categories.indexOf(name)-1]}</p></div>
            {all&&name!=='Extras'&&<a aria-label={'See all '+name} href={directoryLink(name,search)}>See all <ChevronRight size={13}/></a>}
          </header>
          <div className={'tool-cards'+(strip?' scroller':'')}>
            {visible.map(app=><Tile key={app.id} app={app} group={group} search={search} withAction={strip&&index===0}/>)}
          </div>
        </section>;
      })}
      {!sections.length&&<Empty title="Nothing found" action={<button type="button" className="btn btn-soft" onClick={()=>filter('')}>Clear search</button>}/>}
    </div>
    {all&&!query&&<MoreTools/>}
  </div>
  <footer className="directory-footer">
    <span>OpenHiggsfield · Independent browser studio</span>
    <nav aria-label="Studio resources">
      <a href="#/languages">Language</a>
      <a href="#/learn">Help</a>
      <a href="#/sources">Sources</a>
      <a href="#/library">Library</a>
      <a href="./third-party-notices.txt">Licences</a>
      <a href="https://github.com/imagine-art/OpenHiggsfield/issues">Report an issue</a>
    </nav>
  </footer></>;
}
