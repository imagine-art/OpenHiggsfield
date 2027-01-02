import { PromptGuide } from './prompt-guide.tsx';
import { Help } from './help.tsx';
import { useStoredValue } from '../../kit/live.ts';
import { Button, LinkButton } from '@openhiggsfield/ui';
import { useState } from 'react';
import type { PageProps } from '../../features.ts';
import { photosFor } from '../../kit/photos.ts';
import { Art } from '../../kit/scene.tsx';
import './learn.css';
interface Lesson { id: string; topic: string; name: string; scene: string; move: string; steps: string[]; href: string; go: string }
const LESSONS: Lesson[] = [
  { id: 'move', topic: 'Start', name: 'Make a photo move', scene: 'Drone over peaks', move: 'dolly-in', steps: ['Open Camera Moves and add a photo with something near and something far.', 'Pick “Dolly in”. Then try “Dolly zoom in” to feel the difference.', 'Preview the quick depth estimate. For more detail, check the download size before choosing “Measure depth”.', 'Set the length and press “Save video”. No key is needed.'], href: '#/motion', go: 'Open Camera Moves' },
  { id: 'source', topic: 'Start', name: 'Connect your first source', scene: 'Tunnel lime light', move: 'dolly-in', steps: ['Open Sources → Advanced. Choose a service where you already have an account.', 'Make a key there, with a spending limit if they offer one.', 'Paste it and press “Test and connect”. The app reads the list of models.', 'Leave “Remember” off on a shared computer.'], href: '#/sources', go: 'Open Sources' },
  { id: 'prompt', topic: 'Pictures', name: 'Prompts that work', scene: 'Portrait of a singer', move: 'arc-left', steps: ['Choose an example in the picture prompt guide.', 'Describe one subject and place, such as a red umbrella on a wet street.', 'Set the camera angle in Framing. Choose where the light comes from.', 'Add a detail you want to keep and download the prompt. Making a picture with the suggested model needs a connected source.'], href: '#/nano-banana-pro-prompt-guide', go: 'Try the prompt guide' },
  { id: 'same', topic: 'Pictures', name: 'Keep one face the same', scene: 'Red jacket character', move: 'arc-right', steps: ['Open Elements and add two or three clear pictures of the person.', 'Write down what must not change: age, hair, marks, clothes.', 'Use @name in a prompt. Choose a model that takes references.', 'If the face drifts, use fewer other pictures in the same prompt.'], href: '#/character', go: 'Open Elements' },
  { id: 'camera', topic: 'Film', name: 'Eight moves and what they say', scene: 'Dunes walk horizon', move: 'crane-up', steps: ['Dolly in: this matters. Dolly out: they are alone.', 'Tracking: come with me. Static: watch closely.', 'Crane up: the world is bigger than this. Overhead: fate, or a map.', 'Handheld: it is happening now. Dolly zoom: something is wrong.'], href: '#/motion', go: 'Try them' },
  { id: 'film', topic: 'Film', name: 'From a paragraph to a film', scene: 'Dunes reveal at dusk', move: 'tracking', steps: ['Open Cinema Studio, start a project and press “Write a scene”.', 'One sentence becomes one shot. Fix framing and length on the right.', 'Set camera, light and colours once for the whole film.', 'Make a picture for each shot first. Turn it into a clip only when it is right.', 'Look at the Check tab, then send everything to the Editing Room.'], href: '#/cinema', go: 'Open Cinema Studio' },
  { id: 'line', topic: 'Film', name: 'Do not cross the line', scene: 'Two people room window', move: 'static', steps: ['Two people talk. Imagine a line between them.', 'Keep the camera on one side, or left and right swap at the cut.', 'In a shot, open “Angles”. Places with a red dot are on the other side.'], href: '#/cinema', go: 'Open Cinema Studio' },
  { id: 'local', topic: 'Local', name: 'Run models on your computer', scene: 'Room with machine light', move: 'dolly-right', steps: ['Open GPU and choose “Run on your own GPU”.', 'Choose image or video. If you need a model, copy the setup command.', 'Check the download size and licence, then run the command in the OpenHiggsfield folder.', 'If the computer is unavailable, choose a browser tool to edit without a model.'], href: '#/gpu', go: 'Get started' },
  { id: 'canvas', topic: 'Local', name: 'Build your own recipe', scene: 'Silk blue light', move: 'dolly-in', steps: ['Open Canvas, choose Templates and start from “Photo with a moving camera”.', 'Add your own picture to the first box.', 'Use “Run up to here” on one camera box to preview a single move.', 'Change the second move and choose “Run all” to compare both clips.'], href: '#/canvas', go: 'Open Canvas' },
];
export default function Learn({path,query}: PageProps) {
  if(path[0]==='prompt-guide') return <PromptGuide/>;
  if(path[0]==='help') return <Help key={path.join('/')} category={path[1]} slug={path[2]}/>;
  if(path[0]==='changes') return <div className="page page-narrow stack">
    <h1 className="display page-title">What’s new</h1>
    {[
      ['Notebook setup','Check file size and GPU memory before downloading a notebook for a specific model.','#/gpu'],
      ['Provider review','Review the model, batch size and attachments. Set a per-tab request limit in GPU.','#/gpu'],
      ['Learning progress','Mark a lesson complete to keep a checklist in this browser. Search the help center or prepare a private support note.','#/academy'],
    ].map(([name,description,address])=><div key={name} className="panel stack"><h2>{name}</h2><p className="dim">{description}</p><LinkButton href={address!}>Explore</LinkButton></div>)}
    <LinkButton href="#/creator-hub/help-center">Help center</LinkButton>
  </div>;
  const lesson = query.get('lesson');
  return <LessonBrowser key={lesson} first={LESSONS.find(l=>l.id===lesson)?.id ?? 'film'} />;
}
const lessonPhotos = photosFor(LESSONS.map(x=>({name:x.scene})));
const photoOf = (id:string) => lessonPhotos[LESSONS.findIndex(x=>x.id===id)];
function LessonBrowser({first}:{first:string}) {
  const [topic, setTopic] = useState('All');
  const [query,search] = useState('');
  const [done,save] = useStoredValue<string[]>('learn.completed',[]);
  const [id,setId] = useState(first);
  const list = LESSONS.filter(x => (topic==='All'||x.topic===topic) && [x.name,...x.steps].join(' ').toLowerCase().includes(query.trim().toLowerCase()));
  const l = list.find(x=>x.id===id)??list[0];
  return <div className="page">
    <div className="center stack academy-intro">
      <h1 className="display page-title">Learn by <span className="title-lime">doing</span></h1>
      <p>Choose a short lesson, try it in the studio and mark it complete in this browser.</p>
      <div className="row wrap" style={{justifyContent:'center'}}>
        <LinkButton href="#/creator-hub/help-center">Help center</LinkButton>
        <LinkButton href="#/nano-banana-pro-prompt-guide">Picture prompt guide</LinkButton>
        <LinkButton href="#/learn/changes">What’s new</LinkButton>
        <LinkButton href="#/contact">Support</LinkButton>
      </div>
    </div>
    <div className="row wrap" style={{marginBlock:16}}>
      <input className="input" style={{maxWidth:360}} aria-label="Search lessons" type="search" value={query} onChange={e=>search(e.target.value)} placeholder="Search lessons"/>
      <span className="small dim" role="status">{done.length} of {LESSONS.length} complete</span>
    </div>
    <div className="pills" style={{marginBottom:16}}>
      {['All',...new Set(LESSONS.map(x=>x.topic))].map(t=><button key={t} type="button" className="pill" aria-pressed={t===topic} onClick={()=>setTopic(t)}>{t}</button>)}
    </div>
    {l ? <section className="lesson">
      <div className="lesson-art"><Art key={l.id} name={l.scene} photo={photoOf(l.id)} live seconds={8}/></div>
      <div>
        <p className="faint row">{l.steps.length} steps · {l.topic}</p>
        <h2 className="display">{l.name}</h2>
        <ol>{l.steps.map((step,i)=><li key={step}><b>{i+1}</b><span>{step}</span></li>)}</ol>
        <div className="row wrap">
          <LinkButton tone="lime" href={l.href}>{l.go}</LinkButton>
          <Button aria-pressed={done.includes(l.id)} onClick={()=>save(done.includes(l.id)?done.filter(x=>x!==l.id):[...done,l.id])}>
            {done.includes(l.id)?'Mark incomplete':'Mark complete'}
          </Button>
        </div>
      </div>
    </section>:<div className="panel stack"><p>No matching lessons.</p><Button onClick={()=>{search('');setTopic('All')}}>Show all lessons</Button></div>}
    <div className="grid grid-3" style={{marginTop:24}}>
      {list.map(x=><button key={x.id} type="button" className="card" aria-pressed={x.id===l?.id} onClick={()=>{
        setId(x.id);
        window.scrollTo({top:0,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
      }}>
        <span className="card-art"><Art name={x.scene} photo={photoOf(x.id)}/></span>
        <strong>{x.name}</strong><small>{x.steps.length} steps · {x.topic}{done.includes(x.id)?' · Complete':''}</small>
      </button>)}
    </div>
  </div>;
}
