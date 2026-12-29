import { newId } from '@openhiggsfield/studio-core';
import { Button, toast } from '@openhiggsfield/ui';
import { createStore, delMany, get, getMany, keys, setMany } from 'idb-keyval';
import { useEffect, useState } from 'react';

type Tool = 'layers'|'retouch'|'upscale'|'photo-editor';
type Summary = {id:string; name:string; time:number};
const store = createStore('openhiggsfield-pictures','drafts');
const indexKey = (tool:Tool, id:string) => tool + ':' + id;

// Fetch only titles on the landing screen. The index and all image data are
// committed together so a full disk never leaves a half-written draft.
export async function savePictureDraft<T>(tool:Tool, id:string|undefined, name:string, data:T) {
  const summary:Summary = {id:id ?? newId('picture'),name,time:Date.now()};
  try {
    await setMany([[indexKey(tool,summary.id),summary], [summary.id,data]],store);
    return summary.id;
  } catch {
    throw Error('Could not save this draft. Free up browser storage or download your work.');
  }
}
export async function pictureDrafts(tool:Tool) {
  const ids = (await keys<string>(store)).filter(key => key.startsWith(tool+':'));
  const list = await getMany<Summary>(ids,store);
  return list.filter((item):item is Summary => !!item).sort((a,b)=>b.time-a.time);
}
export const readPictureDraft = <T,>(id:string) => get<T>(id,store);
export const deletePictureDraft = (tool:Tool, id:string) => delMany([indexKey(tool,id),id],store);

export function PictureDrafts<T>({tool,open,labelOlder=false}:{
  tool:Tool; open:(value:T,id:string)=>void|Promise<void>; labelOlder?:boolean;
}) {
  const [list,setList] = useState<Summary[]>([]);
  const [busy,setBusy] = useState(false);
  useEffect(() => {
    let active = true;
    void pictureDrafts(tool).then(rows => {
      if (active) setList(rows);
    }).catch(() => {
      if (active) toast('Cannot read your drafts. Allow local storage in this browser and reload.', {bad:true});
    });
    return () => {active=false;};
  },[tool]);
  async function reopen(item:Summary) {
    setBusy(true);
    try {
      const value = await readPictureDraft<T>(item.id);
      if (!value) throw Error('This draft was removed. Reload to see available drafts.');
      await open(value,item.id);
    } catch (e) {
      toast((e as Error).message || 'The draft could not be opened. Try another.',{bad:true});
    } finally {setBusy(false);}
  }
  async function remove(item:Summary) {
    if (!window.confirm('Delete the saved draft for '+item.name+' from this browser?')) return;
    setBusy(true);
    try {
      await deletePictureDraft(tool,item.id);
      setList(rows=>rows.filter(row=>row.id!==item.id));
    } catch {toast('Could not delete this draft. Reload and try again.', {bad:true});}
    finally {setBusy(false);}
  }
  if (!list.length) return null;
  return <section className="panel stack" style={{maxWidth:640, margin:'16px auto', textAlign:'start'}}>
    <h2>{tool === 'photo-editor' ? 'Layer editor drafts' : 'Saved in this browser'}</h2>
    {list.map((item,index) => {
      const when=new Date(item.time).toLocaleString();
      const description=item.name+' from '+when;
      return <div key={item.id} className="row wrap" role="group" aria-label={description}>
        <div className="grow cut" style={{flexBasis:160}}><strong>{item.name}</strong><br/><small>{when}</small></div>
        <Button size="small" disabled={busy} onClick={()=>void reopen(item)}
          aria-label={labelOlder && index>0 ? 'Reopen draft for '+description : undefined}>Reopen draft</Button>
        <Button size="small" tone="plain" disabled={busy} onClick={()=>void remove(item)}
          aria-label={labelOlder && index>0 ? 'Delete draft for '+description : undefined}>Delete draft</Button>
      </div>;
    })}
  </section>;
}

export function usePictureShortcuts(undo:()=>void, redo:()=>void, disabled=false) {
  useEffect(()=>{
    const press = (event:KeyboardEvent) => {
      if (disabled || event.defaultPrevented || event.altKey || !(event.metaKey || event.ctrlKey) ||
        (event.target instanceof Element && event.target.closest('input,textarea,select,[contenteditable=true],[role=dialog]'))) return;
      const key = event.key.toLowerCase();
      if (key !== 'z' && key !== 'y') return;
      event.preventDefault();
      if (key==='y' || event.shiftKey) redo(); else undo();
    };
    window.addEventListener('keydown',press);
    return ()=>window.removeEventListener('keydown',press);
  },[undo,redo,disabled]);
}
