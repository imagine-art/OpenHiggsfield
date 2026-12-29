import type { ProviderContext } from '@openhiggsfield/contracts';
import { call, callJson, FinalError, poll } from '../http.ts';

type Node = { class_type: string; inputs: Record<string, unknown> };
const node = (class_type: string, inputs: Node['inputs']) => ({ class_type, inputs });
const base = (c: ProviderContext) => c.url.replace(/\/+$/, '');
const prefix = (name: string) => 'loras/' + name;
export function trainingGraph(checkpoint: string, name: string, caption: string, steps: number, pictures: string[]) {
  if (!/^[a-zA-Z0-9_-]{1,60}$/.test(name) || !caption.trim()) throw Error('Use a short name with letters, numbers, underscores or dashes and add a caption.');
  if (!Number.isInteger(steps) || steps < 10 || steps > 2000) throw Error('Choose 10 to 2000 steps.');
  if (pictures.length < 10 || pictures.length > 30) throw Error('Choose 10 to 30 pictures.');
  const g: Record<string, Node> = {
    base: node('CheckpointLoaderSimple', { ckpt_name: checkpoint }),
    caption: node('CLIPTextEncode', { clip: ['base', 1], text: caption })
  };
  let batch = '';
  pictures.forEach((image, i) => {
    g['load' + i] = node('LoadImage', { image });
    const scaled = 'scale' + i;
    g[scaled] = node('ImageScale', { image: ['load' + i, 0], width: 512, height: 512, crop: 'center', upscale_method: 'lanczos' });
    if (!batch) batch = scaled;
    else {
      g['batch' + i] = node('ImageBatch', { image1: [batch, 0], image2: [scaled, 0] });
      batch = 'batch' + i;
    }
  });
  g.encode = node('VAEEncode', { pixels: [batch, 0], vae: ['base', 2] });
  g.train = node('TrainLoraNode', {
    model: ['base', 0], latents: ['encode', 0], positive: ['caption', 0],
    batch_size: 1, grad_accumulation_steps: 1, steps, learning_rate: 0.0001, rank: 8,
    optimizer: 'AdamW', loss_function: 'MSE', seed: 42, training_dtype: 'none', lora_dtype: 'fp32',
    quantized_backward: false, algorithm: 'LoRA', gradient_checkpointing: true, checkpoint_depth: 1,
    offloading: false, existing_lora: '[None]', bucket_mode: false, bypass_mode: false
  });
  g.save = node('SaveLoRA', { lora: ['train', 0], prefix: prefix(name), steps: ['train', 2] });
  return g;
}

export async function trainingOptions(c: ProviderContext) {
  const url = base(c);
  const rows = await Promise.all(['TrainLoraNode', 'SaveLoRA', 'CheckpointLoaderSimple'].map(async id => {
    const info = (await callJson('ComfyUI', url + '/object_info/' + id, c))[id];
    if (!info) throw Error('Update ComfyUI to a version with ' + id + '.');
    return info;
  }));
  const choices = rows[2].input.required.ckpt_name;
  return ((Array.isArray(choices[0]) ? choices[0] : choices[1].options) as string[]).filter(s => s.endsWith('.safetensors'));
}

export async function train(c: ProviderContext, checkpoint: string, name: string, caption: string, steps: number, files: File[]) {
  const prompt = trainingGraph(checkpoint, name, caption, steps, files.map(f => f.name));
  if (files.some(f => !/^image\/(jpeg|png|webp)$/.test(f.type) || f.size > 20e6)) throw Error('Select PNG, JPEG or WebP pictures under 20 MB each.');
  if (!(await trainingOptions(c)).includes(checkpoint)) throw Error('Select an installed checkpoint.');
  for (const [i, f] of files.entries()) {
    c.onStatus?.(`Uploading picture ${i + 1} of ${files.length}`);
    const body = new FormData();
    body.append('image', f, crypto.randomUUID() + '.' + f.type.split('/')[1]);
    const uploaded = await callJson('ComfyUI', base(c) + '/upload/image', c, { body });
    if (!uploaded.name) throw Error('ComfyUI did not accept the image.');
    prompt['load' + i]!.inputs.image = uploaded.subfolder ? uploaded.subfolder + '/' + uploaded.name : uploaded.name;
  }
  // Once posted we need the receipt even if Cancel is pressed in flight.
  c.signal?.throwIfAborted();
  const job = await callJson('ComfyUI', base(c) + '/prompt', { ...c, signal: AbortSignal.timeout(30000) }, { json: { prompt, client_id: 'openhiggsfield' } });
  if (!job.prompt_id) throw Error('ComfyUI did not accept this training workflow.');
  c.onAccepted?.({ id: job.prompt_id });
  return collectTraining(c, job.prompt_id, name, steps);
}

// Only remove the submitted prompt. Never interrupt unrelated queued jobs.
export async function cancelPrompt(c: ProviderContext, id: string) {
  if (!id) throw Error('Check your queue before trying again.');
  const cancel = { ...c, signal: AbortSignal.timeout(10000) };
  await call('ComfyUI', base(c) + '/queue', cancel, { json: { delete: [id] } });
  const queue = await callJson('ComfyUI', base(c) + '/queue', cancel);
  if (queue.queue_running.some((row: unknown[]) => row[1] === id))
    await call('ComfyUI', base(c) + '/interrupt', cancel, { json: { prompt_id: id } });
}

export async function collectTraining(c: ProviderContext, id: string, name: string, steps: number) {
  c.onStatus?.('Waiting for the training server');
  try {
    return await poll('ComfyUI', c, 4, async () => {
      c.signal?.throwIfAborted();
      const row = (await callJson('ComfyUI', base(c) + '/history/' + encodeURIComponent(id), c))[id];
      if (row?.status?.status_str === 'error') throw new FinalError('Training failed. Check the model and the available memory on your server.');
      if (!row?.status?.completed) {
        const queue = await callJson('ComfyUI', base(c) + '/queue', c);
        if (queue.queue_running?.some((item: unknown[]) => item[1] === id)) c.onStatus?.('Training your identity');
        else if (Array.isArray(queue.queue_pending) && Array.isArray(queue.queue_running) &&
          !queue.queue_pending.some((item: unknown[]) => item[1] === id)) {
          // A completion can race the queue read. Confirm once from history.
          const history = await callJson('ComfyUI', base(c) + '/history/' + encodeURIComponent(id), c);
          if (!history[id]) throw new FinalError('The training job is no longer in the queue. Check the output folder on your server.');
        }
        return;
      }
      const saved = row.outputs?.save?.files?.[0];
      const stem = name + '_' + steps + '_steps';
      // Older SaveLoRA releases only expose the prefix. It is never selectable as a file.
      if (!saved) return 'output/loras/' + stem;
      if (saved.type !== 'output' || saved.subfolder !== 'loras' ||
          typeof saved.filename !== 'string' || !saved.filename.startsWith(stem + '_') ||
          !/^[a-zA-Z0-9_-]+\.safetensors$/.test(saved.filename)) {
        throw new FinalError('The server returned an unexpected identity file. Check its output folder.');
      }
      return 'output/loras/' + saved.filename;
    }, 360);
  } catch (error) {
    if (c.signal?.aborted) {
      try { await cancelPrompt(c, id); }
      catch { throw Error('Stopped waiting. Check the training queue on your server.'); }
      throw new FinalError('Stop requested for this training job.');
    }
    throw error;
  }
}
