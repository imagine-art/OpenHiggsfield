import { Button, Dialog, Field, toast } from '@openhiggsfield/ui';
import { useState } from 'react';
import { save } from '../../kit/media.ts';
import { to } from '../../kit/router.ts';
import { downloadPackage, editable } from './package.ts';
import { problem, readProject, type Project } from './project.ts';
import { Preview } from './preview.tsx';

// Self-contained links keep data after the hash so the static host never
// receives an upload. Larger designs travel by file to avoid truncated URLs.
const maxLength = 8_000;
function encode(project: Project, remix: boolean) {
  if (project.icon.length+project.backdrop.length > maxLength) return '';
  const p = { ...project, brief:'', destination:'' };
  const payload = JSON.stringify({p,remix});
  const address = new URL(to('playable/shared',{copy:payload}),location.origin+location.pathname);
  return address.href.length<=maxLength ? address.href : '';
}
function decode(copy: string) {
  try {
    if (copy.length>maxLength) return;
    const {p,remix} = JSON.parse(copy);
    const project = readProject(p);
    if (problem({...project,mode:project.mode==='ads'?'games':project.mode})) return;
    return {project:{...project, brief:'', destination:''},remix:remix===true};
  } catch { return; }
}

export function Shared({copy,edit}: {copy:string; edit:(p: Project) => void}) {
  const result = decode(copy);
  return <div className="page play-studio stack">
    <a className="dim" href="#/playable">← Playables</a>
    {!result ? <p role="alert">The link is incomplete. Ask for a new link or an editable project file.</p> :
      <>
        <h1>{result.project.title}</h1>
        <p>Someone shared this interactive copy with you. It runs on this device.</p>
        <Preview project={result.project}/>
        {result.remix && <Button tone="lime" onClick={()=>edit(result.project)}>Edit a copy</Button>}
      </>}
  </div>;
}

export function Share({project,close}: {project: Project; close: () => void}) {
  const [remix, allow] = useState(false);
  const link = encode(project,remix);
  const [copied, mark] = useState(false);
  const file = remix ? editable({...project,brief:''}) : downloadPackage(project);
  const share = { files: [file], title: project.title };
  return <Dialog open title="Share a copy" onClose={close}>
    <div className="stack">
      <p>Anyone with the copy can pass it on. You can’t recall it. Your private request stays here.</p>
      <label className="row"><input type="checkbox" checked={remix} onChange={e=>{allow(e.target.checked);mark(false);}}/> Include an option to edit a copy</label>
      {link ? <>
        <Field label="Play link"><input className="input" readOnly value={link} onFocus={e=>e.target.select()}/></Field>
        <p className="dim small">The link carries the design without the ad destination. It works wherever this studio address is reachable.</p>
        <Button tone="lime" onClick={async()=>{
          try { await navigator.clipboard.writeText(link); mark(true); }
          catch { toast('Select and copy the link above.',{bad:true}); }
        }}>{copied?'Copied':'Copy play link'}</Button>
      </> : <p>This design is too big for a link. Send a file to include the pictures.</p>}
      <p className="small dim">{remix?'Editable project':'Playable file'}{project.mode==='ads'?' · Includes your ad settings':''}</p>
      <div className="row wrap">
        <Button onClick={()=>save(file,file.name)}>Download a copy</Button>
        {navigator.canShare?.(share) && <Button onClick={async()=>{
          try { await navigator.share(share); close(); }
          catch (error) { if ((error as Error).name!=='AbortError') toast('Use Download a copy to share this file.',{bad:true}); }
        }}>Send file</Button>}
      </div>
    </div>
  </Dialog>;
}
