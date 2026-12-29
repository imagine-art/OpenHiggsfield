import { useState, type CSSProperties } from 'react';
import { ArrowUpRight, ChevronDown } from 'lucide-react';
import type { PageProps } from '../../features.ts';
import { Art } from '../../kit/scene.tsx';
import { useMade } from '../../kit/results.tsx';
import { useLive } from '../../kit/live.ts';
import { go, to } from '../../kit/router.ts';
import { isOn, modelsOf, modelLists } from '../../kit/studio.ts';
import { makesVideo } from '../../kit/video-create.ts';
import { ideas, ideaBySlug, destination, linkedChoices, type Idea } from './briefs.ts';
import { Slides } from './slides.tsx';
import './ideas.css';

function displayBox(idea:Idea,mobile:boolean) {
  const a=mobile?idea.mobile:idea.desktop;
  const [x,y,w,h,font,x2,y2,w2,h2]=a as [number,number,number,number,number,number,number,number,number];
  const width=mobile?390:1440;
  const title=idea.intro?h:y;
  const size=idea.intro?(font===16?36:font):y2;
  const actual=idea.intro?w2:font;
  const line=title/Math.max(1,Math.round(title/(size*1.15)));
  const top=idea.intro?y:x;
  const copy=idea.intro?0:w;
  const values={
    top:top+'px',title:title+'px',font:size+'px',leading:line+'px',
    tx:(idea.intro?w:mobile?350:idea.slug==='ai-ad-generator'?1160:662)+'px',
    origin:idea.intro?x/(width-w):.5,
    description:copy+'px',gap:((idea.intro?y2:h)-top-title-copy)+'px',
    width:actual+'px',height:(idea.intro?h2:x2)+'px',offset:idea.intro?x2/(width-w2):.5
  };
  return Object.fromEntries(Object.entries(values).map(([key,value])=>['--'+(mobile?'phone-':'idea-')+key,value]));
}

function Brief({idea,prompt,write}:{idea:Idea;prompt:string;write:(value:string)=>void}) {
  const [asset,choose]=useState('');
  const [model,pick]=useState('');
  const [aspect,shape]=useState(idea.aspect);
  const [duration,length]=useState('3');
  const lists=useLive(modelLists);
  const library=useMade(c=>!!c.assetId && c.kind===(idea.clip?'video':'image'));
  const motion=idea.mode==='video', editing=idea.mode==='edit';
  const models=motion ? modelsOf('video',lists).filter(makesVideo) : modelsOf('image',lists);
  const key=(m:typeof models[number])=>m.provider+'/'+m.id;
  const selected=models.find(m=>key(m)===model) ?? models.find(m=>m.name===idea.cloud && isOn(m.provider)) ?? models[0];
  const choices=selected?.aspect?.values;
  const durations=selected?.duration?.values;
  const ratio=choices?.length && !choices.includes(aspect)?choices[0]!:aspect;
  const time=durations?.length && !durations.includes(duration)?durations[0]!:duration;
  const file=library.some(c=>c.id===asset)?asset:'';
  return <form id="plan" aria-label="Prepare a draft" className="ideas-compose" onSubmit={e=>{
    e.preventDefault();
    const fields=linkedChoices(idea,selected?key(selected):'',prompt,ratio,time,file);
    go(destination(idea),fields);
  }}>
    <textarea aria-label="Prompt" rows={2} maxLength={1500} value={prompt} onChange={e=>write(e.target.value)} placeholder={idea.example}/>
    <div>
      <select aria-label="Library source" value={file} onChange={e=>choose(e.target.value)}>
        <option value="">{editing?'Add in editor':'Library'}</option>
        {library.map(c=><option key={c.id} value={c.id}>{(c.title||c.prompt||c.modelName).slice(0,52)}</option>)}
      </select>
      {!editing && <select aria-label="Model" value={selected?key(selected):''} onChange={e=>pick(e.target.value)}>
        {!selected && <option value="">Choose in studio</option>}
        {models.map(m=><option key={key(m)} value={key(m)}>{m.name}{!isOn(m.provider)?' · Setup':''}</option>)}
      </select>}
      {!editing && <select aria-label="Aspect" value={ratio} onChange={e=>shape(e.target.value)}>
        {(choices?.length?choices:['1:1','16:9','9:16','4:5','3:2','2:3','3:4','4:3']).map(v=><option key={v}>{v}</option>)}
      </select>}
      {motion && <select aria-label="Duration" value={time} onChange={e=>length(e.target.value)}>
        {(durations?.length?durations:['3','5']).map(v=><option key={v} value={v}>{v}s</option>)}
      </select>}
      <button type="button" onClick={()=>write(idea.example)}>Example</button>
      <button type="submit">Review <ArrowUpRight size={15}/></button>
    </div>
  </form>;
}

function StudioIdea({idea}:{idea:Idea}) {
  const index=ideas.indexOf(idea);
  const style={...displayBox(idea,false),...displayBox(idea,true),'--shift':(index*41%360)+'deg'} as CSSProperties;
  const [prompt,write]=useState('');
  const plan=idea.intro && idea.desktop[7]!<600;
  const deck=idea.slug==='ai-presentation-maker';
  return <div className="ideas" data-idea={idea.slug}>
    <section style={style} className="ideas-intro">
      <Art name={idea.title} about={idea.example} className="ideas-scene"/>
      <h1>{idea.title}</h1>
      {!idea.intro && <p>{idea.detail}</p>}
      {idea.slug==='gpt-image-2.5'&&<textarea className="ideas-inline" rows={2} maxLength={1500}
        aria-label="Start a prompt" placeholder="Describe a picture" value={prompt} onChange={e=>write(e.target.value)}/>}
      {idea.to?<a className="ideas-go" href={to(idea.to,idea.to==='upscale' && idea.mode==='video'?{kind:'video'}:undefined)}>{idea.label}<ArrowUpRight size={16}/></a>
        :plan?<a className="ideas-go" href={to('ideas/'+idea.slug,{plan:'1'})} onClick={event=>{
          event.preventDefault();
          document.getElementById('plan')?.scrollIntoView({block:'center'});
          document.getElementById('plan')?.querySelector('textarea')?.focus({preventScroll:true});
        }}>Plan <ArrowUpRight size={16}/></a>
        :deck?<Slides/>:<Brief idea={idea} prompt={prompt} write={write}/>}
      <button type="button" className="ideas-more" onClick={()=>document.getElementById('explore')?.scrollIntoView()}>Explore <ChevronDown size={16}/></button>
    </section>
    <section className="ideas-detail" id="explore">
      <h2>Start with a detail</h2><p>{idea.example}</p>
      {idea.intro && <p>{idea.detail} {idea.cloud && 'Check the model selector for '+idea.cloud+'.'} You can choose another model before generating.</p>}
      {plan && <Brief idea={idea} prompt={prompt} write={write}/>}
      <nav aria-label="Related ideas">{[1,2,3].map(i=>ideas[(i+index)%ideas.length]!).map(i=>
        <a key={i.slug} href={to('ideas/'+i.slug)}>{i.title}<ArrowUpRight size={16}/></a>)}</nav>
      <a href={to('ideas')}>All starting points</a>
    </section>
  </div>;
}
export default function Ideas({path}:PageProps) {
  const [query,search]=useState('');
  const item=ideaBySlug(path.join('/'));
  if(item)return <StudioIdea key={item.slug} idea={item}/>;
  const shown=ideas.filter(i=>(i.title+' '+i.detail+' '+i.mode).toLowerCase().includes(query.toLowerCase().trim()));
  return <section className="ideas-detail"><h1>Starting points</h1>
    <input type="search" className="input" placeholder="Search starting points" aria-label="Search starting points" value={query} onChange={e=>search(e.target.value)}/>
    {!shown.length && <p role="status">No matches. Try another description.</p>}
    <nav aria-label="Starting points">{shown.map(i=><a key={i.slug} href={to('ideas/'+i.slug)}>{i.title}<ArrowUpRight size={16}/></a>)}</nav>
  </section>;
}
