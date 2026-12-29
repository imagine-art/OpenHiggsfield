import type { ModelSpec } from '@openhiggsfield/contracts';
import { deviceModels, inspectComputer, inspectDevice, inspectWorkflow, isTurbo, LOCAL_MODELS, turbo, wan, type Device } from '@openhiggsfield/providers';
import { sources } from '@openhiggsfield/studio-core';
import { launcher, localContext } from './launcher.ts';

export const goals = [
  { id: 'z-image', title: 'Make an image', tool: 'Image' },
  { id: 'video', title: 'Make a video', tool: 'Video' },
  { id: 'edit', title: 'Edit a picture', tool: 'Image' },
  { id: 'upscale', title: 'Enlarge a picture', tool: 'Image' },
  { id: 'cutout', title: 'Remove a background', tool: 'Image' },
  { id: 'lip-sync', title: 'Animate a portrait', tool: 'Lip sync' },
  { id: 'upscale-video', title: 'Enlarge a video', tool: 'Video' },
  { id: 'swap', title: 'Swap a character', tool: 'Recreate' },
  { id: 'effects', title: 'Animate a photo', tool: 'Video' },
  { id: 'wan-vace', title: 'Guide a video with pictures', tool: 'Video' },
  { id: 'wan-vace-edit', title: 'Change part of a clip', tool: 'Edit' }
] as const;
export type Goal = typeof goals[number];
export const runner = () => {
  const paired = sources.get().device;
  return paired?.key ? { token: paired.key, origin: paired.url } : launcher;
};
export interface Match { model: ModelSpec; url?: string; device?: Device; available: boolean; memoryWarning?: boolean; manual?: boolean }
export interface Inventory { options: Match[]; status?: Device; engine: boolean; issues?: string[] }
export function workflowReady(report: Awaited<ReturnType<typeof inspectWorkflow>>) {
  return !report.unknown.length && report.files.length > 0 && report.files.every(file => file.status === 'installed');
}
export function checkpointLabel(name: string) {
  if (name === 'sd_xl_base_1.0.safetensors') return 'SDXL Base';
  if (name === 'v1-5-pruned-emaonly.safetensors') return 'Stable Diffusion 1.5';
  return name.replace(/\.(?:safetensors|ckpt)$/i, '');
}
export function runnerOptions(status: Device): Match[] {
  if (!status.comfy || status.installing) return [];
  const choices = [...(status.manualOptions ?? []), status.recommendation];
  return deviceModels(status).map(model => model.id === wan.id ? {
    model, device: status, available: true, manual: false
  } : ({
    model, device: status, manual: model.id !== turbo || !isTurbo(status.recommendation),
    available: choices.some(choice => choice?.installed && choice.name === model.id)
  }));
}
export const names = (option: Match) => option.device && option.model.output === 'image' ? checkpointLabel(option.model.id) : option.model.name;
export const bestMatch = (options: Match[]) => options.find(m => m.available && !m.memoryWarning && !m.manual);

/** Only inspect metadata. A returned server or a catalog entry alone does not establish that a graph can run. */
export async function discover(goal: Goal | undefined, signal: AbortSignal): Promise<Inventory> {
  const saved = sources.get().comfyui;
  const paired = runner();
  // Automatic checks stay on this computer. Remote connections remain available in Advanced.
  const localAddress = saved?.on && /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?(\/|$)/.test(saved.url) && saved.url;
  const url = launcher?.comfy || localAddress ||
    (location.origin === 'http://127.0.0.1:4747' ? location.origin + '/api/comfyui' : 'http://127.0.0.1:8188');
  const context = { ...localContext(url), signal };
  const issues = new Set<string>();
  const unavailable = (message: string) => () => {
    signal.throwIfAborted();
    issues.add(message);
    return undefined;
  };
  const status = paired ? await inspectDevice(paired.token, paired.origin, signal, !goal || goal.id === 'video').catch(unavailable('The desktop launcher did not answer. Reopen it to check installed models.')) : undefined;
  signal.throwIfAborted();
  // A closed desktop app cannot answer the proxy's metadata requests.
  if (launcher && status && !status.comfy) return { status, engine:false, options:[] };
  const devices = await inspectComputer(context).catch(unavailable('The local image and video service did not answer. Start it and check again, or choose a browser tool.'));
  signal.throwIfAborted();
  const checkpoints = status ? runnerOptions(status).filter(option =>
    !goal || goal.id === (option.model.output === 'video' ? 'video' : 'z-image') ||
    (goal.id === 'edit' && option.model.id === turbo && !option.manual)) : [];
  // The paired runner checks memory and the complete model pack. A direct listing
  // of filenames must never override a negative hardware or integrity check.
  const models = LOCAL_MODELS.filter(m => (!goal || m.id === goal.id) &&
    !(m.id === 'z-image' && status && (isTurbo(status.recommendation) || status.manualOptions)));
  const files = new Map<string, Promise<Response>>();
  const request = context.fetch ?? fetch;
  context.fetch = (input, init) => {
    const key = String(input);
    if (!files.has(key)) files.set(key, request(input, init));
    return files.get(key)!.then(result => result.clone());
  };
  const local = await Promise.all(models.map(async (model): Promise<Match> => {
    const report = devices && await inspectWorkflow(model, context).catch(unavailable('Some models could not be checked. Try again after the local service finishes starting.'));
    const minimum = model.id === 'z-image' ? 8 : ['video', 'lip-sync'].includes(model.id) ? 16 : 0;
    const memoryWarning = !!minimum && !!devices?.length && devices.every(d => d.total !== undefined &&
      d.total < (model.id === 'z-image' && /mps|apple/i.test(d.name) ? 24 : minimum) * 2 ** 30);
    const manual = !!report && !report.files.every(file => ['Apache-2.0', 'MIT'].includes(file.source?.license ?? ''));
    return { model, url, available: !!report && workflowReady(report), memoryWarning, manual };
  }));
  signal.throwIfAborted();
  return { status, engine: !!devices || !!status?.comfy, options: [...checkpoints, ...local], issues: [...issues] };
}
