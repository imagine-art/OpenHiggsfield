import type { Creation } from '@openhiggsfield/contracts';
import { to } from '../../kit/router.ts';
import type { Post } from './hosted.ts';

export function shareSettings(creation?: Creation) {
  if (!creation || !creation.model || !creation.prompt || creation.from === 'upload') return '';
  const { prompt, provider, model, aspect, duration, resolution, seed } = creation;
  const value = JSON.stringify({ prompt, provider, model, aspect, duration, resolution, seed });
  if (value.length > 16000) throw Error('The prompt is too long to share. Turn off prompt sharing to continue.');
  return value;
}

export function sharedSettings(post: Post) {
  if (!post.settings || post.settings.length > 16000) return;
  try {
    const fields = JSON.parse(post.settings);
    const text = (field: string, limit: number) => typeof fields[field] === 'string' ? fields[field].slice(0, limit) : undefined;
    const prompt = text('prompt', 16000);
    const provider = text('provider', 100);
    const model = text('model', 200);
    if (!prompt || !model || !provider) return;
    const aspect = text('aspect', 12);
    const resolution = text('resolution', 20);
    const duration = text('duration', 12);
    const seed = Number.isSafeInteger(fields.seed) ? String(fields.seed) : undefined;
    const href = to('ai/' + (post.kind === 'video' ? 'video' : 'image'), {
      prompt, model: provider + '/' + model, aspect, resolution, duration, seed
    });
    return { prompt, aspect, resolution, duration, seed, href };
  } catch { return; }
}

export function portfolio(value: string | undefined) {
  if (!value) return;
  try {
    const url = new URL(value);
    if (url.protocol === 'https:' && !url.username && !url.password) return url;
  } catch { /* Omit invalid profile links. */ }
}
