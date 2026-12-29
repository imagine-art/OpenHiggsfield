import { creations, isRunning, stop } from '@openhiggsfield/studio-core';
import { Button, LinkButton } from '@openhiggsfield/ui';
import { useEffect, useRef, useState } from 'react';
import { useLive } from '../../kit/live.ts';
import { requestTool } from '../../kit/mcp.ts';
import { canResume } from '../../kit/mcp-tools.ts';
import { Media, download } from '../../kit/results.tsx';
import { pickUp } from '../../kit/studio.ts';

interface Tool {
  name: string;
  title: string;
  description: string;
  inputSchema: { properties: Record<string, unknown>; required: string[] };
  enabled: boolean;
  permissions: string[];
}
const examples: Record<string, object> = {
  estimate_cost: { kind: 'image', prompt: 'A lighthouse above a quiet green sea' },
  create_project: { title: 'Last ferry', scene: 'A ferry approaches the jetty. A dog waits under the lamp.' },
  make_image: { prompt: 'A lighthouse above a quiet green sea' },
  make_video: { prompt: 'A slow pan across a foggy harbor at dawn', seconds: 5 },
  save_memory: { text: 'Use muted colors for my harbor project.' },
};
const format = (value: unknown) => JSON.stringify(value, null, 2);

export function Console() {
  const [tools, setTools] = useState<Tool[]>();
  const [selected, setSelected] = useState('estimate_cost');
  const [input, setInput] = useState(format(examples.estimate_cost));
  const [result, setResult] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const control = useRef<AbortController | undefined>(undefined);
  useEffect(() => () => control.current?.abort(), []);
  const tool = tools?.find(t => t.name === selected);

  function choose(name: string) {
    setResult(''); setError(''); setSelected(name);
    setInput(format(examples[name] ?? {}));
  }
  async function send(name: string, text = '{}') {
    if (busy) return;
    setError(''); setResult('');
    let data: unknown;
    try {
      data = JSON.parse(text);
      if (!data || typeof data !== 'object' || Array.isArray(data)) throw Error();
    } catch { setError('Check the input. Use a JSON object with named fields.'); return; }
    const task = new AbortController();
    control.current = task;
    setBusy(true);
    try {
      const answer = await requestTool(name, data, task.signal);
      if (task.signal.aborted) return;
      if (!name) setTools(answer.tools);
      else setResult(format(answer));
    } catch (e) {
      if (task.signal.aborted) setError('Stopped waiting. Check the library before trying again.');
      else setError(e instanceof Error && !(e instanceof TypeError) ? e.message : 'Could not reach the helper. Keep the local studio open and try again.');
    } finally { setBusy(false); }
  }
  return <section className="panel stack mcp-console">
    <h2>Try a request</h2>
    <p>See which tools your apps can use and estimate the cost of a lighthouse picture.</p>
    {!tools ? <Button onClick={() => void send('')} busy={busy}>Show available tools</Button> :
      <details open><summary>Advanced tool inputs</summary>
        <div className="stack">
          <label className="field"><span>Tool</span>
            <select value={selected} disabled={busy} onChange={e => choose(e.target.value)}>
              {tools.map(t => <option key={t.name} value={t.name}>{t.title}{t.enabled ? '' : ' · blocked'}</option>)}
            </select>
          </label>
          {tool && <>
            <p>{tool.description}</p>
            {!tool.enabled ? <p className="note">To run this tool, review these permissions first — {tool.permissions.join(', ')}.</p> : <>
              {Object.keys(tool.inputSchema.properties).length > 0 && <>
                <label className="field"><span>Input</span><textarea rows={5} value={input} disabled={busy} spellCheck={false}
                  onChange={e => { setInput(e.target.value); setError(''); setResult(''); }} /></label>
                <details><summary>Required fields and limits</summary><pre>{format(tool.inputSchema)}</pre></details>
              </>}
              {['make_image', 'make_video'].includes(selected) &&
                <p className="note">Generation can require a key and a paid request. <a href="#/sources"><u>Check sources</u></a> and review your estimate first.</p>}
              <Button busy={busy} tone="lime" onClick={() => void send(selected, input)}>{tool.title}</Button>
            </>}
          </>}
        </div>
      </details>}
    {busy && <Button onClick={() => control.current?.abort()}>Stop waiting</Button>}
    {error && <p role="alert" className="bad-text">{error}</p>}
    {result && <div className="stack"><h3>Reply</h3><pre aria-label="Tool reply" tabIndex={0}>{result}</pre></div>}
  </section>;
}

export function Jobs() {
  const items = useLive(creations.items).filter(c => c.from === 'mcp');
  if (!items.length) return null;
  return <section className="panel stack">
    <div className="row wrap between"><h2>Recent app requests</h2><LinkButton href="#/library" size="small">Open library</LinkButton></div>
    {items.slice(0, 6).map(c => <article key={c.id} className="mcp-job">
      {c.status === 'done' && <Media creation={c} controls />}
      <div className="grow stack">
        <strong>{c.prompt || c.modelName}</strong>
        <p className="dim" role="status">{c.modelName} · {c.status === 'failed' ? c.error || 'Could not finish' : c.note || c.status}</p>
        <details><summary>Advanced job details</summary><pre>{c.id}</pre></details>
      </div>
      {c.status === 'done' && <Button onClick={() => void download(c)}>Download</Button>}
      {isRunning(c.id) && <Button onClick={() => stop(c.id)}>Stop waiting</Button>}
      {canResume(c) && <Button onClick={() => void pickUp(c)}>Resume</Button>}
    </article>)}
  </section>;
}
