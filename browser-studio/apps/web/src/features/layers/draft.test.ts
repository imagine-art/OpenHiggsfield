import { expect,it,vi } from 'vitest';
import { packHistory, unpackHistory, type LayerFrame } from './draft.ts';
import { layer } from './stack.ts';

vi.mock('../../kit/paint.ts',()=>({png:vi.fn(async (c:HTMLCanvasElement)=>new Blob([String(c.width)]))}));
vi.mock('./stack.ts',async importOriginal=>({
  ...await importOriginal<typeof import('./stack.ts')>(),
  readImage:async (blob:Blob)=>({width:Number(await blob.text())}),
}));
it('saves shared pixels once, retaining masking state and an undone layer',async()=>{
  const source=layer({width:800} as HTMLCanvasElement,'Base');
  const text=layer({width:480} as HTMLCanvasElement,'Label');
  const frame:LayerFrame={
    layers:[source],id:source.id,back:'none',tool:'mask',marks:[],size:95,brush:'eraser',matte:true,what:'exact',
  };
  const mark={tool:'box' as const,colour:'#ffffff',points:[{x:.1,y:.1},{x:.7,y:.9}],size:80};
  const packed=await packHistory({
    past:[frame],present:{...frame,marks:[mark]},future:[{...frame,layers:[text,source],id:text.id}],
  });
  expect(packed.images.length).toBe(2);
  const draft=await unpackHistory({...packed,name:'desk',base:source.id,zoom:{zoom:2,x:.1,y:.6}});
  expect(draft.scene.marks).toEqual([mark]);
  expect(draft.history.past[0]!.matte).toBe(true);
  expect(draft.history.future[0]!.layers[0]!.image.width).toBe(480);
  expect(draft.history.future[0]!.layers[1]!.image).toBe(draft.original.image);
});
