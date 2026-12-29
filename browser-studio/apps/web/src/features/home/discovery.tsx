import { LinkButton } from '@openhiggsfield/ui';
import { ArrowRight } from 'lucide-react';
import { GuideRail } from '../../kit/guide-rail.tsx';
import { cases, movieCases } from '../../kit/guide-data.ts';
import { modelRoute } from '../../kit/model-route.ts';
import { to } from '../../kit/router.ts';
import { studioTools } from '../../kit/studio-destinations.ts';
import { useWork } from '../../kit/work.ts';
import { useLive } from '../../kit/live.ts';
import { isOn, modelLists, modelsOf } from '../../kit/studio.ts';
import { makesVideo } from '../../kit/video-create.ts';
import '../../kit/creation-guide.css';

function Cover({file}: {file:string}) {
  return <img alt="" src={'./reel/'+file+'.jpg'} loading="lazy" draggable={false}/>;
}

export function ContinueWork() {
  const work = useWork().slice(0, 6);
  if (!work.length) return null;
  return <section className="section">
    <div className="section-head"><h2>Continue editing</h2><LinkButton href="#/community/projects" size="small">All projects</LinkButton></div>
    <div className="work-links">{work.map(item =>
      <a key={item.href} href={item.href}>
        <small>{item.kind}</small><strong className="cut">{item.name}</strong><span>{item.about}</span>
      </a>
    )}</div>
  </section>;
}

export function DiscoverTools() {
  return <section className="section">
    <div className="section-head"><div><h2>More ways to create</h2>
      <p>Start with a recording, a photo or a few lines of script.</p></div></div>
    <GuideRail name="studio tools" className="home-reel" remember>
      {studioTools.map(tool => <a key={tool.href} href={tool.href}>
        <Cover file={tool.cover}/><strong>{tool.name}</strong><span>{tool.about}</span>
      </a>)}
    </GuideRail>
  </section>;
}

export function PromptIdeas({ kind }: {kind:'image'|'video'}) {
  const lists = useLive(modelLists);
  const examples = kind === 'image' ? cases : movieCases;
  const models = modelsOf(kind,lists).filter(m =>
    (kind === 'image' || makesVideo(m)) && m.promptKey && !Object.values(m.slots).some(slot => slot?.required)
  );
  const label = kind === 'image' ? 'picture' : 'video';
  return <section className="section">
    <div className="section-head"><div><h2>{kind === 'image' ? 'Picture ideas' : 'Video ideas'}</h2>
      <p>Open an example and change the words before you create. The pictures show ideas for the scene.</p>
    </div></div>
    <GuideRail name={label+' ideas'} className="home-reel" remember>
      {examples.map(([topic, cover, prompt], index) => {
        const model = models[index];
        const href = model ? modelRoute(model)+'&'+new URLSearchParams({prompt}) : to('ai/'+kind, { prompt });
        return <a key={topic} href={href}>
          <Cover file={cover}/><strong>{topic}</strong><span>{prompt}</span>
          {model && <small>{model.name} · {model.provider === 'browser-image' ? '16 × 16 pixel art' : isOn(model.provider) ? 'Open' : 'Setup needed'} <ArrowRight size={13}/></small>}
        </a>;
      })}
    </GuideRail>
  </section>;
}
