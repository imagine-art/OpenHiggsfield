import { Button, Dialog, toast } from '@openhiggsfield/ui';
import { useEffect, useState } from 'react';
import { listMemories, memoryVersion, saveMemory, deleteMemory, type Memory } from '../../kit/agent-memory.ts';
import { useLive } from '../../kit/live.ts';

export function MemoryPanel({ close }: { close: () => void }) {
  const version = useLive(memoryVersion);
  const [rows, setRows] = useState<Memory[]>([]);
  const [text, edit] = useState('');
  const [original, select] = useState<Memory>();
  const [busy, setBusy] = useState(false);
  const [error, showError] = useState('');
  useEffect(() => {
    let active = true;
    void listMemories().then(rows => { if (active) setRows(rows); }, () => { if (active) showError('Could not read preferences. Check browser storage.'); });
    return () => { active = false; };
  }, [version]);
  async function change(write: () => Promise<unknown>) {
    setBusy(true);
    try { await write(); edit(''); select(undefined); showError(''); }
    catch (e) { toast((e as Error).message || 'Could not save changes. Check browser storage.', {bad:true}); }
    finally { setBusy(false); }
  }
  return <Dialog open title="Memory" onClose={close}><div className="stack">
    <p className="dim">Save preferences for future chats. Connected assistants with memory access can read and change them. Keep private information out.</p>
    <label className="stack small">Preference
      <textarea className="input" rows={3} data-focus maxLength={500} value={text} onChange={e => edit(e.target.value)}
        placeholder="Use warm light and wide shots for my travel films."/>
    </label>
    <div className="row">
      <Button tone="lime" disabled={busy || !text.trim()} onClick={() => void change(() => saveMemory(text, original?.id, {current:original?.text,expired:() => false}))}>{original ? 'Save changes' : 'Remember'}</Button>
      {original && <Button onClick={() => { edit(''); select(undefined); }}>Cancel</Button>}
    </div>
    {error && <p role="alert">{error}</p>}
    {rows.map(row => <div key={row.id} className="agent-memory-entry">
      <p className="say">{row.text}</p>
      <div className="row">
        <Button size="small" disabled={busy} onClick={() => { edit(row.text); select(row); }}>Edit</Button>
        <Button size="small" disabled={busy} onClick={() => void change(() => deleteMemory(row.id,{current:row.text,expired:() => false}))}>Forget</Button>
      </div>
    </div>)}
  </div></Dialog>;
}
