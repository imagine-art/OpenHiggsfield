import { describe, expect, it } from 'vitest';
import { specFrom } from '../src/index.ts';

describe('model settings', () => {
  const base = { id: 'speech', provider: 'fal', name: 'Speech', maker: 'X', output: 'audio' as const, about: '' };
  const words = { name: 'text', kind: 'text' as const, required: true };
  const style = { name: 'prompt', kind: 'text' as const, maxLength: 100 };
  it.each([[[style, words]], [[words, style]]])('writes the prompt into the required text field', (fields) => {
    const spec = specFrom(base, fields);
    expect(spec).toMatchObject({ promptKey: 'text', promptRequired: true });
    expect(spec.promptMax).toBeUndefined();
  });

  it('gives the slot to the file that the model needs, not to an optional one', () => {
    const fields = (optional: string, needed: string) => {
      const pair = [{ name: optional, kind: 'urls' as const }, { name: needed, kind: 'url' as const, required: true }];
      return [pair, pair.toReversed()];
    };
    // alibaba/happy-wan/edit-video and ideogram/v4.6/edit on fal
    for (const order of fields('reference_video_urls', 'video_url'))
      expect(specFrom({ ...base, output: 'video' }, order).slots).toEqual({ video: { key: 'video_url', accept: 'video', max: 1, required: true, list: false } });
    for (const order of fields('reference_image_urls', 'image_url'))
      expect(specFrom({ ...base, output: 'image' }, order).slots).toEqual({ references: { key: 'image_url', accept: 'image', max: 1, required: true, list: false } });
  });
});
