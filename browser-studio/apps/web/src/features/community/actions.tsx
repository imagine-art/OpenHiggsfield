import { useState } from 'react';
import { Button } from '@openhiggsfield/ui';
import { communityError } from './hosted.ts';

export function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function run(task: () => Promise<unknown>) {
    if (busy) return;
    setError('');
    setBusy(true);
    try { await task(); }
    catch (err) { setError(communityError(err)); }
    finally { setBusy(false); }
  }
  return { busy, run, error: error && <p role="alert">{error}</p> };
}
export function ReadNotice({ error, refresh }: { error?: string; refresh: () => void }) {
  return error ? <div role="alert" className="row wrap">{error}<Button size="small" onClick={refresh}>Retry</Button></div>
    : <p className="dim" role="status">Loading community…</p>;
}
export function Pager({ page, pages, move }: { page: number; pages: number; move: (page: number) => void }) {
  if (pages < 2 && page === 1) return null;
  return <div className="row wrap">
    <Button size="small" disabled={page === 1} onClick={() => move(page - 1)}>Previous</Button>
    <span>Page {page} of {pages}</span>
    <Button size="small" disabled={page >= pages} onClick={() => move(page + 1)}>Next</Button>
  </div>;
}
