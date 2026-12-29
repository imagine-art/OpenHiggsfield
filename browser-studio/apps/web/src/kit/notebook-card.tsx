import { useState } from 'react';
import { Button } from '@openhiggsfield/ui';
import { ExternalLink } from 'lucide-react';
import { notebookTasks } from './notebook.ts';

const bundled = './notebook/Studio-Colab.ipynb';

export function NotebookCard({ close }: { close?: () => void }) {
  const [catalog, setCatalog] = useState<ReturnType<typeof notebookTasks>>();
  const [model, select] = useState('');
  const [busy, loading] = useState(false);
  const [error, warn] = useState(false);
  const choice = catalog?.models.find(task => task.name === model) ?? catalog?.initial;
  async function inspect() {
    loading(true);
    warn(false);
    try {
      const response = await fetch(bundled, {redirect:'error', mode:'same-origin', signal:AbortSignal.timeout(8000)});
      if (!response.ok) throw Error();
      setCatalog(notebookTasks(await response.text()));
    } catch { warn(true); }
    finally { loading(false); }
  }
  function download() {
    if (!catalog || !choice) return;
    const link = document.createElement('a');
    const url = URL.createObjectURL(new Blob([catalog.withModel(choice.name)], {type:'application/x-ipynb+json'}));
    link.href = url;
    link.download = 'Studio-Colab.ipynb';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
  return <section className="source stack">
    <h2>Google Colab</h2>
    <p className="dim small">Make a picture, enlarge a still or animate a first frame. Google controls GPU availability and may charge you. Check your Google plan before connecting.</p>
    {choice && catalog ? <>
      <label className="stack small">Notebook model
        <select className="input" value={choice.name} onChange={e => select(e.target.value)}>
          {catalog.models.map(item => <option key={item.name}>{item.name}</option>)}
        </select>
      </label>
      <div role="status" className="dim small">
        <strong>{choice.kind === 'video' ? '3 second clip' : choice.kind === 'upscale' ? 'Enlarge a picture' : 'Still image'}</strong>
        <p>{(choice.bytes / 1e9).toFixed(2)} GB of weights · About {choice.vram} GB GPU memory · {choice.licence}</p>
      </div>
    </> : <Button size="small" busy={busy} onClick={inspect}>Check models and sizes</Button>}
    {error && <p role="alert" className="bad-text small">Couldn’t read the local model list. Retry or choose your model in step 1 of the notebook.</p>}
    <ol className="small dim" style={{ paddingInlineStart: 20, textAlign: 'start', listStyle: 'decimal', display: 'grid', gap: 8, lineHeight: 1.45 }}>
      <li>Download this notebook. In Colab, choose File → Upload notebook.</li>
      <li>Select a GPU. Run step 1 and review the licence and file sizes before running step 2.</li>
      <li>Make and download the file in step 3. Run step 4, disconnect and delete the runtime. Import your file here.</li>
    </ol>
    <div className="row wrap">
      {choice ? <Button size="small" tone="lime" onClick={download}>Download notebook</Button> :
        <a className="btn btn-lime btn-small" href={bundled} download="Studio-Colab.ipynb">Download notebook</a>}
      <a className="btn btn-soft btn-small" href="https://colab.research.google.com/" rel="noreferrer" target="_blank">Open Colab <ExternalLink size={13} /></a>
      <a className="btn btn-soft btn-small" href="#/assets?import=colab" onClick={close}>Import result</a>
    </div>
    <div className="row wrap small dim">
      <a href="./notebook/NOTICE-colab.txt" target="_blank" rel="noreferrer"><u>Credits</u></a>
      <a href="./notebook/LICENSE-colab.txt" target="_blank" rel="noreferrer"><u>Apache 2.0</u></a>
      <a href="./notebook/licenses/Fuobe-MIT.txt" target="_blank" rel="noreferrer"><u>MIT</u></a>
    </div>
  </section>;
}
