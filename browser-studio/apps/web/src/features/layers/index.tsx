import { addCreation, hasExtent, newId, sourceIds, type Mark, type Point } from '@openhiggsfield/studio-core';
import { Button, Field, IconButton, Range, Segments, toast } from '@openhiggsfield/ui';
import { ArrowDown, ArrowUp, Brush, CaretsToAxisDashedHorizontal, CaretsToAxisDashedVertical, Copy, Download, Eraser, Eye, EyeOff, Move, Redo2, RotateCcw, RotateCw, Scaling, Scissors, Square, Undo2 } from 'lucide-react';
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import type { PageProps } from '../../features.ts';
import { Fan } from '../../kit/fan.tsx';
import { LayerEditor, LayerProjects, type LayerProject } from '../../kit/layer-editor.tsx';
import { MediaButton, MediaSlot } from '../../kit/media-pick.tsx';
import { fromCreation, save, type Media } from '../../kit/media.ts';
import { paint, png, surface } from '../../kit/paint.ts';
import { PictureDrafts, savePictureDraft, usePictureShortcuts } from '../../kit/picture-drafts.tsx';
import { usePictureSession, type PictureHistory } from '../../kit/picture-history.ts';
import { PictureView, fitPicture, type PictureViewState } from '../../kit/picture-view.tsx';
import { Surface, surfaceHelp } from '../../kit/surface.tsx';
import { exportLayers, type Format } from './export.ts';
import { composite, corners, extract, flip, frame, layer, masked, readImage, reorder, transform, turned, typeset, upright, wrapAngle, type Layer, type Scene, type Tool } from './stack.ts';
import { colourLayer, neutral } from './colour.ts';
import { readProject } from './project.ts';
import { packHistory, unpackHistory, type LayerFrame, type LayersDraft } from './draft.ts';
import { SubjectLanding } from './subject.tsx';
import './layers.css';

const DrawingSurface = lazy(() => import('./drawing-adapter.tsx'));
const tools = [['box', 'Box', Square], ['brush', 'Paint', Brush], ['move', 'Move', Move], ['scale', 'Scale', Scaling], ['turn', 'Turn', RotateCw]] as const;
const colours = ['none', '#ffffff', '#111111', '#d1fe17', '#ff4a90', '#2a6bff', '#f0cfc4'];
function Thumbnail({item}:{item:Layer}) {
  const ref=useRef<HTMLCanvasElement>(null);
  useEffect(()=>{
    const g=ref.current!.getContext('2d');
    if (!g) return;
    const source=masked(item);
    const scale=64/Math.max(source.width,source.height);
    g.clearRect(0,0,64,64);
    g.drawImage(source,(64-source.width*scale)/2,(64-source.height*scale)/2,source.width*scale,source.height*scale);
  },[item.image,item.mask,item.tone]);
  return <canvas className="checker" width={64} height={64} ref={ref} aria-hidden/>;
}

function opaque({width,height}:HTMLCanvasElement) {
  const g=surface(width,height);
  g.fillStyle='#fff'; g.fillRect(0,0,width,height);
  return g.canvas;
}
type OpenProject = {name:string; assetId?:string; original:Layer; scene:Scene; history?:PictureHistory<LayerFrame>; zoom?:PictureViewState; draftId?:string};
function Editor({ photo, original, reset, restored, quick }: {
  quick?:boolean; photo: Pick<Media, 'name' | 'assetId'>; original: Layer; reset: () => void; restored?: OpenProject;
}) {
  const {history, edit:update, view:select, undo, redo, endGroup, canUndo, canRedo}=usePictureSession<LayerFrame>({
    ...(restored?.scene ?? {layers:[original],id:original.id,back:'none'}),
    tool:restored ? 'move' : 'box',marks:[],size:60,brush:'eraser',matte:false,what:quick ? 'quick':'exact',
  },restored?.history,20);
  const scene=history.present;
  const {marks,tool,size,brush,matte,what,keyboard=false}=scene;
  const [zoom,setZoom]=useState(restored?.zoom ?? fitPicture);
  const [draftId,setDraftId]=useState(restored?.draftId);
  const [copy,setCopy]=useState<LayerProject>();
  const [busy,setBusy]=useState<{at?:number;words:string}>();
  const controller=useRef<AbortController|null>(null);
  const [stoppable,setStoppable]=useState(false);
  useEffect(()=>()=>controller.current?.abort(),[]);
  usePictureShortcuts(undo,redo,!!busy || !!copy);
  const setTool=(next:Tool)=>select({tool:next});
  const { layers, id, back } = scene; const { width, height } = original.image;
  const base = layers.find((l) => l.id === original.id)!; const current = layers.find((l) => l.id === id)!;
  const tone=current.tone ?? neutral;
  const selecting = tool === 'box' || tool === 'brush';
  const masking = tool === 'mask';
  const view = masking ? current.image : original.image;
  const replace = (l: Layer) => layers.map((x) => x.id === l.id ? l : x);
  const change = (patch: Partial<Layer>, group?:string) => update({ layers: replace({ ...current, ...patch }) },group);
  const pick = (id: string) => select({id,tool:'move'});
  const mark = (points: Point[]): Mark => ({ tool: tool === 'box' ? 'box' : 'brush', points, colour: '#d1fe17', size });
  const stroke = (points: Point[]) => [...current.mask ?? [], { tool: brush, points, colour: '#ffffff', size }];
  const addText = () => {
    const lettering = typeset({ words: 'Title', colour: '#ffffff' }, width, height);
    const caption = { ...layer(lettering.image, 'Text', width / 2, height / 2), ...lettering };
    update({ layers: [caption, ...layers], id: caption.id,tool:'move' });
  };
  const duplicate = () => {
    const shift = Math.round(Math.min(width, height) / 25);
    const copy = { ...current, id: newId('layer'), name: `${current.name.slice(0, 75)} copy`, x: current.x + shift, y: current.y + shift };
    update({ layers: layers.flatMap(l => l === current ? [copy, l] : [l]), id: copy.id, tool: 'move' });
  };
  const turnBy = (degrees: number) => change({ angle: wrapAngle((current.angle ?? 0) + degrees) });
  const commit = (points: Point[]) => {
    if (busy) return;
    if (masking) { if (points.length) change({ mask: stroke(points) }); }
    else if (selecting) {
      if (tool === 'box' && !hasExtent(tool, points)) { toast('Drag a box around the object.'); return; }
      update({marks:[...marks,mark(points)]});
    } else if (current.visible && points.length > 1) change(transform(current, tool, points, width, height));
  };
  const render = (g: CanvasRenderingContext2D, path: Point[]) => {
    if (masking) {
      g.drawImage(masked(path.length ? { ...current, mask: stroke(path) } : current, matte), 0, 0);
    } else if (selecting) {
      g.drawImage(colourLayer(base.image,base.tone), 0, 0); g.globalAlpha = 0.5;
      paint(g, path.length ? [...marks, mark(path)] : marks, true); g.globalAlpha = 1;
    } else {
      if (back !== 'none') { g.fillStyle = back; g.fillRect(0, 0, width, height); }
      const l = transform(current, tool, path, width, height); composite(g, replace(l));
      if (l.visible && layers.length > 1) {
        const [first, ...rest] = corners(l); g.save(); g.strokeStyle = '#d1fe17'; g.lineWidth = Math.max(1, width / 600);
        g.setLineDash([g.lineWidth * 4, g.lineWidth * 3]); 
        g.beginPath(); g.moveTo(first!.x, first!.y); for (const p of rest) g.lineTo(p.x, p.y); g.closePath(); g.stroke(); g.restore();
      }
    }
  };
  const work = async (job: () => Promise<void>, words='Preparing file…') => {
    if (busy) return;
    setBusy({words});
    try { await job(); }
    catch (e) { toast((e as Error).message, { bad: true }); }
    finally { setBusy(undefined); }
  };
  const saveDraft = () => void work(async()=>{
    const data=await packHistory(history);
    const id=await savePictureDraft<LayersDraft>('layers',draftId,photo.name,{
      ...data,name:photo.name,assetId:photo.assetId,base:original.id,zoom
    });
    setDraftId(id);
    toast('Draft saved in this browser.');
  },'Saving layers and history…');
  const addPicture = (file:Media) => void work(async()=>{
    try {
      const image=await readImage(file.blob);
      const item=layer(image,file.name.slice(0,80),width/2,height/2);
      item.scale=Math.max(.05,Math.min(1,width/image.width,height/image.height));
      update({layers:[item,...layers],id:item.id,tool:'move'});
    } finally {URL.revokeObjectURL(file.url);}
  },'Adding picture…');
  const separate = (mode: 'lift' | 'erase' | 'subject') => void work(async () => {
    const active = new AbortController();
    controller.current=active;
    setStoppable(true);
    try {
      const tell=(at:number,words:string)=>{if(!active.signal.aborted)setBusy({at,words});};
      const { object, background, fallback } = await extract(base, marks, mode, what, tell,active.signal);
      active.signal.throwIfAborted();
      if (fallback) toast('The high-resolution fill failed. Used a lighter texture fill.');
      const next = replace(background);
      if (object) { object.name = `Object ${layers.length}`; next.unshift(object); }
      setStoppable(false);
      setBusy({words:'Saving to Library…'});
      update({ layers: next, id: object?.id ?? base.id,tool:'move',marks:[] });
      const name = object ? 'Cut out' : 'Erase';
      await addCreation(await png(masked(object ?? background)), { kind: 'image', prompt: `${name} from ${photo.name}`, from: 'layers', modelName: object && what==='quick' ? 'U²-NetP' : name, sourceIds: sourceIds(photo.assetId) });
    } catch(e) {
      if (!active.signal.aborted) throw e;
      toast('Stopped. Your selection is unchanged.');
    } finally {
      controller.current=null;
      setStoppable(false);
    }
  },'Preparing selection…');
  const download = (format: Format) => void work(async () => {
    const all = [...layers];
    if (back !== 'none') {
      const g = surface(width, height); g.fillStyle = back; g.fillRect(0, 0, width, height);
      all.push(layer(g.canvas, 'Colour', width / 2, height / 2));
    }
    const output = await exportLayers(all, width, height, format, { scene, base: original.id });
    save(output, `layers.${format}`);
    if (format === 'png') await addCreation(output, { kind: 'image', prompt: `Layers from ${photo.name}`, from: 'layers', modelName: 'Visible layers', sourceIds: sourceIds(photo.assetId) });
  });
  function editCopy() {
    setCopy({name:photo.name,assetId:photo.assetId,stack:()=>{
      const all=[...layers];
      if (back!=='none') {
        const g=surface(width,height);
        g.fillStyle=back;
        g.fillRect(0,0,width,height);
        all.push(layer(g.canvas,'Background',width/2,height/2));
      }
      return {
        width,height,selected:all.indexOf(current),
        layers:all.map(item=>{
          const image=colourLayer(item.image,item.tone), turn=turned(item);
          // The layer editor places upright pictures, so turn the pixels and the mask before handing them over.
          const mask=turn && item.mask?.length ? upright(item,masked({...item,image:opaque(item.image),tone:undefined})) : item.mask;
          return {...frame(item),name:item.name,visible:item.visible,opacity:item.opacity,mask,image:turn ? upright(item,image) : image};
        }),
      };
    }});
  }
  const hint = masking ? 'Paint on this layer alone. Black hides pixels in the mask. White shows them.' : selecting ? 'Select one object on the base picture. Other layers are out of view.' : !current.visible ? 'Show this layer to move, scale or turn it.' : tool === 'move' ? 'Drag to move the selected layer.' : tool === 'turn' ? 'Drag around the selected layer to turn it. It settles at every 45°.' : 'Drag right or up to enlarge the selected layer.';
  return <div className="page layers" onBlur={endGroup} onPointerUp={endGroup} onPointerCancel={endGroup}>
    <section className="layers-stage stack">
      <div className="row wrap">{tools.map(([t, label, Icon]) => <Button key={t} size="small" aria-pressed={tool === t} tone={tool === t ? 'lime' : 'soft'} disabled={!!busy} onClick={() => setTool(t)}><Icon size={15} />{label}</Button>)}</div>
      <p className="small dim">{hint}</p>
      <div className="layers-mat">
        <PictureView ratio={view.width/view.height} view={zoom} onView={setZoom} disabled={!!busy}>
        <div className="paint-frame checker" style={{width:'100%',height:'100%',cursor: selecting || masking ? 'crosshair' : tool === 'move' ? 'move' : tool === 'turn' ? 'grab' : 'nesw-resize' }}>
        {(selecting || masking) && !keyboard ?
          <Suspense fallback={<p role="status">Opening drawing tools…</p>}>
            <DrawingSurface key={tool + id} width={view.width} height={view.height} zoom={zoom.zoom}
              tool={tool} disabled={!!busy} render={render} commit={commit} undo={undo} redo={redo}/>
          </Suspense> :
          <Surface key={tool + id} width={view.width} height={view.height} label={tool} trail={tool === 'brush' || masking} disabled={!!busy || !selecting && !masking && !current.visible} render={render} commit={commit} />}
        </div>
        </PictureView>
        {busy && <div className="layers-progress" role="status">
          <p>{busy.words}</p>
          {busy.at!==undefined && <progress value={busy.at} max={1} aria-label={busy.words}/>}
          {stoppable && <Button onClick={()=>controller.current?.abort()}>Stop</Button>}
        </div>}
      </div>
      <div className="row wrap">
        {(selecting || masking) && <Button size="small" disabled={!!busy} aria-pressed={keyboard}
          onClick={()=>select({keyboard:!keyboard})}>Draw with keys</Button>}
        {(keyboard || !(selecting || masking)) && <p className="small faint">{surfaceHelp}</p>}
      </div>
      <div className="stack" inert={!!busy}>
      {(tool === 'brush' || masking) && <Range label="Brush size" min={4} max={300} value={size} onChange={size=>select({size})} />}
      {masking && <>
        <Segments label="Mask brush" value={brush} onChange={brush=>select({brush})} options={[[ 'eraser', 'Hide pixels' ], [ 'brush', 'Restore pixels' ]]} />
        <div className="row wrap">
          <Button size="small" aria-pressed={matte} onClick={() => select({matte:!matte})}>{matte ? 'View picture' : 'View mask'}</Button>
          <Button size="small" disabled={!current.mask?.length} onClick={() => change({ mask: [] })}>Clear mask</Button>
          <Button size="small" tone="lime" onClick={() => pick(id)}>Done masking</Button>
        </div>
      </>}
      {selecting && <div className="row wrap"><Button disabled={!!busy || !marks.length} onClick={() => update({marks:marks.slice(0,-1)})}><Undo2 size={15} />Remove last mark</Button><Button disabled={!!busy || !marks.length} onClick={() => update({marks:[]})}>Clear</Button></div>}
      </div>
    </section>
    <fieldset className="panel stack" disabled={!!busy}>
      <div className="row between wrap">
        <h1 className="display">Layers</h1>
        <Button size="small" disabled={!canUndo} onClick={undo}><Undo2 size={15} />Undo</Button>
        <Button size="small" disabled={!canRedo} onClick={redo}><Redo2 size={15} />Redo</Button>
      </div>
      <div className="row wrap">
        <Button size="small" onClick={saveDraft}>Save draft</Button>
        <MediaButton label="Add picture layer" accept="image" onPick={([file])=>{if(file)addPicture(file);}}>Add picture layer</MediaButton>
      </div>
      <Button onClick={editCopy}>Edit a copy in the layer editor</Button>
      <small className="dim">Keep each layer and mask. Text and colour changes become pixels in the copy. Save the original here to keep those settings.</small>
      {selecting ? <>
        <Segments label="Subject" value={what} options={[['quick', 'Quick'], ['any', 'Anything'], ['person', 'Person'], ['exact', 'Exact area']]} onChange={what=>select({what})} />
        <p className="small dim">{what === 'quick' ? 'U²-NetP finds the main subject. First use needs up to 5 MB. Runs on the CPU.' : what === 'exact' ? 'Keep the exact shape you draw. Fill with nearby texture. No downloads.' : <>Find edges inside your selection. First use downloads about {what === 'any' ? '100–192' : '7'} MB for cut-out, plus the runtime. Erasing uses nearby texture without a download.</>} Your picture stays here.</p>
        <Button tone="lime" disabled={!marks.length} onClick={() => separate('lift')}><Scissors size={15} />Lift object and fill hole</Button>
        <Button disabled={!marks.length} onClick={() => separate('erase')}><Eraser size={15} />Erase selection</Button>
        {what !== 'exact' && !marks.length && <><Button tone="line" onClick={() => separate('subject')}>Cut out the whole subject</Button>
        <small className="faint">Whole subject hides the base and leaves it intact.</small></>}
      </> : <Button tone="lime" onClick={() => setTool('box')}><Scissors size={15} />{marks.length ? 'Resume selection' : 'Select another object'}</Button>}
      <div className="layer-list">{layers.map((l, i) => <div className="row" key={l.id} data-selected={!selecting && l.id === id}>
        <IconButton label={`${l.visible ? 'Hide' : 'Show'} ${l.name}`} onClick={() => { update({ tool:'move',layers: replace({ ...l, visible: !l.visible }) }); }}>{l.visible ? <Eye size={16} /> : <EyeOff size={16} />}</IconButton>
        <Thumbnail item={l}/>
        <button type="button" className="grow cut" aria-pressed={!selecting && l.id === id} onClick={() => pick(l.id)}>{l.name || 'Unnamed'}</button>
        <IconButton label={`Raise ${l.name}`} disabled={i === 0} onClick={() => update({ layers: reorder(layers, i, -1) })}><ArrowUp size={15} /></IconButton>
        <IconButton label={`Lower ${l.name}`} disabled={i === layers.length - 1} onClick={() => update({ layers: reorder(layers, i, 1) })}><ArrowDown size={15} /></IconButton>
      </div>)}</div>
      {!selecting && <>
        <div className="row wrap">
          <Button size="small" onClick={addText}>Add text</Button>
          <Button size="small" onClick={duplicate}><Copy size={14} />Duplicate layer</Button>
          <Button size="small" aria-pressed={masking} onClick={() => setTool(masking ? 'move' : 'mask')}>Edit mask</Button>
          {current.id !== base.id && <Button size="small" onClick={() => { update({ layers: layers.filter(l => l !== current), id: base.id,tool:'move' }); }}>Remove layer</Button>}
        </div>
        {current.type && <>
          <Field label="Text"><input className="input" value={current.type.words} maxLength={80} onChange={e => change(typeset({ ...current.type!, words: e.target.value }, width, height),'words')} /></Field>
          <Field label="Text colour"><input type="color" value={current.type.colour} onChange={e => change(typeset({ ...current.type!, colour: e.target.value }, width, height),'colour')} /></Field>
        </>}
        <Field label="Layer name"><input className="input" value={current.name} maxLength={80} onChange={(e) => change({ name: e.target.value },'name')} /></Field>
        <Range label="Opacity" min={0} max={100} value={Math.round(current.opacity * 100)} show={`${Math.round(current.opacity * 100)}%`} onChange={(n) => change({ opacity: n / 100 },'opacity')} />
        <Range label="Scale" min={5} max={400} value={Math.round(current.scale * 100)} show={`${Math.round(current.scale * 100)}%`} onChange={(n) => change({ scale: n / 100 },'scale')} />
        <Range label="Turn" min={-180} max={180} value={Math.round(current.angle ?? 0)} show={`${Math.round(current.angle ?? 0)}°`} onChange={(angle) => change({ angle },'turn')} />
        <div className="row wrap" role="group" aria-label="Turn and flip">
          <IconButton label="Turn left 90°" onClick={() => turnBy(-90)}><RotateCcw size={16} /></IconButton>
          <IconButton label="Turn right 90°" onClick={() => turnBy(90)}><RotateCw size={16} /></IconButton>
          <IconButton label="Flip left to right" onClick={() => change(flip(current, 'flipX'))}><CaretsToAxisDashedVertical size={16} /></IconButton>
          <IconButton label="Flip top to bottom" onClick={() => change(flip(current, 'flipY'))}><CaretsToAxisDashedHorizontal size={16} /></IconButton>
        </div>
        {!current.type && current.visible && !masking && <details className="layer-colours">
          <summary>Light and colour</summary>
          <div className="stack">
            <Range label="Lightness" min={-100} max={100} value={tone.light} onChange={light=>change({tone:{...tone,light}},'light')}/>
            <Range label="Hue" min={-180} max={180} value={tone.hue} show={tone.hue+'°'} onChange={hue=>change({tone:{...tone,hue}},'hue')}/>
            <Range label="Saturation" min={-100} max={100} value={tone.saturation} onChange={saturation=>change({tone:{...tone,saturation}},'saturation')}/>
            <Button disabled={!current.tone} size="small" onClick={()=>change({tone:undefined})}>Reset light and colour</Button>
          </div>
        </details>}
        <Button size="small" onClick={() => change({ x: width / 2, y: height / 2, scale: 1 })}>Centre at original size</Button>
        <span className="label">Background colour</span><div className="swatches">{colours.map((c) => <button key={c} type="button" aria-label={c === 'none' ? 'No colour' : c} aria-pressed={back === c} className={c === 'none' ? 'checker' : ''} style={c === 'none' ? undefined : { background: c }} onClick={() => update({ back: c })} />)}</div>
      </>}
      {selecting ? <Button onClick={() => pick(id)}>View stack and export</Button> : <>
        <Button onClick={() => download('png')}><Download size={15} />Visible layers as one PNG</Button>
        <Button onClick={() => download('zip')}>Separate PNGs (.zip)</Button>
        <Button onClick={() => download('ora')}>Layered file (.ora)</Button>
        <small className="dim">Separate PNGs and OpenRaster include hidden layers. Save an OpenRaster file to reopen your text and masks here. It includes original pixels behind masks.</small>
      </>}
      <Button tone="plain" onClick={reset}>Use another picture</Button>
    </fieldset>
    {copy && <LayerEditor project={copy} close={()=>setCopy(undefined)}/>}
  </div>;
}
export default function Layers({ query,path }: PageProps) {
  const [photo, setPhoto] = useState<Media>(); const [original, setOriginal] = useState<Layer>();
  const [project, setProject] = useState<OpenProject>();
  const [layerProject, openEditor] = useState<LayerProject>();
  const [reading, setReading] = useState(false);
  const [problem, setProblem] = useState('');
  const picker = useRef<HTMLInputElement>(null);
  const open = async (file: File) => {
    setReading(true); setProblem('');
    try { setProject({ name: file.name, ...await readProject(file) }); }
    catch (error) { setProblem((error as Error).message); }
    finally { setReading(false); }
  };
  useEffect(() => {
    const id=query.get('use');
    if(!id)return;
    let active=true;
    setReading(true);
    void fromCreation(id).then(m=>{
      if(active && m?.kind==='image') setPhoto(m);
      else {
        if(m)URL.revokeObjectURL(m.url);
        if(active)toast('That picture is unavailable. Choose another picture.',{bad:true});
      }
    }).catch(e=>{if(active)toast(e.message,{bad:true});}).finally(()=>{if(active)setReading(false);});
    return ()=>{active=false;};
  }, [query]);
  useEffect(() => {
    if (!photo) return; let active = true;
    void readImage(photo.blob).then((image) => { if (active) setOriginal(layer(image, 'Base', image.width / 2, image.height / 2)); })
      .catch((e) => { if (active) { toast(e.message, { bad: true }); setPhoto(undefined); } });
    return () => { active = false; URL.revokeObjectURL(photo.url); };
  }, [photo]);
  if (project) return <Editor photo={project} original={project.original} restored={project} reset={() => setProject(undefined)} />;
  if (original && photo) return <Editor quick={path?.[0]==='subject'} photo={photo} original={original} reset={() => { setPhoto(undefined); setOriginal(undefined); }} />;
  const drafts=<PictureDrafts<LayersDraft> tool="layers" open={async (draft,draftId)=>{
    setProject({...await unpackHistory(draft),draftId});
    window.scrollTo(0,0);
  }}/>;
  if(path?.[0]==='subject')return <><SubjectLanding pick={setPhoto} opening={!!photo}/>{!photo && drafts}</>;
  return <div className="page center"><Fan names={['Singer portrait', 'Car at noon', 'Glass bottle product', 'Paper temple', 'Red jacket character']} /><h1 className="display page-title">Take it <span className="title-lime">apart</span></h1><p>Draw a box or paint over one object at a time. Lift it into a layer or erase it.</p>
    <div className="layers-ask stack">{photo || reading ? 'Opening picture…' : <>
      <MediaSlot accept="image" label="Add a picture" hint="Drop it here" value={undefined} onChange={setPhoto} />
      <Button onClick={() => picker.current?.click()}>Reopen studio file (.ora)</Button>
      {!layerProject && <LayerProjects open={openEditor}/>}
      {drafts}
      {problem && <p role="alert" className="small">{problem}</p>}
      <input ref={picker} hidden type="file" accept=".ora" aria-label="Studio layers" onChange={e => { const file = e.target.files?.[0]; if (file) void open(file); e.target.value = ''; }} />
    </>}</div>
    {layerProject && <LayerEditor project={layerProject} close={()=>openEditor(undefined)}/>}
  </div>;
}
