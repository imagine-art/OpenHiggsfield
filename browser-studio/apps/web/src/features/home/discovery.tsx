import { LinkButton } from '@openhiggsfield/ui';
import { ArrowRight } from 'lucide-react';
import { GuideRail } from '../../kit/guide-rail.tsx';
import { cases, movieCases } from '../../kit/guide-data.ts';
import { to } from '../../kit/router.ts';
import { studioTools } from '../../kit/studio-destinations.ts';
import { useWork } from '../../kit/work.ts';
import { ClipPreview, previewEvents } from './preview.tsx';
import '../../kit/creation-guide.css';

function Cover({file}: {file:string}) {
  return <img alt="" src={'./reel/'+file+'.avif'} loading="lazy" draggable={false}/>;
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
      {studioTools.map(tool => <a key={tool.href} href={tool.href} {...previewEvents}>
        {tool.cover === 'studio-arc' ? <ClipPreview id={tool.cover}/> : <Cover file={tool.cover}/>}<strong>{tool.name}</strong><span>{tool.about}</span>
      </a>)}
    </GuideRail>
  </section>;
}

export function PromptIdeas({ kind }: {kind:'image'|'video'}) {
  const examples = kind === 'image'
    ? cases.map(([topic, file, prompt]) => ({ topic, prompt, preview: <Cover file={file}/> }))
    : movieCases.map(([topic, id, prompt]) => ({ topic, prompt, preview: <ClipPreview id={id}/> }));
  const label = kind === 'image' ? 'picture' : 'video';
  return <section className="section">
    <div className="section-head"><div><h2>{kind === 'image' ? 'Picture ideas' : 'Video ideas'}</h2>
      <p>Choose a scene to open its prompt in the editor.</p>
    </div></div>
    <GuideRail name={label+' ideas'} className="home-reel" remember>
      {examples.map(({ topic, preview, prompt }) =>
        <a key={topic} href={to('ai/'+kind, { prompt })} {...previewEvents}>
          {preview}<strong>{topic}</strong><span>{prompt}</span>
          <small>Use prompt <ArrowRight size={13}/></small>
        </a>)}
    </GuideRail>
  </section>;
}
