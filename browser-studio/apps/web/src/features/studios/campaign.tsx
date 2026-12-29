import { STUDIOS, fillPrompt } from '@openhiggsfield/catalog';
import { forget, inUse, keep, newProject, newShot, projects } from '@openhiggsfield/studio-core';
import { Button, Empty, Field, SearchBox, Segments, toast } from '@openhiggsfield/ui';
import { Heart } from 'lucide-react';
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { useKept, useLive } from '../../kit/live.ts';
import { MediaSlot } from '../../kit/media-pick.tsx';
import { go } from '../../kit/router.ts';
import { Art } from '../../kit/scene.tsx';
import { useCampaignMedia } from './campaign-media.ts';
import type { AdRatio } from './ads/fuobe/layout.ts';
import { openCampaignAd } from './ads/handoff.ts';

const types = ['marketing','ads','shorts','content-factory'];
const catalog=types.flatMap(id=>{
  const studio=STUDIOS.find(s=>s.id===id)!;
  return studio.formats.map(format=>({id:id+'/'+format.id,studio,format}));
});
const cards=['billboard','cover','studio-arc','amber-dunes','headshot','character-sheet','hair','game-intro','ember-tide'];
const first={product:'A weekend pottery class',message:'Make something with your hands',mood:'warm',buyer:'First-time makers',who:'A pottery teacher in a linen apron'};
const PhotoStudio=lazy(()=>import('./photo-studio.tsx'));
export function Campaign(){
  const [brief,write]=useKept<typeof first & {savedLink?:string}>('campaign.brief',first);
  const [selection,pick]=useKept('campaign.format',catalog[0]!.id);
  const [group,groupBy]=useKept('campaign.group','all');
  const [tab,show]=useKept('campaign.tab','templates');
  const [text,find]=useKept('campaign.search','');
  const [favs,favourite]=useKept<string[]>('campaign.stars',[]);
  const [ratios,resize]=useKept<AdRatio[]>('campaign.shapes',['4:5']);
  const [file,photo]=useCampaignMedia('product');
  const [busy,lock]=useState(false);
  const results=useRef<HTMLDivElement>(null);
  const reveal=useRef(false);
  useEffect(()=>{
    if(tab!=='history'||!reveal.current||!results.current)return;
    reveal.current=false;
    // On a narrow screen the long form collapses into a short history.
    // Without moving focus the browser can leave both saved links above the viewport.
    const latest=results.current.querySelector('a');
    latest?.scrollIntoView({block:'center'});
    latest?.focus({preventScroll:true});
  },[tab]);
  const hasBrief=!!file || brief.product!==first.product || brief.message!==first.message;
  const chosen=catalog.find(t=>t.id===selection)??catalog[0]!;
  const answers={...brief,topic:brief.product,promise:brief.message,tone:brief.mood};
  const matches=(value:string)=>value.toLowerCase().includes(text.trim().toLowerCase());
  const visible=catalog.filter(t=>(tab!=='stars'||favs.includes(t.id))&&(group==='all'||t.studio.id===group)&&matches(t.format.name+' '+t.format.about));
  const history=useLive(projects.items).filter(p=>p.extras?.campaign&&matches(p.title));
  const shots=chosen.format.beats.map((b,i)=>({...b,action:fillPrompt(b.action,answers)+(i===0&&brief.message.trim()?' Opening message — '+brief.message.trim():'')}));
  const build=async ()=>{
    if (busy || !ratios.length || !brief.product.trim())return;
    lock(true);let created:string|undefined;
    try{
      const guideId=file?.assetId??(file?(created=await keep(file.blob,file.name)):undefined);
      const made=[];
      for(const aspect of ratios){
        const project=newProject({title:[brief.product,chosen.format.name,aspect].join(' · '),aspect,extras:{campaign:chosen.id},
          look:[chosen.studio.look,brief.mood,brief.who&&'Presenter — '+brief.who].filter(Boolean).join('. '),
          shots:shots.map(b=>newShot({title:b.title,action:b.action,durationSec:b.seconds,framing:b.framing,move:b.move,...(guideId?{guideId}:{})}))});
        await projects.save(project); made.push(project);
      }
      if(made.length===1)go('cinema/'+made[0]!.id);
      else{reveal.current=true;show('history');find('');toast(made.length+' campaign projects saved.');}
    }catch(e){if(created&&!inUse(created))await forget(created);toast((e as Error).message,{bad:true});}
    finally{lock(false);}
  };
  return <div className="campaign">
    <section className="campaign-head">
      <h1 className="display page-title">Marketing Studio</h1>
      <p>Make an ad from a product photo or plan a campaign shot by shot.</p>
      <div className="row wrap" style={{justifyContent:'center',marginBottom:22}}>
        {hasBrief && <Button tone="lime" onClick={()=>openCampaignAd(brief.product,brief.message,ratios,
          file && {name:file.name,blob:file.blob},brief.savedLink)}>Use this brief in an ad</Button>}
        <a className={hasBrief?'btn btn-soft':'btn btn-lime'} href="#/studios/marketing/variants">Make a finished ad</a>
        <a className="btn btn-soft" href="#/url-to-video">Start from a link</a>
        <a className="btn btn-soft" href="#/marketing-automation">Brand kits</a>
      </div>
      <div className="campaign-brief">
        <MediaSlot accept="image" label="Product photo" value={file} onChange={photo}/>
        <div className="stack">
          <Field label="Product or topic"><input className="input" maxLength={120} value={brief.product} onChange={e=>write({...brief,product:e.target.value,savedLink:undefined})}/></Field>
          <Field label="Opening message"><input className="input" maxLength={250} value={brief.message} onChange={e=>write({...brief,message:e.target.value})}/></Field>
        </div>
      </div>
    </section>
    <div className="page stack">
      <div className="row between wrap">
        <Segments label="Campaigns" value={tab} options={[[ 'templates','Templates'],['stars','Favourites'],['photos','Product photos'],['videos','Video ads'],['history','History']]} onChange={v=>{show(v);find('');groupBy('all');}}/>
        {tab!=='photos' && tab!=='videos' && <SearchBox label={tab==='history'?'Search campaigns':'Search templates'} value={text} onChange={find}/>}
      </div>
      {tab==='photos' || tab==='videos' ? <Suspense fallback={<span role="status">Opening the studio…</span>}>
        <PhotoStudio key={tab} video={tab==='videos'} file={file} photo={photo} message={brief.message}
          onProduct={(product,savedLink)=>write({...brief,product,savedLink})}/>
      </Suspense> : tab==='history'?<div ref={results} className="stack">{history.map(p=><a className="panel" style={{padding:16}} key={p.id} href={'#/cinema/'+p.id}>{p.title} · {p.shots.length} shots ↗</a>)}
        {!history.length && <Empty title="No matching campaigns" action={<Button onClick={()=>{show('templates');find('');}}>Browse templates</Button>}/>}</div> :
      <>
        <div className="row wrap">{['all',...types].map(id=><button key={id} className="chip" aria-pressed={group===id} onClick={()=>groupBy(id)}>{id==='all'?'All':STUDIOS.find(s=>s.id===id)!.name}</button>)}</div>
        <div className="campaign-layout">
          <div className="campaign-grid">{visible.map(t=>{
            const liked=favs.includes(t.id);
            return <article key={t.id}>
              <button className="format" aria-pressed={chosen.id===t.id} onClick={()=>pick(t.id)}>
                <img alt="" src={'./reel/'+cards[catalog.indexOf(t)%cards.length]+'.jpg'}/>
                <strong>{t.format.name}</strong><small>{t.format.beats.length} shots · {t.format.beats.reduce((sum,b)=>sum+b.seconds,0)}s</small>
              </button>
              <button aria-label={'Favourite '+t.format.name} aria-pressed={liked} className="icon-btn" onClick={()=>favourite(liked?favs.filter(id=>id!==t.id):[...favs,t.id])}><Heart size={16} fill={liked?'#ff3799':'none'}/></button>
            </article>;
          })}
          {!visible.length&&<Empty title="No matching templates" action={<Button onClick={()=>{groupBy('all');find('');show('templates');}}>See all templates</Button>}/>}
          </div>
          <fieldset className="panel stack" disabled={busy}>
            <h2>{chosen.format.name}</h2>
            <p className="dim">{chosen.format.about}</p>
            <Field label="Presenter"><input className="input" value={brief.who} maxLength={150} onChange={e=>write({...brief,who:e.target.value})}/></Field>
            {chosen.studio.id==='ads' && <Field label="Audience"><input className="input" value={brief.buyer} maxLength={150} onChange={e=>write({...brief,buyer:e.target.value})}/></Field>}
            <div className="row wrap">{['warm','bold','playful','quiet'].map(m=><button key={m} className="chip" aria-pressed={brief.mood===m} onClick={()=>write({...brief,mood:m})}>{m}</button>)}</div>
            <div className="row wrap">{(['4:5','9:16','1:1','16:9'] as const).map(a=><button key={a} className="chip" aria-pressed={ratios.includes(a)} onClick={()=>resize(ratios.includes(a)?ratios.filter(x=>x!==a):[...ratios,a])}>{a}</button>)}</div>
            <Button tone="lime" disabled={!ratios.length||!brief.product.trim()} onClick={()=>void build()}>Build {ratios.length} {ratios.length===1?'shot list':'shot lists'}</Button>
            <small className="dim">One Cinema project per format. A supplied photo becomes the guide for each shot. Review claims and permissions before generating. No model runs here.</small>
          </fieldset>
        </div>
        <div className="beats">{shots.map((s,i)=><article key={i}><Art name={s.title} about={s.action} move={s.move}/><b>{i+1}</b><h3>{s.title}<small>{s.seconds}s</small></h3><p>{s.action}</p></article>)}</div>
      </>}
    </div>
  </div>;
}
