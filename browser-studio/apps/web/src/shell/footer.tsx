import { studioTools } from '../kit/studio-destinations.ts';
import { Logo } from './logo.tsx';
import { makers, studioLinks } from './menus.ts';

const REPO = 'https://github.com/imagine-art/OpenHiggsfield';
type Links = [string, string][];
function Group({title, links}: {title:string;links:Links}) {
  return <section><h3>{title}</h3>{links.map(([name, href]) =>
    <a key={href} href={href} {...(href.startsWith('http') ? { target: '_blank', rel: 'noreferrer' } : {})}>{name}</a>
  )}</section>;
}
export function Footer() {
  return <footer className="foot">
    <div className="foot-lime">
      <div className="foot-grid">
        <h2 className="display">The whole film studio.<br />Open to everyone.</h2>
        <div className="foot-columns">
          <div>
            <Group title="Create" links={[
              ['Image', '#/image'], ['Create image', '#/ai/image'], ['Edit image', '#/image-editing'], ['Remove background', '#/layers'],
              ['Upscale', '#/upscale'], ['Video', '#/video'], ['Create video', '#/ai/video'], ['Edit video', '#/video/edit'],
              ['Recreate', '#/ai/video/recreate'], ['Reframe', '#/reframe'], ['Camera Moves', '#/motion'], ['Effects', '#/effects'],
              ['Storyboard Generator', '#/storyboard'], ['Audio', '#/audio'], ['Motion Design', '#/motion-design'], ['Apps', '#/apps']
            ]}/>
          </div>
          <div>
            <Group title="Video models" links={makers('video',12,true).map(m=>[m.name, m.href])}/>
            <Group title="Image models" links={makers('image',8,true).map(m=>[m.name, m.href])}/>
          </div>
          <div>
            <Group title="Studios" links={[
              ...studioLinks.map(m=>[m.name, m.href] as [string,string]), ['All studios', '#/studios'],
              ['Canvas', '#/canvas'], ['Agent', '#/agent'], ['Moodboards', '#/moodboard'], ['Live portrait', '#/video/lip-sync'],
              ['Storyboard sheet', '#/apps/storyboard-sheet'], ['Product spin', '#/apps/product-spin']
            ]}/>
            <Group title="Characters" links={[[ 'AI Influencer', '#/influencer'], ['Elements', '#/character'], ['Character sheet', '#/apps/character-sheet']]}/>
          </div>
          <div>
            <Group title="Platform" links={[
              ['Library', '#/library'], ['GPU', '#/gpu'], ['Sources', '#/sources'], ['Models and rates', '#/rates'],
              ['MCP', '#/mcp'], ['Profile', '#/profile'], ['Languages', '#/languages']
            ]}/>
            <Group title="Resources" links={[
              ['Learn', '#/learn'], ['Studio tools', '#/todo'], ['Local models', '#/learn?lesson=local'], ['Prompt guide', '#/learn?lesson=prompt']
            ]}/>
          </div>
          <div>
            <Group title="OpenHiggsfield" links={[
              ['GitHub', REPO], ['Discord', 'https://discord.gg/ETFn9MzWvG'], ['Report an issue', REPO+'/issues'],
              ['Contributors', REPO+'/graphs/contributors'],
              ['Releases', REPO+'/releases'], ['Licence', REPO+'/blob/main/LICENSE'], ['Third-party notices', './third-party-notices.txt']
            ]}/>
            <Group title="More tools" links={studioTools.map(({name, href}) => [name, href])}/>
            <Group title="Community" links={[[ 'Community', '#/community'], ['Arena', '#/arena'], ['Contests', '#/contests']]}/>
          </div>
        </div>
      </div>
    </div>
    <div className="foot-bar"><span className="row"><Logo size={20} />OpenHiggsfield</span><span>Free and open source, by ImagineArt and contributors.</span><a href="./third-party-notices.txt">Third-party notices</a></div>
  </footer>;
}
