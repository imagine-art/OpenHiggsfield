import { createStore } from 'idb-keyval';
import { sharedDraft } from '../../../kit/shared-draft.ts';
import { move } from '../series/script.ts';

export { move };
export type Reading = 'ltr' | 'rtl';
export type Layout = 'grid' | 'opening' | 'strip';
export interface Panel {
  id: string; scene: string; image?: { blob: Blob; name:string }; caption: string;
  speech: string; speaker: string; x: number; y: number; zoom: number; pan: number; tilt: number;
}
export interface Page { id: string; layout: Layout; panels: Panel[] }
export interface Chapter { id: string; title: string; outline: string; pages: Page[] }
export interface Book { title: string; direction: Reading; chapters: Chapter[] }
export interface Box {x:number;y:number;width:number;height:number}
export const paper = { width:1200,height:1680 };
export const margin = 44, gutter = 20;
const id = () => crypto.randomUUID();
export const panel = (scene='City street',caption='',speech='',speaker=''):Panel => ({
  id:id(), scene, caption, speech, speaker, x:18,y:15,zoom:100,pan:50,tilt:50,
});
export const page = (panels=[panel()]):Page => ({ id:id(),layout:'opening',panels });
export const chapter = (title='New chapter',pages=[page()]):Chapter => ({ id:id(),title,outline:'',pages });
export const begin = ():Book => ({
  title:'The last tram',direction:'ltr',chapters:[chapter('Night line',[page([
    panel('Neon street','The city went quiet just before dawn.'),
    panel('An old car','', 'No timetable?','Uma'),
    panel('Train tunnel','', 'Only one stop left.','Ari'),
  ])])],
});

/** The array is the reading order. Changing direction mirrors the panel slots,
 * never the artwork, captions or the sequence in the scrolling version. */
export function slots({layout,panels}:Page, direction:Reading):Box[] {
  const rows:number[] = [];
  let n=panels.length;
  if (layout==='opening' && n>0) { rows.push(1); n--; }
  while(n>0) {
    const count = layout==='strip' ? 1 : Math.min(2,n);
    rows.push(count); n-=count;
  }
  const out:Box[]=[];
  const h = (paper.height-2*margin-gutter*(rows.length-1))/rows.length;
  for (const [i,count] of rows.entries()) {
    const w = (paper.width-2*margin-gutter*(count-1))/count;
    const y = Math.round(margin+i*(h+gutter));
    for (let j=0;j<count;j++) {
      const col = direction==='ltr'?j:count-1-j;
      out.push({x:margin+col*(w+gutter),y,width:w,height:Math.round(margin+(i+1)*(h+gutter))-gutter-y});
    }
  }
  return out;
}

export function replace<T>(array:T[], index:number, patch:Partial<T>):T[] {
  return array.with(index,{...array[index]!,...patch});
}
export const pagesIn = (book:Book) => book.chapters.flatMap((chapter,c) =>
  chapter.pages.map((page,p)=>({chapter,page,number:p+1,filename:'ch'+String(c+1).padStart(3,'0')+'-p'+String(p+1).padStart(3,'0')+'.png'})));

let storage:ReturnType<typeof createStore>|undefined;
const store=()=>storage??=createStore('openhiggsfield-comics','books');
export const bookDraft = ()=>sharedDraft<Book>(store,'openhiggsfield-comics','draft');
