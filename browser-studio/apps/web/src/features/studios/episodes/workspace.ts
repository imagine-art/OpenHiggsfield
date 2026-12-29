import { useEffect, useRef, useState } from 'react';
import { usePictureHistory, type PictureHistory } from '../../../kit/picture-history.ts';
import { loadSeriesHistory, saveSeries, type Series } from './plan.ts';

export function useWorkspace(key:string,initial:Series) {
  const [history,actions]=usePictureHistory(initial,{useCheckpoints:true,limit:40});
  const [open,setOpen]=useState(false);
  const [warning,warn]=useState('');
  const [saved,mark]=useState<PictureHistory<Series>>();
  const revision=useRef(0);
  const requested=useRef<PictureHistory<Series>>(undefined);
  const group=useRef<string>(undefined);
  const persist=async()=>{
    if(!open)return false;
    const current=++revision.current;
    requested.current=history;
    mark(undefined);
    try{
      await saveSeries(key,history);
      if(revision.current!==current)return false;
      mark(history);warn('');
      return true;
    }catch{
      if(revision.current===current)warn('Changes could not be saved. Free browser storage and save again before leaving.');
      return false;
    }
  };
  useEffect(()=>{
    let here=true;
    void loadSeriesHistory(key).then(saved=>{
      if(!here)return;
      if(saved)actions.reset(saved.present,saved);
      requested.current=saved;
      mark(saved);
      setOpen(true);
    }).catch(()=>{if(here)warn('Could not open your episodes. Check browser storage and reload.');});
    return ()=>{here=false;};
  },[key]);
  // An immediate undo must queue a write even if the preceding save is still in flight.
  useEffect(()=>{if(open&&requested.current!==history)void persist();},[history,open]);
  const separate=()=>{group.current=undefined;};
  const commit=(now:Series,field?:string)=>{
    actions.set(now,field===undefined||group.current!==field);
    group.current=field;
  };
  const select=(now:Series)=>{separate();actions.replace(now);};
  const step=(redo:boolean)=>{separate();if(redo)actions.redo();else actions.undo();};
  return {history:open?history:undefined,commit,step,select,separate,persist,warning,saved:saved===history};
}
