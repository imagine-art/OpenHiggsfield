import { elements } from '@openhiggsfield/studio-core';
import { Button } from '@openhiggsfield/ui';
import { useState } from 'react';
import { useFormMemory } from '../form-memory.ts';
import { toMedia } from '../media.ts';
import { handle } from '../mentions.ts';
import { go } from '../router.ts';
import { report, requiredPicture } from './sheet.tsx';

export function elementName(value: string, currentId?: string) {
  const name = value.trim();
  if (!name) throw Error('Give this reference a name first.');
  if (elements.items.get().some(p => p.id !== currentId && handle(p.name).toLowerCase() === handle(name).toLowerCase())) {
    throw Error('That name already has a reference. Choose another name.');
  }
  return name;
}

const tools = {
  'character-sheet': 'Make new angles',
  'outfit': 'Try an outfit',
  'commercial-faces': 'Pose with a product',
};

export function PhotoTool({ tool, id, name }: { tool: keyof typeof tools; id: string; name: string }) {
  const key = 'apps/' + tool;
  const form = useFormMemory(key, tool === 'commercial-faces' ? { finish: 'crisp studio lighting' } : {});
  const [busy, wait] = useState(false);
  async function open() {
    if (form.media.photo && form.media.photo.assetId !== id && !confirm('Replace the previous photo in this tool?')) return;
    wait(true);
    try {
      const blob = await requiredPicture(id);
      form.setFile('photo', toMedia(blob, name, id));
      go(key);
    } catch (error) { report(error); }
    finally { wait(false); }
  }
  return <Button size="small" busy={busy} onClick={() => void open()}>{tools[tool]}</Button>;
}
