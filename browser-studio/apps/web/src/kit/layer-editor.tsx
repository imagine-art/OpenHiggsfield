import { addCreation, sourceIds, type Mark } from '@openhiggsfield/studio-core';
import { Button } from '@openhiggsfield/ui';
import { Download, Layers, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { MediaButton } from './media-pick.tsx';
import { fileName, save } from './media.ts';
import { paint, surface } from './paint.ts';
import { PictureDrafts, savePictureDraft } from './picture-drafts.tsx';
import './layer-editor.css';
import { letter } from './shortcut.ts';

type Rect = { x:number; y:number; width:number; height:number };
type SelectionMask = Rect & {data:Uint8Array};
type View = { x:number; y:number; zoom:number; tool:string; selection:SelectionMask|null };
type Draft = {name:string; assetId?:string; blob:Blob; view:View};
type Plane = Rect & {
  image:HTMLCanvasElement; mask?:Mark[]|HTMLCanvasElement; name:string; opacity:number; visible:boolean;
};
type Stack = {width:number; height:number; selected:number; layers:Plane[]};
export type LayerProject = { name:string; assetId?:string } & (
  | { blob:Blob; view?:View; draftId?:string }
  | { stack:()=>Stack }
);

// The upstream embed API owns the document and rendering. Its public window
// objects also expose view state that isn't part of a portable project file.
interface EditorFrame {
  miniPaint: {
    ready: Promise<void>;
    open(source:Blob|object, options:{name:string}): Promise<void>;
    export(options:{type:'JSON'|'PNG'}): Promise<Blob>;
    on_save: null | (()=>Promise<void>);
  };
  DocumentFile: {
    file: {name:string}|null; saving:boolean;
    has_unsaved_changes():boolean;
    get_last_change():unknown;
    mark_saved(file:unknown, action:unknown):void;
  };
  Selection: { get_mask():SelectionMask|null; set_mask(mask:SelectionMask|null):void };
  AppConfig: { ZOOM:number; TOOL:{name:string}; background_tasks:number };
  State: {running_actions:number; queue:Promise<unknown>|null};
  Layers: { Base_gui: {
    finish_tool_changes():Promise<unknown>|null;
    GUI_tools:{activate_tool(tool:string):Promise<unknown>};
    GUI_preview:{
      zoom_auto(onlyShrink:boolean):void;
      get_visible_area():{x:number;y:number};
      move_view(x:number,y:number):void;
      zoom():Promise<void>;
    };
  }};
}

function pixels(canvas:HTMLCanvasElement) {
  const url=canvas.toDataURL('image/png');
  if (url==='data:,') throw Error('This layer is too large. Reduce its size and try again.');
  return url;
}

// OpenRaster projects use a top-first stack, local masks and fractional opacity.
// Copy their rendered colours and lettering while keeping the source project intact.
function migrate({width,height,layers,selected}:Stack) {
  const data = layers.map(({image,mask,width,height},i)=>{
    let alpha: string|undefined;
    if (mask instanceof HTMLCanvasElement) alpha=pixels(mask);
    else if (mask?.length) {
      if (width*height>32e6 || Math.max(width,height)>16384)
        throw Error('Reduce the scale of the masked layer before editing a copy.');
      const g=surface(width,height);
      g.fillStyle='#fff';
      g.fillRect(0,0,width,height);
      paint(g,mask);
      alpha=pixels(g.canvas);
    }
    return {id:i+1,data:pixels(image),mask:alpha};
  });
  return {
    info:{version:'5.0.1',width,height,layer_active:selected+1},
    layers:layers.map(({image,name,x,y,width,height,visible,opacity},i)=>({
      type:'image',id:i+1,order:layers.length-i,parent_id:0,name,visible,x,y,width,height,
      width_original:image.width,height_original:image.height,opacity:opacity*100,
    })),
    data,
  };
}

function viewport(editor:EditorFrame):View {
  const {x,y}=editor.Layers.Base_gui.GUI_preview.get_visible_area();
  return {x,y,zoom:editor.AppConfig.ZOOM,tool:editor.AppConfig.TOOL.name,selection:editor.Selection.get_mask()};
}

async function restore(editor:EditorFrame,view?:View) {
  const {GUI_preview,GUI_tools}=editor.Layers.Base_gui;
  if (!view) {
    GUI_preview.zoom_auto(true);
    return;
  }
  if (view.tool!==editor.AppConfig.TOOL.name) await GUI_tools.activate_tool(view.tool);
  editor.Selection.set_mask(view.selection);
  editor.AppConfig.ZOOM=view.zoom;
  await GUI_preview.zoom();
  GUI_preview.move_view(view.x,view.y);
}

export function LayerProjects({open}:{open:(project:LayerProject)=>void}) {
  const file=useRef<HTMLInputElement>(null);
  return <>
    <div className="row wrap layer-projects">
      <MediaButton label="Edit a photo with layers" className="btn btn-soft" accept="image" onPick={([photo])=>{
        if (!photo) return;
        URL.revokeObjectURL(photo.url);
        open({name:photo.name,blob:photo.blob,assetId:photo.assetId});
      }}><Layers size={16}/>Edit a photo with layers</MediaButton>
      <Button tone="line" onClick={()=>file.current?.click()}>Open project (.json or .psd)</Button>
      <input hidden type="file" aria-label="Layer project" accept=".json,.psd,.psb" ref={file} onChange={event=>{
        const blob=event.target.files?.[0];
        event.target.value='';
        if (blob) open({name:blob.name,blob});
      }}/>
    </div>
    <PictureDrafts<Draft> tool="photo-editor" open={(draft,draftId)=>open({...draft,draftId})}/>
  </>;
}

export function LayerEditor({project,close}:{project:LayerProject;close:()=>void}) {
  const dialog=useRef<HTMLDialogElement>(null);
  const frame=useRef<HTMLIFrameElement>(null);
  const editor=useRef<EditorFrame|null>(null);
  const draftFile=useRef<EditorFrame['DocumentFile']['file']>(null);
  const draftId=useRef('draftId' in project ? project.draftId : undefined);
  const [ready,setReady]=useState(false);
  const [busy,setBusy]=useState('Opening layers…');
  const [notice,setNotice]=useState('');
  const [error,setError]=useState('');
  const [format,setFormat]=useState<'PNG'|'JSON'>('PNG');
  const name=useRef<HTMLInputElement>(null);
  const title=()=>name.current?.value.trim() || 'Untitled picture';
  const initialName='draftId' in project ? project.name : project.name.replace(/\.(?:jpe?g|webp|png|gif|avif|ps[bd]|json)$/i,'');

  useEffect(()=>{
    const modal=dialog.current!;
    const overflow=document.body.style.overflow;
    document.body.style.overflow='hidden';
    modal.showModal();
    return ()=>{
      modal.close();
      document.body.style.overflow=overflow;
      if (editor.current) editor.current.miniPaint.on_save=null;
      editor.current=null;
    };
  },[]);
  useEffect(()=>{
    if (ready || error) return;
    const timer=setTimeout(()=>{
      if (!editor.current) {
        setBusy('');
        setError('The editor could not start. Close it and reload the studio to try again.');
      }
    },20_000);
    return ()=>clearTimeout(timer);
  },[ready,error]);

  async function saveDraft(app:EditorFrame) {
    const blob=await app.miniPaint.export({type:'JSON'});
    const {file}=app.DocumentFile;
    const changed=app.DocumentFile.get_last_change();
    const draft={name:title(),assetId:project.assetId,view:viewport(app),blob};
    // New and Open inside the editor can replace the document. Never
    // overwrite the draft we started from with a different file.
    const id=file===draftFile.current ? draftId.current : undefined;
    draftId.current=await savePictureDraft<Draft>('photo-editor',id,draft.name,draft);
    draftFile.current=file;
    if (file===app.DocumentFile.file) app.DocumentFile.mark_saved(file,changed);
    setNotice('Saved all layers in this browser.');
  }

  async function load() {
    const app=frame.current?.contentWindow as unknown as EditorFrame|undefined;
    try {
      if (!app?.miniPaint) throw Error();
      await app.miniPaint.ready;
      if (!frame.current) return;
      const source='stack' in project ? migrate(project.stack()) : project.blob;
      await app.miniPaint.open(source,{name:project.name});
      draftFile.current=app.DocumentFile.file;
      await restore(app,'view' in project ? project.view : undefined);
      if (!frame.current) return;
      app.miniPaint.on_save=async()=>{
        setError(''); setNotice(''); setBusy('Saving layers…');
        try { await saveDraft(app); }
        catch (e) { setError((e as Error).message); throw e; }
        finally { setBusy(''); }
      };
      editor.current=app;
      setError('');
      setReady(true);
    } catch(e) {
      setError(e instanceof Error && e.message || 'Could not open this picture. Try a different photo or a complete layer project.');
    } finally { setBusy(''); }
  }

  async function act(action:'draft'|'library'|'download') {
    const app=editor.current;
    if (!app || busy) return;
    if (frame.current?.contentDocument?.querySelector('#popups .popup')) {
      setError('Finish or cancel the open dialog first.');
      return;
    }
    if (app.AppConfig.background_tasks || app.DocumentFile.saving || app.State.running_actions || app.State.queue) {
      setError('Wait for the current edit to finish and try again.');
      return;
    }
    setError(''); setNotice('');
    setBusy(action==='draft'?'Saving layers…':'Preparing file…');
    try {
      if (action==='draft') return await saveDraft(app);
      const type=action==='library'?'PNG':format;
      const blob=await app.miniPaint.export({type});
      if (action==='library') {
        await addCreation(blob,{kind:'image',from:'image-editing',sourceIds:sourceIds(project.assetId),
          modelName:'Layer editor',prompt:title()});
        setNotice('Saved a PNG of the visible layers to Library.');
      } else {
        const filename=fileName(title(),'image/png');
        save(blob,type==='JSON'?filename.replace(/\.png$/,'.json'):filename);
      }
    } catch(e) {
      setError(e instanceof Error && e.message || 'This file could not be saved. Try downloading the layered project.');
    } finally { setBusy(''); }
  }

  async function finish() {
    const app=editor.current;
    if (app) {
      if (busy || app.DocumentFile.saving) return;
      await app.Layers.Base_gui.finish_tool_changes();
      if (app.DocumentFile.has_unsaved_changes() && !window.confirm('Close without saving the latest layer changes?')) return;
    }
    close();
  }

  return <dialog className="layer-editor" ref={dialog} aria-label="Layer editor"
    onCancel={event=>{event.preventDefault();void finish();}}
    onKeyDown={event=>{
      if ((event.ctrlKey || event.metaKey) && letter(event)==='s') {
        event.preventDefault();
        void act('draft');
      }
    }}>
    <header className="row wrap">
      <input className="input grow" aria-label="Project name" ref={name} defaultValue={initialName} maxLength={120} disabled={!!busy}/>
      <Button size="small" tone="lime" disabled={!ready || !!busy} onClick={()=>void act('draft')}>Save draft</Button>
      <Button size="small" disabled={!ready || !!busy} onClick={()=>void act('library')}>Save PNG to Library</Button>
      <select className="input" aria-label="Download format" value={format} onChange={event=>setFormat(event.target.value==='JSON'?'JSON':'PNG')}>
        <option value="PNG">Visible layers · PNG</option>
        <option value="JSON">Editable project · JSON</option>
      </select>
      <Button size="small" disabled={!ready || !!busy} onClick={()=>void act('download')}><Download size={15}/>Download</Button>
      <Button size="small" disabled={ready && !!busy} onClick={()=>void finish()}><X size={15}/>Close</Button>
    </header>
    <p role={error?'alert':'status'} className="small">
      {error || busy || notice || 'Paint, crop and arrange layers. Save a draft to keep editing in this browser.'}
    </p>
    <iframe title="Edit image layers" src="./vendor/minipaint/index.html" ref={frame} onLoad={()=>void load()}
      allow="camera; clipboard-read; clipboard-write; fullscreen" inert={!ready || !!busy}/>
  </dialog>;
}
