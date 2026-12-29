// Own-key alternatives. Resolve the installed API schema before any upload.
// https://fal.ai/models/fal-ai/qwen-image-edit-plus/api
// https://fal.ai/models/lightricks/ltx-2.5/reframe/api
import type { GenerateRequest, ModelSpec } from '@openhiggsfield/contracts';
import { providerById } from '@openhiggsfield/providers';
import { asset } from '@openhiggsfield/studio-core';
import { contextOf, isOn, run } from './studio.ts';

type Report = (note: string) => void;
async function cloudSpec(video: boolean, signal: AbortSignal) {
  if (!isOn('fal')) throw Error('Connect your fal key in Sources before using cloud editing.');
  const spec: ModelSpec = {provider:'fal', output:video?'video':'image', promptRequired:!video, extras:[], slots:{},
    id:video?'lightricks/ltx-2.5/reframe':'fal-ai/qwen-image-edit-plus', name:video?'LTX 2.5 Reframe':'Qwen Image Edit Plus',
    maker:video?'Lightricks':'Qwen', about:'',partial:true};
  const current = await providerById('fal')!.describe!(spec, {...contextOf('fal'),signal});
  signal.throwIfAborted();
  return current;
}
async function send(request: GenerateRequest, signal: AbortSignal, onStatus: Report) {
  const record = await run(request,'edge-source',{signal,onStatus});
  signal.throwIfAborted();
  if (!record) throw Error('Nothing was sent. Your original is unchanged.');
  if (record.status !== 'done') throw Error(record.error || 'Check the job in Library and retry.');
  const blob = await asset(record.assetId);
  if (!blob || record.kind !== request.model.output) throw Error('The model returned no usable file. Check Library.');
  return blob;
}
export async function cloudImage(image: Blob, mask: Blob, instruction: string, signal: AbortSignal, report: Report) {
  const model = await cloudSpec(false, signal);
  if (!model.promptKey || model.slots.references?.key !== 'image_urls' || model.slots.references.max < 2)
    throw Error('The image service has changed. Try an editing model on your computer.');
  return send({ model, references:[{blob:image,name:'source.png'},{blob:mask,name:'selection.png'}],
    prompt:'Edit the first picture only where the second picture is white. Keep the composition and surrounding detail. '+instruction },signal,report);
}
export async function cloudClip(video: Blob, aspect: string, signal: AbortSignal, report: Report) {
  const model = await cloudSpec(true,signal);
  if (!model.aspect?.values.includes(aspect) || model.slots.video?.key !== 'video_url' || !model.resolution?.values.includes('720p'))
    throw Error('Choose a square, 4:5, 9:16 or 16:9 shape for this video service.');
  return send({ model, video:{blob:video,name:'clip.mp4'}, prompt:'', aspect, resolution:'720p' },signal,report);
}
