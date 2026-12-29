import { PROVIDERS } from '@openhiggsfield/providers';
import { QuickSetup } from '../../kit/quick-setup.tsx';
import { NotebookCard, SourceCard } from '../../kit/source-dialog.tsx';
function AdvancedSources() {
  const part = (title: string, about: string, list: typeof PROVIDERS) => <section className="section" style={{ marginTop: 36 }}><div className="section-head"><div><h2>{title}</h2><p>{about}</p></div></div><div className="grid grid-2">{list.map((p) => <SourceCard key={p.id} provider={p} />)}</div></section>;
  return <div><h1 className="display page-title">Sources</h1><p className="dim" style={{ marginTop: 8, maxWidth: 620 }}>Choose where to make your pictures, clips and voices. Some services connect through a helper on your computer. Your results stay in this browser’s library.</p>{part('On your computer', 'Free and private. Needs a good graphics card for pictures and video.', PROVIDERS.filter((p) => p.local))}<section className="section" style={{ marginTop: 36 }}>
    <div className="section-head"><h2>Google GPU</h2></div><NotebookCard />
  </section>{part('With your own key', 'You pay the service directly. This project takes nothing.', PROVIDERS.filter((p) => !p.local))}<section className="section panel" style={{ marginTop: 36 }}><h2 style={{ fontSize: 15 }}>Nothing connected?</h2><p className="dim">These work right away and never upload your picture: <a href="#/motion"><u>Camera Moves</u></a>, <a href="#/upscale"><u>Upscale</u></a>, <a href="#/layers"><u>Layers</u></a>, <a href="#/moodboard"><u>Moodboards</u></a>, <a href="#/editor"><u>Editing Room</u></a> and the storyboard in <a href="#/cinema"><u>Cinema Studio</u></a>.</p></section></div>;
}

export default function Sources() {
  return <div className="page page-narrow"><QuickSetup><AdvancedSources /></QuickSetup></div>;
}
