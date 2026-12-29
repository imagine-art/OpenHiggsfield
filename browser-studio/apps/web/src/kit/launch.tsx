import { CreationGuide } from './creation-guide.tsx';
import { Plus, SlidersHorizontal, X } from 'lucide-react';
import type { Draft } from './draft.ts';
import { AddReferences, GenerateButton, InputStatus, PromptBox, ReferenceStrip, SettingChips } from './composer.tsx';
import { ModelChip } from './model-pick.tsx';
import { MediaButton } from './media-pick.tsx';
import './launch.css';
import { askForSource, isOn } from './studio.ts';

export function Launch({ draft, video = false, expand }: { draft: Draft; video?: boolean; expand: () => void }) {
  const src = './reel/' + (video ? 'night-crossing' : 'amber-dunes');
  const textOnly = video && draft.model?.provider === 'device' && !draft.model.slots.start && !draft.model.slots.references;
  const send = async () => { if ((await draft.send()).length) expand(); };
  return <><section className={video ? 'create-launch launch-video' : 'create-launch'}>
    <video key={src} src={src+'.mp4'} poster={src+'.jpg'} muted playsInline loop autoPlay={!matchMedia('(prefers-reduced-motion: reduce)').matches} aria-hidden="true" />
    <div className="create-copy">
      <h1>{video ? <>Direct your next shot<br /> with an AI video model</> : <>Make images from<br />a few words or a<br />reference photo</>}</h1>
      <p>{video ? <>Turn a description or a picture into a short video, choose the length and use the editor to set the last frame or add sound. {!draft.model || !isOn(draft.model.provider)
        ? <button type="button" onClick={() => askForSource('Connect your computer or a video service with your own key.')}>Set up a video model to start.</button>
        : 'Check the chosen model and its supported inputs before you generate.'}</> : 'Sketch a tiny sprite in your browser or connect a model for larger pictures. Choose a frame, try a different angle and save each result to build a collection of related images.'}</p>
      {video && <button type="button" className="btn btn-white phone-video" onClick={expand}>Open video editor</button>}
      <div className="create-bar">
        <div className="create-fields">
          <ReferenceStrip draft={draft} /><InputStatus draft={draft} />
          <div className="row launch-input">
            {draft.slots.start ? <button className="chip" onClick={() => draft.setSlot('start', undefined)}>Start frame <X size={14}/></button>
              : textOnly ? <span className="small dim">Text only</span>
              : draft.frames && !draft.references.length ? <MediaButton className="chip" label="Add start frame" accept="image" onPick={([m]) => draft.setSlot('start', m)}><Plus size={16}/></MediaButton>
              : <AddReferences draft={draft}/>}
            <PromptBox draft={draft} rows={1} improve={false} placeholder={video ? 'Describe the first shot and how it moves' : draft.model?.provider === 'browser-image' ? 'Describe a 16 × 16 sprite in up to 12 words' : 'Describe the picture you want to make'} onSend={send} />
          </div>
          <div className="row wrap"><ModelChip draft={draft}/><SettingChips draft={draft} only={video ? ['duration','aspect'] : ['aspect']}/><button className="chip" title="Open full editor" aria-label="Open full editor" onClick={expand}><SlidersHorizontal size={14}/></button></div>
        </div>
        <GenerateButton draft={draft} onClick={send} blocked={draft.conflict}>{draft.settings.count > 1 ? `Generate ×${draft.settings.count}` : 'Generate'}</GenerateButton>
      </div>
    </div>
  </section><CreationGuide video={video} draft={draft} expand={expand}/></>;
}
