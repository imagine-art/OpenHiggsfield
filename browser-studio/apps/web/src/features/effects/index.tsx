import { EFFECTS, type EffectData } from '@openhiggsfield/catalog';
import { LookStudio } from './look-studio.tsx';
import { EffectForm } from './effect-form.tsx';
import { Button, Dialog, SearchBox } from '@openhiggsfield/ui';
import { useMemo, useState } from 'react';
import type { PageProps } from '../../features.ts';
import { useFormMemory } from '../../kit/form-memory.ts';
import { go, to } from '../../kit/router.ts';
import { Results, useMade } from '../../kit/results.tsx';
import { effectPhoto } from '../../kit/featured-covers.ts';
import { photosFor } from '../../kit/photos.ts';
import { Art } from '../../kit/scene.tsx';
import './effects.css';

const GROUPS = ['All', ...new Set(EFFECTS.map((e) => e.category))];
function LocalLook({query}:{query:URLSearchParams}) {
  const {media}=useFormMemory('effects/'+query.get('from'));
  return <LookStudio editing direct id={query.get('look')??undefined} source={media.photo}/>;
}
export default function EffectsPage(props:PageProps) {
  if(props.path[0]==='looks')return <LookStudio id={props.path[1]} editing={props.query.get('view')==='edit'}/>;
  if(props.path[0]==='use'){
    const id=props.path[1]??props.query.get('preset')??props.query.get('effect')??props.query.get('use')??props.query.get('id');
    if (!id)return <LocalLook query={props.query}/>;
    const effect=EFFECTS.find(e=>e.id===id);
    if (!effect)return <div className="page stack"><h1>Effect unavailable</h1><a className="btn btn-lime" href="#/effects">Choose another effect</a></div>;
    return <article key={id} className="page effect-workshop">
      <a className="effect-back" href={to('effects')}>All effects</a>
      <h1 className="display">{effect.name}</h1>
      <EffectForm effect={effect} standalone/>
    </article>;
  }
  const single=props.path[0]==='examples'?EFFECTS.find(effect=>effect.id===props.path[1]):undefined;
  if(single)return <Example key={single.id} effect={single}/>;
  return <Catalog {...props}/>;
}
function Example({effect}:{effect:EffectData}) {
  const [panel,setPanel]=useState<'form'|'prompt'>();
  const made=useMade(c=>c.from==='effects/'+effect.id);
  const category=EFFECTS.filter(item=>item.id!==effect.id && item.category===effect.category);
  const other=EFFECTS.filter(item=>item.category!==effect.category);
  const related=[...category,...other].slice(0,15);
  const relatedPhotos=photosFor(related);
  const close=()=>setPanel(undefined);
  return <article className="effect-example" data-example={effect.id}>
    <section className="effect-intro">
      <a className="effect-back" href={to('effects')}>All effects</a>
      <h1 className="display">{effect.name}</h1>
      <p>{effect.about} Start with {effect.needs.split(';')[0]!.replace(/^A /,'a ').replace(/^An /,'an ').replace(/\.$/,'')}.{effect.asks?' You can specify the '+effect.asks.toLowerCase()+'.':''}</p>
      <div className="effect-actions">
        <button type="button" onClick={()=>setPanel('form')}>Try this effect</button>
        <button type="button" onClick={()=>setPanel('prompt')}>View prompt</button>
      </div>
    </section>
    {made.length>0&&<section className="effect-history"><h2>Your clips</h2><Results list={made}/></section>}
    <section className="effect-suggestions" aria-label="More effects">
      {related.map((item,index)=><a key={item.id} className="effect hover-play"
        style={{aspectRatio:['4/3','3/4','1/1','4/5','16/9'][index%5]}}
        href={to('effects/use',{preset:item.id})}>
        <Art name={item.name} about={item.about} photo={effectPhoto(item.id) ?? relatedPhotos[index]}/>
        <span><strong>{item.name}</strong><small>{item.about}</small></span>
      </a>)}
    </section>
    <Dialog open={panel!==undefined} onClose={close} title={panel==='prompt'?'Effect prompt':effect.name} width={panel==='form'?820:520}>
      {panel==='form'&&<EffectForm standalone effect={effect}/>}
      {panel==='prompt'&&<p className="effect-copy">{effect.prompt.replaceAll('{text}', '['+(effect.asks??'your text')+']')}</p>}
    </Dialog>
  </article>;
}
function Catalog({query}:PageProps) {
  const [group,setGroup]=useState(GROUPS.find(g=>g===query.get('group'))??'All');
  const [find,setFind]=useState(query.get('q')??'');
  const [count,setCount]=useState(40);
  const [focused,focus]=useState<string>();
  const made=useMade(c=>c.from.startsWith('effects/'));
  const open=EFFECTS.find(e=>e.id===query.get('use'));
  const params=(q:string,category:string)=>({q,group:category==='All'?undefined:category});
  function filter(q:string,category:string){
    setFind(q);setGroup(category);setCount(40);
    history.replaceState(history.state,'',to('effects',params(q,category)));
  }
  const close=()=>go('effects',params(find,group));
  const list = EFFECTS.filter((e) => (group === 'All' || e.category === group) && `${e.name} ${e.about}`.toLowerCase().includes(find.toLowerCase()));
  const photos = useMemo(() => photosFor(list), [group, find]);
  return <div className="page"><h1 className="display effects-title">Effects</h1><p className="center dim">Mix a look here for free, or choose one of {EFFECTS.length} ideas for a video model.</p><div className="cloud"><a href={to('effects/use')} className="pill local-look-link">Mix a look</a>{GROUPS.map((g) => <button key={g} type="button" className="pill" aria-pressed={g === group} onClick={()=>filter(find,g)}>{g}</button>)}</div><div className="effects-find"><SearchBox value={find} onChange={q=>filter(q,group)} label="Search effects" /></div>
    {made.length > 0 && <section style={{ marginBottom: 32 }}><div className="section-head"><h2>Yours</h2></div><Results list={made.slice(0, 8)} /></section>}
    <div className="masonry">{list.slice(0, count).map((e, i) => <button key={e.id} type="button" className="effect" onFocus={event=>{if(event.currentTarget.matches(':focus-visible'))focus(e.id);}} onBlur={()=>focus(undefined)} style={{ aspectRatio: ['3/4', '1/1', '4/5', '2/3'][(e.name.length + i) % 4] }} onClick={()=>go('effects',{...params(find,group),use:e.id})}><Art name={e.name} about={e.about} photo={effectPhoto(e.id) ?? photos[i]} live={focused===e.id} /><span><strong>{e.name}</strong><small>{e.about}</small></span></button>)}</div>{count < list.length && <div className="center" style={{ marginTop: 24 }}><Button onClick={() => setCount(count + 40)}>Show more ({list.length - count})</Button></div>}{!list.length && <p className="center dim">No matching effects. <button type="button" className="effect-setup" onClick={()=>filter('','All')}>Clear filters</button></p>}
    <Dialog open={Boolean(open)} onClose={close} title={open?.name ?? ''} width={820}>{open && <EffectForm key={open.id} effect={open} />}</Dialog></div>;
}
