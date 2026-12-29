import type { ModelSpec } from '@openhiggsfield/contracts';
import { asset } from '@openhiggsfield/studio-core';
import { run } from '../../kit/studio.ts';

/** The regular studio queue handles approval, source setup, cancellation and
 * recovery. Only offer editing models accepting both a photo and a guide. */
export const acceptsGuide = (model:ModelSpec) => (
  (model.provider==='imagineart' || model.provider==='openrouter') &&
  model.output==='image' && !model.partial && (model.slots.references?.max ?? 0)>=2 &&
  /edit/i.test(model.id) && !model.slots.start?.required
);
export async function connectedEdit(model:ModelSpec, prompt:string, source:Blob, mask:Blob,
  signal:AbortSignal, onStatus:(text:string)=>void, assetId?:string, resolution?:string) {
  signal.throwIfAborted();
  if (!acceptsGuide(model)) throw Error('Choose an editing model that can receive a picture and a guide.');
  const result=await run({
    model, prompt:'Edit the first picture only inside the white area of the second picture. Preserve the original framing. '+prompt.trim(),
    ...(resolution && {resolution}),
    references:[{blob:source,name:'photo.png',assetId},{blob:mask,name:'selection.png'}],
  },'image-editing/source',{signal,onStatus});
  signal.throwIfAborted();
  if (!result) throw Error('The edit was not sent. Check the model and your connection.');
  if (result.status!=='done') throw Error(result.error || 'Check the job in Library before sending another request.');
  const file=await asset(result.assetId);
  if (!file || result.kind!=='image') throw Error('The edit could not be opened. Check the result in Library.');
  return file;
}
