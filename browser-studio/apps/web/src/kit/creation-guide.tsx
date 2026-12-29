import {APPS} from '@openhiggsfield/catalog';
import {ArrowRight} from 'lucide-react';
import {useState} from 'react';
import type {Draft} from './draft.ts';
import {GuideRail} from './guide-rail.tsx';
import {imageTools,videoTools,shots,lessons,cases,movieCases,questions,variations} from './guide-data.ts';
import {modelRoute} from './model-route.ts';
import './creation-guide.css';

type Guide = {video:boolean; draft:Draft; expand:()=>void};
function Art({id}:{id:string}) {
  return <img src={'./reel/'+id+'.jpg'} alt="" loading="lazy"/>;
}
const steps = [
  ['Describe a subject','Begin with a clear silhouette, one action and a place.','after-hours','A teal roadster speeds past on a wet evening street'],
  ['Choose the model','Check its inputs, frame size and controls before you start.','violet-gate','An ancient violet gate glows between tall columns at dusk'],
  ['Review the result','Compare your takes and download a copy from Library.','amber-dunes','Wide view of red dunes under a pale amber sky']
] as const;

function VideoTools(){
  return <>
    <section className="guide-movie-tools">
      <h2>Take control of your video</h2><p className="guide-intro">Set the boundaries of a shot, edit existing footage or use a recording to guide the motion of a character.</p>
      {videoTools.map(([name,text,from,to,href])=><div className="guide-transition" key={name}>
        <div><h3>{name}</h3><p>{text}</p><a href={'#/'+href} className="btn btn-white">Try it</a></div>
        <div><Art id={from}/><ArrowRight/><Art id={to}/></div>
      </div>)}
    </section>
    <section className="guide-scenes">
      {[
        ['Start from a photo','Choose one still, set a length and describe a single movement.','animate','apps/animate'],
        ['Move the camera','Try an orbit, a slow push or a pull back. Preview the path over your own picture in the browser.','after-hours','motion'],
        ['Give the scene a voice','Prepare a voiceover in Audio, then place it on the timeline with your footage.','soundscape','audio']
      ].map(([name,about,id,href])=><a key={name} href={'#/'+href}><Art id={id!}/><h3>{name}</h3><p>{about}</p></a>)}
    </section>
    <section className="guide-cinema">
      <Art id="night-crossing"/>
      <h2>Cinema Studio</h2>
      <p>Break a script into shots. Keep the cast, colours and camera choices together as you move from a written scene to the first cut.</p>
      <a className="btn btn-white" href="#/cinema">Open Cinema Studio</a>
    </section>
    <section className="guide-shots">
      <h2>Plan the sequence</h2>
      <GuideRail name="shots">{shots.map(([title,text,id,to])=>
        <a key={id} href={'#/'+to}><Art id={id}/><h3>{title}</h3><p>{text}</p></a>
      )}</GuideRail>
    </section>
  </>;
}
function ImageCase({item,compose}:{item:typeof cases[number];compose:(text:string)=>void}){
  const [index,choose]=useState(0);
  const [title,id,original]=item;
  const ideas=[[id,original] as const,...variations[id]];
  const [cover,text]=ideas[index]!;
  return <article>
    <button className="guide-idea" onClick={()=>compose(text)} title={text}><Art id={cover}/><span>{title}<ArrowRight size={20}/></span></button>
    <div className="guide-variations" role="group" aria-label={title}>
      {ideas.map(([pic,prompt],i)=><button key={pic} onClick={()=>choose(i)} aria-label={prompt} title={prompt} aria-pressed={i===index}><Art id={pic}/></button>)}
    </div>
  </article>;
}
function MovieModels({draft,open,compose}:{draft:Draft;open:()=>void;compose:()=>void}){
  const models=draft.models.filter((m,i,list)=>list.findIndex(q=>q.name===m.name)===i).slice(0,14);
  return <section className="guide-catalogue">
    <div className="guide-centre">
      <h2>Explore video models in OpenHiggsfield</h2>
      <p>Compare frame inputs, lengths and aspect ratios. You can browse every model before connecting a provider.</p>
      <button className="btn btn-white" onClick={open}>Explore all models</button>
    </div>
    <div className="guide-badges">{models.map((m,i)=><a key={m.name} href={modelRoute(m)} title={m.name} className={'badge-'+i} onClick={e=>{
      if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
      e.preventDefault();draft.choose(m);compose();
    }}>
      <strong>{m.name}</strong><small>{m.maker||m.provider}</small>
    </a>)}</div>
  </section>;
}
function ModelGuide({video,draft,compose}:Omit<Guide,'expand'>&{compose:()=>void}){
  const [explore,setExplore]=useState(false);
  const [filter, search] = useState('');
  const [index, preview] = useState(0);
  const [all, setAll] = useState(false);
  const results=draft.models.filter(m=>(m.name+' '+m.provider).toLowerCase().includes(filter.trim().toLowerCase()));
  const selected=results[index]??results[0];
  const shown=all||filter?results:results.slice(0,video?14:5);
  if(video&&!explore)return <MovieModels draft={draft} compose={compose} open={()=>{setExplore(true);requestAnimationFrame(()=>document.querySelector<HTMLInputElement>('.guide-selector input')?.focus())}}/>;
  return <section className="guide-selector">
    <h2>Explore {video?'video':'image'} models</h2>
    <p className="guide-intro">Compare inputs and output options. Some models require a separate connection. The example artwork comes from our scene library.</p>
    {selected&&<div className="guide-comparison" aria-live="polite">
      {!video&&<div><h3>Example subject</h3><Art id={selected.provider==='browser-image'?'voxel':'product-shot'}/><p>{selected.provider==='browser-image'?'Small red block robot on a pale floor':'Amber perfume bottle on a ledge, backlit at sunrise'}</p></div>}
      <div>
        <h3>{selected.name}</h3>
        {!video&&<Art id={selected.slots.references?'packshots':'poster'}/>}
        <p>{selected.about||selected.maker||selected.provider}</p>
        <small>{[selected.slots.references?'Accepts references':'',selected.slots.start?'First frame':'',selected.slots.end?'Last frame':'',selected.aspect?.values.join(' · '),selected.duration?.values.map(n=>n+' s').join(' · ')].filter(Boolean).join(' · ')}</small>
      </div>
    </div>}
    <div className="guide-models">
      {shown.map((m,i)=><button key={m.provider+'/'+m.id} className="chip" aria-pressed={m===selected} onClick={()=>preview(i)}>{m.name} · {m.provider}</button>)}
      {!shown.length&&<span role="status">No matching models</span>}
    </div>
    <div className="guide-model-actions">
      <input type="search" className="input" placeholder="Search by model or provider" aria-label="Search by model or provider" value={filter} onChange={e=>{search(e.target.value);preview(0)}}/>
      {!filter&&results.length>(video?14:5)&&<button className="btn btn-soft" aria-expanded={all} onClick={()=>{setAll(!all);preview(0)}}>{all?'Show fewer':'All models'}</button>}
      {selected&&<button className="btn btn-white" onClick={()=>{draft.choose(selected);compose()}}>Use this model</button>}
      {video&&<button className="btn btn-soft" onClick={()=>setExplore(false)}>Back to featured models</button>}
    </div>
  </section>;
}
function Guides({video}:{video:boolean}) {
  const tools = [
    ['Create image','ai/image'],['Create video','ai/video'],['Edit image','image-editing'],['Upscale','upscale'],['Extract layers','layers'],
    ...(video? [['Cinema Studio','cinema'],['Camera Moves','motion'],['Video effects','effects'],['Editing Room','editor']]:[])
  ];
  const routes = [...tools,...APPS.map(app=>[app.name,'apps/'+app.id])];
  return <>
    <section className="guide-options">
      <h2>Choose where to run</h2>
      <p className="guide-intro">OpenHiggsfield has no subscription. Compare what runs in the browser, on your computer and with an account you connect.</p>
      <div className="guide-grid">{[
        ['Browser',video?'Animate a picture':'Make a sprite',video?'Move a virtual camera over a still image. Save a short video without sending the picture to a server.':'Create 16 × 16 art with a short English prompt. Download the small model on first use.','No account needed',video?'motion':'ai/image?model=browser-image%2Fmini-pixel-art'],
        ['This computer',video?'Generate short shots':'Render a full picture',video?'Use Wan to generate silent footage from text or a reference. Check the hardware and storage requirements first.':'Use Z-Image Turbo through your local launcher. You can also supply a reference photo.','Requires a compatible machine','gpu'],
        ['Provider','Use another model','Connect an existing account in Sources. Review the provider’s charges and data policy before sending files.','Provider fees may apply','sources']
      ].map(([name,title,text,note,to])=><a key={name} href={'#/'+to}><small>{name}</small><h3>{title}</h3><p>{text}</p><b>{note} ↗</b></a>)}</div>
    </section>
    <section className="guide-lessons">
      <div><h2>Learn the tools</h2><p>Pick one skill and follow a short lesson in the studio. Start with your first prompt, work on a camera move or build a sequence.</p>
        <a className="btn btn-white" href="#/learn">All lessons</a>
      </div>
      <GuideRail name="lessons">
        {lessons.map(([id,title,cover])=><a key={id} href={'#/learn?lesson='+id}><Art id={cover}/><h3>{title}</h3></a>)}
        <a href="#/community"><Art id="night-crossing"/><h3>Community projects</h3></a>
        <a href="#/apps"><Art id="poster"/><h3>App gallery</h3></a>
      </GuideRail>
    </section>
    <section className="guide-faq"><h2>Common questions</h2>
      {questions.map(([q,a],i)=><details name="creation-questions" key={q} open={i===0}><summary>{q}</summary><p>{a}</p></details>)}
      {video&&<div className="guide-help"><a className="btn btn-soft" href="#/learn?lesson=film">Plan a film</a><a className="btn btn-soft" href="#/learn?lesson=camera">Camera guide</a></div>}
    </section>
    <section className="guide-more"><h2>More creative tools</h2><div>{routes.map(([name,to])=><a className="chip" key={to} href={'#/'+to}>{name}</a>)}</div></section>
  </>;
}
export function CreationGuide({video, draft, expand}:Guide){
  function compose(text?:string){
    if(text)draft.setPrompt(text);
    const prompt = document.querySelector<HTMLTextAreaElement>('.create-bar textarea');
    if (video && !prompt?.getClientRects().length) expand();
    else prompt?.focus();
    window.scrollTo(0,0);
  }
  return <div className="creation-guide">
    <section className="guide-start">
      <h2>{video ? 'Plan a short video with OpenHiggsfield' : 'Create a picture with OpenHiggsfield'}</h2>
      <p className="guide-intro">{video ? 'Choose a starting scene, then set the framing and the length of your shot. Select a model that accepts your first frame or open the camera tool to animate a photo in your browser.' : 'Start with an example, choose a model and try another version. A model that accepts a reference can keep the composition of a picture you already have.'}</p>
      <div className="guide-grid">{steps.map(([title,text,src,prompt],i)=><button type="button" key={src} onClick={()=>compose(prompt)}>
        <Art id={src}/><span>{i+1}</span><h3>{title}</h3><p>{text}</p><b>Use prompt ↗</b>
      </button>)}</div>
      <button className="btn btn-white" onClick={expand}>Open full editor</button>
    </section>
    {video?<VideoTools/>:<section className="guide-image-tools">
      <div className="guide-caption"><h2>Shape the picture from sketch to final cut</h2><button className="btn btn-white" onClick={()=>compose()}>Start an image</button></div>
      <div>{imageTools.map(([id,name,text])=><a key={id} href={'#/apps/'+id}><Art id={id}/><h3>{name}</h3><p>{text}</p></a>)}</div>
    </section>}
    <ModelGuide draft={draft} video={video} compose={compose}/>
    <section className="guide-cases">
      <div className="guide-caption"><div><h2>Find a starting point for your project</h2><p>Pick an example to load its prompt. Adjust the details before you generate.</p></div>
        <button className="btn btn-white" onClick={()=>compose()}>Start a draft</button>
      </div>
      <GuideRail name="examples">{video?movieCases.map(([title,src,prompt])=><button className="guide-idea" key={src} onClick={()=>compose(prompt)}>
        <Art id={src}/><span>{title}<ArrowRight size={20}/></span>
      </button>):cases.map(item=><ImageCase key={item[1]} item={item} compose={compose}/>)}</GuideRail>
    </section>
    {!video&&<section className="guide-animate"><div><h2>Turn a picture into a moving scene</h2>
      <p>Use an image as the first frame of a video or move the camera over a still in your browser.</p>
      <a href="#/video" className="btn btn-white">Start a video</a> <a href="#/motion" className="btn btn-soft">Camera Moves</a>
    </div></section>}
    <Guides video={video}/>
  </div>;
}
