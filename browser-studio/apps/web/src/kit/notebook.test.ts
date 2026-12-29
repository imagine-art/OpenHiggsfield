import { readFileSync } from 'node:fs';
import { it, expect } from 'vitest';
import { notebookTasks } from './notebook.ts';

const original = readFileSync(new URL('../../../../../runtime/Studio-Colab.ipynb', import.meta.url), 'utf8');

it('sets each verified task as the notebook default without changing any code or files', () => {
  const index = notebookTasks(original);
  expect(index.models.map(m => m.name)).toEqual(['Z-Image Turbo', 'SDXL Base 1.0', 'Real-ESRGAN x4+', 'Wan 2.2 TI2V 5B', 'FLUX.1 schnell']);
  expect(index.initial).toMatchObject({name:'Z-Image Turbo', licence:'Apache-2.0', vram:12});
  for (const model of index.models) {
    const custom = index.withModel(model.name);
    expect(notebookTasks(custom).initial).toEqual(model);
    expect(JSON.parse(notebookTasks(custom).withModel(index.initial.name))).toEqual(JSON.parse(original));
  }
  expect(() => index.withModel('unavailable')).toThrow();
});
it('rejects changed notebook schemas, invalid pins and executable model lists', () => {
  for (const value of ['{}', 'not json', original.replace('tasks = json.loads(', 'tasks = exec('), original.replace('sha256','other')]) {
    expect(() => notebookTasks(value)).toThrow();
  }
});
