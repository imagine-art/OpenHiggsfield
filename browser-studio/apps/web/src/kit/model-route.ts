import type { ModelSpec } from '@openhiggsfield/contracts';
import { to } from './router.ts';

/** The search result and the sound editor must use the same model grouping. */
export function audioTab(model: ModelSpec) {
  if (model.slots.audio && !model.promptRequired) return 'change';
  const name = model.id + ' ' + model.name;
  if (/music|song/i.test(name)) return 'music';
  if (/sound|sfx|effect/i.test(name)) return 'sound';
  return 'speech';
}

/** Select the workspace that exposes the model's required input slots. */
export function modelRoute(model: ModelSpec) {
  if (model.output === 'audio') {
    const tab = audioTab(model);
    return to(tab === 'speech' ? 'audio' : 'audio/' + tab, {
      model: model.provider === 'browser-voice' ? model.id : model.provider + '/' + model.id,
      mode: tab === 'sound' ? 'generate' : undefined,
    });
  }
  if (model.provider === 'comfyui' && model.id === 'lip-sync') return '#/video/lip-sync';
  if (model.provider === 'comfyui' && model.id === 'upscale')
    return to('upscale', { kind:model.output, model:model.provider+'/'+model.id });
  const page = model.output === 'video' && model.slots.video?.required ?
    (model.slots.references || model.slots.start ? 'video/recreate' : 'video/edit') :
    'ai/' + model.output;
  return to(page, { model: model.provider + '/' + model.id,
    ...(model.provider === 'device' && { aspect: model.aspect?.initial, duration: model.duration?.initial }) });
}
