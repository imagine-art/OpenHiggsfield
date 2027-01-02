import { useState } from 'react';
import { Copy } from 'lucide-react';
import { Button } from '@openhiggsfield/ui';
import { launcher } from './launcher.ts';

export function GpuCommand({ video }: { video: boolean }) {
  const [state, set] = useState('Copy command');
  const command = 'node runtime/setup-gpu.mjs ' + (video ? 'video' : 'image');
  return <div className="starter-help">
    {launcher && <p>In the desktop package, close the launcher and open <strong>Set up {video ? 'video' : 'image'} GPU</strong>. From source, use the command below.</p>}
    <p>Run this in the OpenHiggsfield folder. It checks your GPU, installs ComfyUI and opens the studio with {video ? 'Wan 2.1 Compact (4.4 GB)' : 'Z-Image Turbo (12.2 GB)'} ready.</p>
    <div className="gpu-command"><code>{command}</code>
      <Button tone="lime" onClick={async () => {
        try { await navigator.clipboard.writeText(command); set('Copied'); }
        catch { set('Select the command to copy'); }
      }}><Copy size={14} />{state}</Button>
    </div>
    <small>Requires Node.js 22.23+, Git and Python or uv. Model licence is Apache-2.0. Keep the terminal open. The new local studio has its own storage.</small>
    <a href="https://github.com/imagine-art/OpenHiggsfield" target="_blank" rel="noreferrer"><u>Get the source files</u></a>
  </div>;
}
