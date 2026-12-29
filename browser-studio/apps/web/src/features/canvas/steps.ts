import type { FlowNode, ModelSpec } from '@openhiggsfield/contracts';
import { addCreation, asset, keep, type Value } from '@openhiggsfield/studio-core';
import { browserSpeech, providerById } from '@openhiggsfield/providers';
import { settle } from '../../kit/draft.ts';
import { cameraClip } from '../../kit/local.ts';
import { chat, describe, isOn, modelsOf, run } from '../../kit/studio.ts';

export const modelKey = (m: { provider: string; id: string }) => m.provider + '/' + m.id;

function acceptsInput(model: ModelSpec, hasPicture: boolean) {
  const { start, references, end, video, audio } = model.slots;
  if (end?.required || video?.required || audio?.required || (start?.required && references?.required)) return false;
  return hasPicture ? !!(references || start) : !references?.required && !start?.required;
}

/** Automatic selection stays local. Keep a saved provider explicit even after a wiring change. */
export function stepModels(node: FlowNode, hasPicture: boolean) {
  const models = node.type === 'image' || node.type === 'video'
    ? modelsOf(node.type).filter(m => m.partial || acceptsInput(m, hasPicture)) : [];
  const chosen = node.data.model ? models.find(m => modelKey(m) === node.data.model) :
    models.find(m => isOn(m.provider) && providerById(m.provider)?.local && !m.partial);
  return { models, chosen };
}

export const preferences = { aspect: '16:9', duration: '5', resolution: '' };
export const choiceKeys = ['aspect', 'duration', 'resolution'] as const;

/** One step may read only its incoming values and the settings on its own box. */
export async function work(node: FlowNode, inputs: Record<string, Value>, tell: (words: string) => void, signal: AbortSignal): Promise<Value | undefined> {
  const progress = (part: number, words: string) => {
    if (!signal.aborted) tell(part > 0 && part < 1 ? words + ' ' + Math.round(part * 100) + '%' : words);
  };
  const text = inputs.text?.port === 'text' ? inputs.text.text : '';
  const picture = inputs.image?.port === 'image' ? await asset(inputs.image.assetId) : undefined;
  const need = () => {
    if (!picture) throw Error('Connect a picture to this step.');
    return picture;
  };
  const image = async (blob: Blob): Promise<Value> => {
    signal.throwIfAborted();
    return { port: 'image', assetId: await keep(blob, node.type) };
  };
  signal.throwIfAborted();
  if (node.type === 'prompt') {
    if (!node.data.text?.trim()) throw Error('Enter the words you want to use.');
    return { port: 'text', text: node.data.text };
  }
  if (node.type === 'upload') {
    if (!node.data.assetId || !await asset(node.data.assetId)) throw Error('Add a picture to this step.');
    return { port: 'image', assetId: node.data.assetId };
  }
  if (node.type === 'note') return;
  if (node.type === 'write') {
    if (!text) throw Error('Connect a prompt to this step.');
    const reply = await chat([
      { role: 'system', content: 'Rewrite the text as one vivid prompt for an image or video model, at most 80 words. ' + (node.data.text ?? '') + ' Answer with the prompt only.' },
      { role: 'user', content: text }
    ], [], signal);
    return { port: 'text', text: reply.content.trim() };
  }
  if (node.type === 'cutout') return image(await (await import('@openhiggsfield/on-device')).cutOut(need(), { fine: node.data.what !== 'person', quick:node.data.what==='quick', onProgress: progress, signal }));
  if (node.type === 'enlarge') return image(await (await import('@openhiggsfield/on-device')).enlarge(need(), 2, progress, signal));
  if (node.type === 'camera') {
    const blob = await cameraClip(need(), { move: node.data.move ?? 'dolly-in', seconds: 4, quickDepth: node.data.depth === 'quick' }, progress, signal);
    return { port: 'video', assetId: await keep(blob, 'camera') };
  }
  if (node.type === 'speech') {
    if (!text) throw Error('Connect a script to Make speech.');
    const made = await run({
      model: browserSpeech, prompt: text, voice: node.data.voice ?? 'af_heart',
      extras: { speed: node.data.speed ?? '1' }
    }, 'canvas', { signal, onStatus: tell });
    if (!made?.assetId || made.status !== 'done') throw Error(made?.error ?? 'Check the script and voice, then retry.');
    return { port: 'audio', assetId: made.assetId };
  }
  if (node.type === 'level') {
    const speech = inputs.audio?.port === 'audio' && await asset(inputs.audio.assetId);
    if (!speech) throw Error('Connect the output of Make speech.');
    tell('Adjusting level and fades');
    const { levelSpeech } = await import('@openhiggsfield/on-device');
    const db = Number(node.data.peak ?? '-3');
    const adjusted = await levelSpeech(speech, db);
    signal.throwIfAborted();
    const made = await addCreation(adjusted, { kind: 'audio', from: 'canvas', modelName: 'Voice level', prompt: 'Voiceover at ' + db + ' dB' });
    return { port: 'audio', assetId: made.assetId! };
  }
  if (node.type !== 'image' && node.type !== 'video') throw Error('Choose a supported step.');
  const kind = node.type;
  if (inputs.image && !picture) throw Error('The picture is missing. Replace it or run the earlier step again.');
  const { chosen } = stepModels(node, !!picture);
  if (!chosen || !isOn(chosen.provider)) throw Error('Select a connected model that supports these inputs.');
  const model = chosen.partial ? await describe(chosen) : chosen;
  if (!acceptsInput(model, !!picture)) throw Error('Choose a model that supports these inputs.');
  signal.throwIfAborted();
  tell(model.name);
  const media = picture ? { blob: picture } : undefined;
  const made = await run({
    model, prompt: [text, node.data.text].filter(Boolean).join('\n'),
    ...Object.fromEntries(choiceKeys.filter(key => model[key]).map(key =>
      [key, settle(node.data[key] ?? preferences[key], model[key])])),
    ...(media ? (model.slots.start && !model.slots.references?.required ? { start: media } : { references: [media] }) : {})
  }, 'canvas', { signal, onStatus: tell });
  if (!made?.assetId || made.status !== 'done') throw Error(made?.error ?? 'Check the selected model and its inputs.');
  return { port: kind, assetId: made.assetId };
}
