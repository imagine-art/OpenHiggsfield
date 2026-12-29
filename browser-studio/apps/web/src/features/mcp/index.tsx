import { Button, LinkButton, Switch, toast } from '@openhiggsfield/ui';
import { Cable, Check, Copy, Link2Off } from 'lucide-react';
import { useState } from 'react';
import type { PageProps } from '../../features.ts';
import { AskFirst } from '../../kit/approval.tsx';
import { useLive } from '../../kit/live.ts';
import { connection, setAccess, type Scope, type Settings } from '../../kit/mcp.ts';
import { Console, Jobs } from './console.tsx';
import './mcp.css';

function CopyText({ text, label, primary = false }: { text: string; label: string; primary?: boolean }) {
  const copy = async () => {
    try { await navigator.clipboard.writeText(text); toast('Copied.'); }
    catch { toast('Select the text under Advanced and copy it by hand.', { bad: true }); }
  };
  return <Button size={primary ? 'big' : 'small'} tone={primary ? 'lime' : 'soft'} aria-label={'Copy ' + label} onClick={() => void copy()}>
    <Copy size={14} />{primary ? 'Copy ' + label : 'Copy'}</Button>;
}
function Code({ text, label }: { text: string; label: string }) {
  return <div className="mcp-code"><div className="row wrap between"><h3>{label}</h3>
    <CopyText text={text} label={label} /></div><pre tabIndex={0}>{text}</pre></div>;
}
const routes = [
  ['assistant', 'Assistant', '#/mcp'], ['cli', 'Command line', '#/cli'], ['api', 'API', '#/the-studio-api'],
] as const;
type View = typeof routes[number][0];
const clients = ['Claude Desktop', 'ChatGPT Desktop', 'Cursor', 'Codex'] as const;
function Assistant({ settings }: { settings: Settings }) {
  const [client, setClient] = useState<typeof clients[number]>('Claude Desktop');
  const { command, script, token, port } = settings;
  const url = `http://127.0.0.1:${port}/mcp`;
  const stdio = { command, args: [script], env: { STUDIO_HELPER_TOKEN: token, STUDIO_HELPER_PORT: port } };
  const json = (config: object) => JSON.stringify({ mcpServers: { openhiggsfield: config } }, null, 2);
  const ways = {
    'Claude Desktop': ['In Settings, open Developer, edit the configuration and restart the app.', json(stdio)],
    'ChatGPT Desktop': ['Requires a local plugin with support for desktop tools. Add the settings to its configuration. A web connector cannot reach this computer.', json({ type: 'stdio', ...stdio })],
    Cursor: ['Add these settings to your personal MCP configuration in Cursor.', json({ url, headers: { Authorization: 'Bearer ' + token } })],
    Codex: ['Paste these settings in your personal Codex configuration.', `[mcp_servers.openhiggsfield]\nurl = "${url}"\nhttp_headers = { Authorization = "Bearer ${token}" }`],
  } as const;
  return <>
    <h2>Choose an app</h2>
    <div className="row wrap" role="group" aria-label="App">{clients.map(c =>
      <Button key={c} size="small" tone={client === c ? 'white' : 'soft'} aria-pressed={client === c} onClick={() => setClient(c)}>{c}</Button>)}</div>
    <p>{ways[client][0]}</p>
    <CopyText primary label={client + ' settings'} text={ways[client][1]} />
    <details><summary>Advanced connection settings</summary>
      <div className="stack">
        {client === 'ChatGPT Desktop' && <p>Merge the entry into the local plugin’s mcp.json.</p>}
        {client === 'Cursor' && <p>Merge this entry into ~/.cursor/mcp.json.</p>}
        {client === 'Codex' && <p>Add the block to ~/.codex/config.toml.</p>}
        <pre tabIndex={0}>{ways[client][1]}</pre>
        <Code label="Streamable HTTP" text={url} />
        <Code label="Token" text={token} />
        <p className="dim">Send the token as a Bearer token in the Authorization header.</p>
      </div>
    </details>
  </>;
}

const shellQuote = (value: string) => "'" + value.replaceAll("'", "'\\''") + "'";
function Developer({ settings, view }: { settings: Settings; view: View }) {
  const { command, cli, port, token } = settings;
  const prefix = shellQuote(command) + ' ' + shellQuote(cli);
  const url = `http://127.0.0.1:${port}/api/v1/tools`;
  const example = 'A lighthouse above a quiet green sea';
  const api = `curl --fail-with-body -H "Authorization: Bearer $STUDIO_HELPER_TOKEN" -H 'Content-Type: application/json'`;
  return <>
    <h2>{view === 'cli' ? 'Work from your terminal' : 'Connect your own app'}</h2>
    <p>Start by listing the tools you can use, then check the cost of a lighthouse picture. These examples never start a generation.</p>
    <details><summary>Advanced setup</summary>
      <div className="stack">
        <p>Run this in Bash or Zsh. Paste the token when the terminal waits for input and press Enter. This keeps it out of your command history.</p>
        <Code label="Session setup" text={`export STUDIO_HELPER_PORT=${port}\nexport STUDIO_HELPER_TOKEN\nread -rs STUDIO_HELPER_TOKEN`} />
        <Code label="Token" text={token} />
        {view === 'cli' ? <>
          <Code label="Discover tools" text={prefix + ' tools'} />
          <Code label="Estimate a picture" text={prefix + ' estimate_cost --kind image --prompt ' + shellQuote(example)} />
          <Code label="Show job inputs" text={prefix + ' check_job --help'} />
          <p>Use the returned job ID with <code>check_job --jobId ID</code>. For an interrupted job, use <code>resume_job --jobId ID</code>. To save a finished file, allow downloads and run <code>download --jobId ID --output FILE</code> with the same command prefix.</p>
        </> : <>
          <Code label="Discover tools" text={api + " -d '{}' " + url} />
          <Code label="Estimate a picture" text={api + ' -d ' + shellQuote(JSON.stringify({ kind: 'image', prompt: example })) + ' ' + url + '/estimate_cost'} />
          <p>POST a JSON object to the tool URL. Follow the returned job ID with <code>check_job</code>. Call <code>get_result</code> for the first file chunk, then pass each nextOffset as offset until the response omits it.</p>
        </>}
      </div>
    </details>
  </>;
}
const accessLabels: [Scope, string][] = [
  ['read', 'Read project and library details'], ['edit', 'Edit projects and open tools'],
  ['generate', 'Start, resume and stop jobs'], ['download', 'Download finished files'], ['memory', 'Share preferences with the assistant'],
];
function Access({ settings }: { settings: Settings }) {
  const [busy, setBusy] = useState(false);
  const { enabled, scopes } = settings;
  const change = async (next: boolean, selected: Scope[]) => {
    setBusy(true);
    try {
      await setAccess(settings, next, selected);
      if (enabled !== next) toast(next ? 'Connected. Copy the new settings to your apps.' : 'Disconnected. Old settings no longer work.');
    } catch { toast('Could not change access. Check the local connection and try again.', { bad: true }); }
    finally { setBusy(false); }
  };
  function toggle(scope: Scope, on: boolean) {
    const next = new Set(scopes);
    if (on) {
      next.add(scope);
      if (scope !== 'memory') next.add('read');
    } else {
      next.delete(scope);
      if (scope === 'read') for (const child of ['edit', 'generate', 'download'] as const) next.delete(child);
    }
    void change(enabled, [...next]);
  }
  return <section className="panel stack mcp-permissions">
    <h2>App permissions</h2>
    <p className="small dim">Applies to every app with these settings until the helper restarts. Editing, jobs and downloads require read access.</p>
    <fieldset className="stack" disabled={busy}>
      {accessLabels.map(([scope, label]) => <div className="row between" key={scope}>
        <span>{label}</span><Switch label={label} on={scopes.includes(scope)} onChange={on => toggle(scope, on)} />
      </div>)}
    </fieldset>
    {enabled && scopes.includes('generate') && <AskFirst caller="MCP" />}
    <p className="small dim">Disconnecting blocks new requests and cancels pending approvals. Accepted jobs may keep running.</p>
    <Button busy={busy} tone={enabled ? 'line' : 'lime'} onClick={() => void change(!enabled, scopes)}>
      {enabled ? <><Link2Off size={16} />Disconnect all apps</> : <><Cable size={16} />Reconnect</>}
    </Button>
  </section>;
}

export default function Mcp({ path }: PageProps) {
  const settings = useLive(connection);
  const view: View = path[0] === 'api' || path[0] === 'cli' ? path[0] : 'assistant';
  return <div className="page page-narrow mcp stack">
    <header className="stack">
      <h1 className="display page-title">{view === 'assistant' ? 'Connect an assistant' : view === 'cli' ? 'Studio command line' : 'Studio API'}</h1>
      <p className="dim">Use another app to plan films, make pictures or clips and collect the finished files on this computer.</p>
    </header>
    <nav aria-label="Connection method">{routes.map(([key, label, href]) =>
      <a href={href} key={key} aria-current={key === view ? 'page' : undefined}>{label}</a>)}</nav>
    {!settings ? <section className="panel stack">
      <h2>Use the local studio</h2>
      <p role="status">No local helper connected. Open the browser studio from its source folder to connect an app.</p>
      <p className="dim">Once connected, try asking which models can make a picture. This check is free.</p>
      <details><summary>Advanced setup</summary>
        <div className="stack">
          <p>In a terminal inside the browser-studio folder, run this command. Open the address it prints and return to MCP. The desktop launcher and a hosted copy do not include this helper.</p>
          <Code label="Start command" text="npm start" />
        </div>
      </details>
    </section> : <div className="mcp-columns">
      <div className="stack">
        <section className="panel stack">
          <p className="row mcp-status" role="status">{settings.enabled && <Check size={16} />}
            {settings.enabled ? 'Connected to the local helper.' : 'App access is disconnected.'}</p>
          {settings.enabled ? <>
            <p className="small dim">Only share these settings with trusted apps. Keep the studio open. Requests go to the last connected tab.</p>
            {view === 'assistant' ? <Assistant settings={settings} /> : <Developer view={view} settings={settings} />}
          </> : <p>Reconnect to get fresh settings for your apps.</p>}
        </section>
        {settings.enabled && <Console key={settings.revision} />}
      </div>
      <aside className="stack"><Access settings={settings} />
        <section className="panel stack"><h2>Choose a model</h2>
          <p className="dim">Paid services require a key and approval. Choose a source that can use its key in this browser. Set your estimates before approving a paid request.</p>
          <div className="row wrap"><LinkButton href="#/sources">Sources</LinkButton><LinkButton href="#/gpu">Estimates</LinkButton></div>
        </section>
      </aside>
    </div>}
    <Jobs />
  </div>;
}
