import { addCreation, creations, sourceIds, hasExtent, previewSize, sources, type Mark, type Point } from '@openhiggsfield/studio-core';
import { Button, Compare, IconButton, LinkButton, Range, Segments, toast } from '@openhiggsfield/ui';
import { Brush, Eraser, Layers, Redo2, Sparkles, Square, Undo2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { PageProps } from '../../features.ts';
import { settle } from '../../kit/draft.ts';
import { appDownload, localImagine } from '../../kit/imagine-access.ts';
import { useImagineQuote } from '../../kit/imagine-quote.ts';
import { useLive } from '../../kit/live.ts';
import { LayerEditor, LayerProjects, type LayerProject } from '../../kit/layer-editor.tsx';
import { MediaDialog } from '../../kit/media-pick.tsx';
import { fromCreation, picture, save, toMedia, type Media } from '../../kit/media.ts';
import { paint, surface } from '../../kit/paint.ts';
import { PictureDrafts, savePictureDraft, usePictureShortcuts } from '../../kit/picture-drafts.tsx';
import { usePictureSession, type PictureHistory } from '../../kit/picture-history.ts';
import { PictureView, fitPicture, type PictureViewState } from '../../kit/picture-view.tsx';
import { to } from '../../kit/router.ts';
import { askForSource, isOn, modelLists, modelsOf, pairedImageEdit } from '../../kit/studio.ts';
import { Surface, surfaceHelp } from '../../kit/surface.tsx';
import { initial, maskFile, revision, validateArea, validateDimensions, type Mode } from './region.ts';
import { acceptsGuide, connectedEdit } from './connected.ts';
import { defaultPhoto, photoModel, PhotoControls, processPhoto, type PhotoMode, type PhotoSettings } from './photo-tools.tsx';
import type { Depth } from '@openhiggsfield/on-device';
import './retouch.css';
import './photo-tools.css';

const tools = [['brush', 'Brush', Brush], ['box', 'Box', Square], ['eraser', 'Subtract', Eraser]] as const;
const modes = [['adjust', 'Adjust'], ['erase', 'Remove'], ['prompt', 'AI edit'], ['cutout','Cut out'], ['depth','Depth'], ['relight','Relight']] as const;
interface Edit {
  tool: typeof tools[number][0]; size:number; marks:Mark[]; mode:Mode|PhotoMode; values:typeof initial; photoSettings?:PhotoSettings;
  maskOnly:boolean; prompt:string; proposal?: {blob:Blob; strength?:number; modelName?:string}; saved?:string;
  strength:number; method:'paired'|'qwen'; hosted?:string; resolution?:string;
}
type Draft = {photo:Pick<Media,'name'|'blob'|'assetId'>; history:PictureHistory<Edit>; zoom:PictureViewState};
function Retouch({ photo, source, reset, instruction, restored, relight }: {
  relight:boolean; instruction:string; photo: Media; source: ImageBitmap; reset: () => void; restored?:Draft & {id:string};
}) {
  const [draftId,setDraftId]=useState(restored?.id);
  const [project,openEditor]=useState<LayerProject>();
  const [zoom,setZoom]=useState(restored?.zoom ?? fitPicture);
  const {history,edit,view,undo,redo,endGroup,canUndo,canRedo}=usePictureSession<Edit>({
    tool:'brush',size:85,marks:[],mode:relight?'relight':instruction?'prompt':'adjust',
    values:{...initial,brightness:120},maskOnly:false,prompt:instruction,strength:75,method:'paired'
  },restored?.history);
  const {tool,size,marks,mode,values,maskOnly,prompt,proposal,strength,method,hosted}=history.present;
  const depth = useRef<Depth|undefined>(undefined);
  const photoSettings = history.present.photoSettings ?? defaultPhoto;
  const photoMode = mode === 'cutout' || mode === 'relight' || mode === 'depth';
  const saved=useLive(creations.items).find(c=>c.id===history.present.saved)?.id;
  const [url,setUrl]=useState('');
  useEffect(()=>{
    if (!proposal) { setUrl(''); return; }
    const image=URL.createObjectURL(proposal.blob);
    setUrl(image);
    return ()=>URL.revokeObjectURL(image);
  },[proposal]);
  const direct = useLive(sources).comfyui?.on;
  const lists=useLive(modelLists);
  const models=useMemo(()=>modelsOf('image',lists).filter(acceptsGuide)
    .sort((a,b)=>Number(b.provider==='imagineart')-Number(a.provider==='imagineart')),[lists]);
  const providerEdit = mode==='prompt' && !!hosted;
  const providerModel = providerEdit ? models.find(m=>m.provider+'/'+m.id===hosted) : undefined;
  const imagine = providerModel?.provider === 'imagineart';
  const openApp = imagine && !localImagine();
  const resolution = imagine && providerModel.resolution ? settle(history.present.resolution ?? '',providerModel.resolution) : undefined;
  const quote = useImagineQuote(imagine ? {model:providerModel,prompt,resolution} : undefined,1);
  const installed = pairedImageEdit();
  const paired = mode === 'prompt' && !providerEdit && installed && (method === 'paired' || !direct);
  const setup = mode === 'prompt' && (providerEdit ? !providerModel || !isOn(providerModel.provider) : !paired && !direct);
  const [busy, status] = useState('');
  const [previewing, setPreviewing] = useState(false);
  const [problem, error] = useState('');
  const job = useRef<AbortController | null>(null);
  usePictureShortcuts(undo,redo,!!busy || !!project);
  const ratio = source.width / source.height;
  const { width, height } = previewSize(ratio);
  useEffect(() => () => job.current?.abort(), []);
  async function saveDraft() {
    error(''); status('Saving draft…');
    try {
      const {name,blob,assetId}=photo;
      const id=await savePictureDraft<Draft>('retouch',draftId,name,{photo:{name,blob,assetId},history,zoom});
      setDraftId(id); toast('Draft saved in this browser.');
    } catch(e) { error((e as Error).message); }
    finally { status(''); }
  }
  const mark = (points: Point[]): Mark => ({ tool, points, size, colour: '#ffffff' });
  const render = (g: CanvasRenderingContext2D, points: Point[]) => {
    const overlay = surface(width, height);
    paint(overlay, points.length ? [...marks, mark(points)] : marks, true);
    if (maskOnly) {
      g.fillStyle = '#000';
      g.fillRect(0, 0, width, height);
      g.drawImage(overlay.canvas, 0, 0);
      return;
    }
    g.drawImage(source, 0, 0, width, height);
    overlay.globalCompositeOperation = 'source-in'; overlay.fillStyle = '#c2fc0c'; overlay.fillRect(0, 0, width, height);
    g.save(); g.globalAlpha = .55; g.drawImage(overlay.canvas, 0, 0); g.restore();
  };
  async function downloadMask() {
    error(''); status('Preparing mask…');
    try { save(await maskFile(source.width, source.height, marks), 'selection.png'); }
    catch (e) { error((e as Error).message); }
    finally { status(''); }
  }
  function cancelPreview() {
    job.current?.abort();
    job.current = null;
    setPreviewing(false);
    status('');
    error(providerEdit ? 'Stopped waiting. Check the provider for an accepted job before trying again.' : mode==='prompt' ? 'Preview stopped. Your selection is unchanged. A submitted job may still finish on the computer.' : 'Stopped. Your selection is unchanged.');
  }
  async function propose() {
    if (openApp) return;
    if (setup) { askForSource(providerEdit ? 'Connect your own key for picture editing.' : 'Choose Edit a picture to set up a model on your computer.',providerModel?.provider); return; }
    if (imagine && !quote) return;
    const controller = new AbortController();
    job.current = controller;
    setPreviewing(true);
    error(''); status('Preparing preview…');
    try {
      const report = (text: string) => { if (!controller.signal.aborted) status(text || 'Preparing preview…'); };
      const send = providerModel ? (image:Blob,guide:Blob)=>connectedEdit(providerModel,prompt,image,guide,controller.signal,report,photo.assetId,resolution) : undefined;
      if (photoMode) {
        const mask = marks.length ? surface(source.width,source.height) : undefined;
        if (mask) {
          paint(mask,marks,true);
          validateArea(mask.getImageData(0,0,source.width,source.height).data,false);
        }
        const blob = await processPhoto(source,photo.blob,mask,mode,photoSettings,depth,controller.signal,report);
        if (!controller.signal.aborted) edit({proposal:{blob,modelName:photoModel(mode,photoSettings)},saved:undefined});
        return;
      }
      const blob = await revision(source, marks, mode, values, prompt, controller.signal, report, paired ? strength/100 : undefined,send);
      if (!controller.signal.aborted) edit({proposal:{blob,modelName:providerModel?.name,...(paired && {strength})},saved:undefined});
    } catch (e) { if (!controller.signal.aborted) error((e as Error).message); }
    finally {
      if (job.current === controller) {
        job.current = null;
        setPreviewing(false);
        status('');
      }
    }
  }
  async function accept() {
    if (!proposal) return;
    status('Saving…'); error('');
    try {
      const parents = sourceIds(photo.assetId);
      const original = parents[0] && creations.find(parents[0]);
      const name = original && (original.title || (original.from === 'upload' && original.prompt));
      const result = await addCreation(proposal.blob, { kind: 'image', from: 'image-editing', sourceIds: parents,
        modelName: proposal.modelName ? proposal.modelName+(marks.length?' · masked':'') : proposal.strength ? 'Z-Image Turbo · masked' : mode === 'prompt' ? 'Qwen Image Edit · masked' : mode === 'adjust' ? 'Local adjustment' : mode === 'repair' ? 'Detail repair' : 'Texture fill',
        ...(!photoMode && (proposal.modelName || proposal.strength || mode === 'prompt') && {ai:'edited' as const}),
        ...(proposal.strength && {provider:'device',model:'Z-Image Turbo',note:'Edit strength '+proposal.strength+'%'}),
        prompt: mode === 'prompt' ? prompt : 'Edited ' + (name || photo.name) });
      view({saved:result.id});
    } catch (e) { error((e as Error).message); }
    finally { status(''); }
  }
  return <div className="page retouch" onPointerUp={endGroup} onPointerCancel={endGroup} onBlur={endGroup}>
    <section className="stack">
      <div className="row between wrap"><h1 className="section-title">Edit image</h1><Button size="small" onClick={reset} disabled={!!busy}>Use another image</Button></div>
      {!proposal && <div className="row wrap">
        {tools.map(([id, title, Icon]) => <Button key={id} tone={tool === id ? 'lime' : 'soft'} aria-pressed={tool === id} size="small" onClick={() => view({tool:id})} disabled={!!busy}><Icon size={14}/>{title}</Button>)}
      </div>}
      <div className="row wrap">
        <IconButton label={history.past.at(-1)?.marks!==marks ? 'Undo selection' : 'Undo edit'} disabled={!canUndo || !!busy} onClick={undo}><Undo2 size={16}/></IconButton>
        <IconButton label={history.future[0]?.marks!==marks ? 'Redo selection' : 'Redo edit'} disabled={!canRedo || !!busy} onClick={redo}><Redo2 size={16}/></IconButton>
        {!proposal && <Button size="small" disabled={!marks.length || !!busy} onClick={() => edit({marks:[]})}>Clear</Button>}
        <Button size="small" disabled={!!busy} onClick={()=>void saveDraft()}>Save draft</Button>
        <Button size="small" disabled={!!busy} onClick={()=>openEditor({
          name:photo.name,blob:proposal?.blob ?? photo.blob,assetId:photo.assetId,
        })}><Layers size={14}/>{proposal?'Edit preview with layers':'Edit photo with layers'}</Button>
      </div>
      <div className="retouch-mat">
        <PictureView ratio={ratio} view={zoom} onView={setZoom} disabled={!!busy}>
        <div className="paint-frame" style={{width:'100%',height:'100%'}}>
          {proposal ? <Compare before={<img src={photo.url} alt="Original"/>} after={<img src={url||undefined} alt="Edited preview"/>}/> :
            <Surface key={tool} width={width} height={height} label="Select area" trail={tool !== 'box'} disabled={!!busy}
              render={render} commit={path => { if (hasExtent(tool, path)) { edit({marks:[...marks,mark(path)]}); error(''); } }}/>}
        </div>
        </PictureView>
      </div>
      <p className="small dim">{proposal ? 'Drag to compare the original on the left with the revision on the right.' : surfaceHelp}</p>
      {!proposal && tool !== 'box' && <Range label="Brush size" value={size} min={5} max={350} onChange={size=>view({size})}/>}
      {!proposal && <div className="row wrap">
        <Button size="small" disabled={!!busy} onClick={() => {
          edit({marks:[{ tool:'box', points:[{x:0,y:0}, {x:1,y:1}], colour:'#fff', size }]});
          error('');
        }}>Select all</Button>
        <Button size="small" disabled={!!busy} aria-pressed={maskOnly} onClick={() => view({maskOnly:!maskOnly})}>
          {maskOnly ? 'Show image' : 'Show mask'}
        </Button>
        <Button size="small" disabled={!marks.length || !!busy} onClick={() => void downloadMask()}>Download mask</Button>
      </div>}
      {!proposal && maskOnly && <p className="small dim">White areas change. Black keeps the original. The PNG mask matches the source dimensions.</p>}
      {previewing && mode !== 'adjust' && <Button onClick={cancelPreview}>Stop preview</Button>}
    </section>
    <fieldset className="panel stack" disabled={!!busy}>
      {proposal ? <>
        <h2>{saved ? 'Saved to Library' : 'Review the edit'}</h2>
        <p className="dim">The original stays unchanged. Your revision keeps the original dimensions of {source.width} × {source.height}.</p>
        {!saved ? <Button tone="lime" onClick={() => void accept()}>Save revision to Library</Button> :
          <><LinkButton tone="lime" href={to('ai/video', { start: saved })}>Turn into video</LinkButton>
            <LinkButton href={to('image-editing', { use: saved })}>Edit this revision</LinkButton>
            <LinkButton href={to('layers', { use: saved })}>Open in Layers</LinkButton></>}
        <Button onClick={() => save(proposal.blob, 'revision.png')}>Download PNG</Button>
        <Button onClick={() => { edit({proposal:undefined,saved:undefined}); error(''); }}>Back to selection</Button>
      </> : <>
        <h2>{photoMode ? mode==='cutout'?'Remove the background':mode==='relight'?'Relight your photo':'Measure depth' : 'Change the selection'}</h2>
        <Segments value={mode==='repair'?'erase':mode} onChange={id => { edit({mode:id}); error(''); }} label="Edit mode" options={modes}/>
        {mode === 'adjust' && <>
          {(['brightness', 'contrast', 'saturation'] as const).map(key => <Range key={key} label={key[0]!.toUpperCase() + key.slice(1)}
            value={values[key]} min={0} max={200} show={values[key] + '%'} onChange={v => edit({values:{ ...values, [key]: v }},key)}/>)}
          <Button size="small" onClick={() => edit({values:initial})}>Reset adjustments</Button>
        </>}
        {photoMode && <PhotoControls mode={mode} settings={photoSettings} change={(photoSettings,key)=>edit({photoSettings},key)}/>}
        {(mode==='erase'||mode==='repair') && <>
          <Segments label="Fill detail" options={[[ 'erase','Erase'],['repair','Repair']]} value={mode} onChange={mode=>edit({mode})}/>
          <p className="dim">{mode==='erase'?'Fill the selection using nearby texture.':'Use a larger area and more detail to repair a scratch or small object.'} Leave some background around the object.</p>
        </>}
        {mode === 'prompt' && <>
          {(models.length>0 || hosted) && <label className="field">
            <span>Edit with</span>
            <select className="input" value={hosted || ''} onChange={e=>edit({hosted:e.target.value})}>
              <option value="">On my computer</option>
              {hosted && !providerModel && <option value={hosted}>Unavailable · choose another model</option>}
              {models.map(m=><option key={m.provider+'/'+m.id} value={m.provider+'/'+m.id}>{m.name} · {m.provider==='imagineart'?'ImagineArt':m.provider} · own key</option>)}
            </select>
          </label>}
          {imagine && providerModel.resolution && <label className="field">
            <span>Generation resolution</span>
            <select className="input" value={resolution} onChange={e=>edit({resolution:e.target.value})}>
              {providerModel.resolution.values.map(value=><option key={value} value={value}>{value}</option>)}
            </select>
          </label>}
          {!providerEdit && installed && direct && <Segments label="Editing model" value={method} onChange={method=>edit({method})}
            options={[['paired','Z-Image Turbo'],['qwen','Qwen Image Edit']]}/>}
          <textarea className="input" rows={5} aria-label="Edit instruction" maxLength={paired?2000:undefined} placeholder={paired ? 'A blue ceramic pitcher with a curved handle' : 'Replace the vase with a blue ceramic pitcher'} value={prompt} onChange={e => edit({prompt:e.target.value},'prompt')}/>
          {providerEdit ? <p className="dim small">Requires your key and may cost money. After approval the provider receives the entire photo, selection and instructions. The raw result goes to Library. Review the masked version here before saving it.</p> : paired ? <>
            <Range label="Edit strength" min={1} max={100} value={strength} show={strength+'%'} onChange={strength=>edit({strength},'strength')}/>
            <p className="dim small">Describe what should appear in the selection. Z-Image Turbo redraws it on this computer at 512 × 512. Higher strength allows larger changes. The browser keeps the original pixels outside your selection.</p>
          </> : direct ? <p className="dim small">Qwen Image Edit receives the full image and a black and white guide on your connected ComfyUI server. The browser applies its result only inside the mask.</p> :
            <p className="dim small">Choose <button type="button" onClick={() => askForSource()}><u>Set up a model</u></button> → Edit a picture for Z-Image Turbo. Qwen Image Edit is available under Advanced. Adjust and Remove work here without a model.</p>}
        </>}
        {mode !== 'prompt' && <p className="dim small">Runs in this browser. Your image stays on this device.</p>}
        {imagine && <p className="small" aria-live="polite">
          {quote ?? 'The price is unavailable. Refresh rates or choose another model.'} <a href="#/rates"><u>Compare rates</u></a>
          {setup && <> · <a href="https://platform.imagine.art/" target="_blank" rel="noreferrer"><u>Get your API key</u></a></>}
        </p>}
        {openApp ? <LinkButton tone="lime" href={appDownload}>Open the app to use your key</LinkButton> : setup ?
          <Button tone="lime" onClick={()=>void propose()}>{providerEdit ? 'Connect my key' : 'Set up AI editing'}</Button> :
          <Button tone="lime" disabled={!photoMode && !marks.length || mode === 'prompt' && !prompt.trim() || imagine && !quote} onClick={() => void propose()}>Preview edit</Button>}
      </>}
      {busy && <p role="status">{busy}</p>}{problem && <p role="alert">{problem}</p>}
    </fieldset>
    {project && <LayerEditor project={project} close={()=>openEditor(undefined)}/>}
  </div>;
}

export default function ImageEditing({ query }: PageProps) {
  const [media, set] = useState<Media>();
  const [project,openEditor]=useState<LayerProject>();
  const [restored,restore] = useState<Draft & {id:string}>();
  const [pickerOpen, setPickerOpen] = useState(false);
  const [source, show] = useState<ImageBitmap>();
  const [loading, wait] = useState(!!query.get('use'));
  useEffect(() => {
    if (!query.get('use')) return;
    let active = true;
    void fromCreation(query.get('use')).then(photo => {
      if (active && photo?.kind === 'image') set(photo);
      else { if (photo) URL.revokeObjectURL(photo.url); if (active) toast('Choose an image from this browser.', { bad: true }); }
    }).catch(e => toast(e.message, { bad: true })).finally(() => wait(false));
    return () => { active = false; };
  }, [query]);
  useEffect(() => {
    if (!media) return;
    let active = true;
    let bitmap: ImageBitmap | undefined;
    void picture(media.blob).then(b => {
      if (active) {
        bitmap = b;
        validateDimensions(b.width,b.height);
        show(b);
        window.scrollTo(0, 0);
      } else b.close();
    }).catch(e => { if (active) { toast(e.message, { bad: true }); restore(undefined); set(undefined); } });
    return () => { active = false; bitmap?.close(); URL.revokeObjectURL(media.url); };
  }, [media]);
  if (source && media) return <Retouch key={media.url} relight={query.get('tool')==='relight'} instruction={query.get('prompt')?.slice(0,1500) ?? ''} source={source} photo={media} restored={restored} reset={() => { show(undefined); set(undefined); restore(undefined); }}/>;
  if (loading || media) return <p className="page" role="status">Opening image…</p>;
  return <>
    <PictureDrafts<Draft> tool="retouch" open={(draft,id)=>{
      set(toMedia(draft.photo.blob,draft.photo.name,draft.photo.assetId));
      restore({...draft,id});
    }}/>
    <section className="retouch-hero">
      <img src="./reel/relight.avif" alt=""/>
      <div><span>Photo retouching</span><h1 className="display">Brush in a<br/>new detail</h1>
        <p>Repair a photo, change the light or build a layered picture with paint, text and masks.</p>
        <Button tone="lime" size="big" className="retouch-start" aria-haspopup="dialog" onClick={() => setPickerOpen(true)}>Edit it now <Sparkles size={18}/></Button>
        {!project && <LayerProjects open={openEditor}/>}
      </div>
    </section>
    <section className="retouch-guide" aria-labelledby="retouch-steps">
      <h2 className="display" id="retouch-steps">How to retouch part of a photo</h2>
      <div className="retouch-cards">
        <article><img src="./reel/product-shot.avif" alt=""/><h3>1. Choose an image</h3><p>Upload an image, pick a saved result or try a sample.</p></article>
        <article><img src="./reel/relight.avif" alt=""/><h3>2. Mark the area</h3><p>Use the brush and box to add to your mask. Subtract to refine edges.</p></article>
        <article><img src="./reel/interior.avif" alt=""/><h3>3. Compare and save</h3><p>Inspect the revision, save a new PNG or send it to Video.</p></article>
      </div>
      <Button tone="lime" size="big" className="retouch-start" aria-haspopup="dialog" onClick={() => setPickerOpen(true)}>Choose a photo <Sparkles size={18}/></Button>
    </section>
    <MediaDialog accept="image" open={pickerOpen} onClose={() => setPickerOpen(false)} onPick={([item]) => set(item)}/>
    {project && <LayerEditor project={project} close={()=>openEditor(undefined)}/>}
  </>;
}
