/** Adapted from https://github.com/homerchen19/use-undo/blob/8f5990957d54cb79e1c0a5192a034467723a6be2/index.ts
 * MIT, Copyright (c) 2018-present Homer Chen. See licenses/use-undo.txt.
 * The studio caps retained frames, restores saved sessions, and keeps transient
 * selection changes separate from content edits, preserving the redo stack.
 */
import { useCallback, useReducer, useRef } from 'react';

export interface PictureHistory<T> { past: T[]; present: T; future: T[] }
interface Options<T> { limit?: number; history?: PictureHistory<T>; useCheckpoints?: boolean }
type Action<T> =
  | {type: 'UNDO'} | {type: 'REDO'}
  | {type: 'SET'; newPresent: T; checkpoint: boolean}
  | {type: 'REPLACE'; newPresent: T}
  | {type: 'CHANGE'; next: (now:T)=>T; record: boolean}
  | {type: 'RESET'; history: PictureHistory<T>};

function initial<T>(value:T): PictureHistory<T> { return {past:[], present:value, future:[]}; }

export function usePictureHistory<T>(initialPresent:T, { limit=40, history, useCheckpoints=false }: Options<T>={}) {
  const reducer = (state:PictureHistory<T>, action:Action<T>):PictureHistory<T> => {
    const {past,present,future} = state;
    switch (action.type) {
      case 'UNDO': {
        if (!past.length) return state;
        return {past:past.slice(0,-1), present:past.at(-1)!, future:[present,...future]};
      }
      case 'REDO': {
        if (!future.length) return state;
        return {past:[...past,present], present:future[0]!, future:future.slice(1)};
      }
      case 'SET': {
        if (action.newPresent === present) return state;
        const previous = action.checkpoint ? [...past,present].slice(-Math.max(1,limit)) : past;
        return {past:previous, present:action.newPresent, future:[]};
      }
      case 'REPLACE': return {...state,present:action.newPresent};
      case 'CHANGE': {
        const newPresent = action.next(present);
        return reducer(state,action.record ? {type:'SET',newPresent,checkpoint:true} : {type:'REPLACE',newPresent});
      }
      case 'RESET': return action.history;
    }
  };
  const [state,dispatch] = useReducer(reducer, history ?? initial(initialPresent));
  const undo = useCallback(() => dispatch({type:'UNDO'}), []);
  const redo = useCallback(() => dispatch({type:'REDO'}), []);
  const set = useCallback((newPresent:T, checkpoint=false) => {
    dispatch({type:'SET', newPresent, checkpoint:!useCheckpoints || checkpoint});
  }, [useCheckpoints]);
  const replace = useCallback((newPresent:T) => dispatch({type:'REPLACE',newPresent}), []);
  /** Changes the document as it is by then, for work that ends later. */
  const change = useCallback((next:(now:T)=>T, record=true) => dispatch({type:'CHANGE',next,record}), []);
  const reset = useCallback((newPresent:T, saved?:PictureHistory<T>) => {
    dispatch({type:'RESET',history:saved ?? initial(newPresent)});
  }, []);
  return [state, {set,replace,change,undo,redo,reset,canUndo:state.past.length>0,canRedo:state.future.length>0}] as const;
}

/** One undo per drag or typing session. Tool and selection changes stay
 * in the saved session without discarding a content edit that can be redone. */
export function usePictureSession<T extends object>(value:T, saved?:PictureHistory<T>,limit=24) {
  const [history,actions]=usePictureHistory(value,{history:saved,limit,useCheckpoints:true});
  const group=useRef<string|undefined>(undefined);
  const endGroup=useCallback(()=>{group.current=undefined;},[]);
  const undo=useCallback(()=>{endGroup();actions.undo();},[endGroup,actions.undo]);
  const redo=useCallback(()=>{endGroup();actions.redo();},[endGroup,actions.redo]);
  const edit=(changes:Partial<T>, key?:string)=>{
    actions.set({...history.present,...changes},!key || group.current!==key);
    group.current=key;
  };
  const view=(changes:Partial<T>)=>{
    endGroup();
    actions.replace({...history.present,...changes});
  };
  return {history, edit, view, undo, redo, endGroup, canUndo:actions.canUndo, canRedo:actions.canRedo};
}
