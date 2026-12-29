import { useState } from 'react';
import { Button, Field } from '@openhiggsfield/ui';
import { useLive } from './live.ts';
import { setLimit, usage } from './usage.ts';

/** Use the same tab counter that checks each request before it leaves the studio. */
export function RequestLimit() {
  const { sent, limit } = useLive(usage);
  const [draft, edit] = useState<string>();
  const [message, tell] = useState('');
  const value = draft ?? String(limit ?? '');
  const remaining = limit === null ? null : Math.max(0, limit - sent);

  function apply(next: number | null) {
    if (!setLimit(next)) return;
    edit(undefined);
    tell(next === null ? 'Request limit removed for this tab.' : 'Limit saved for this tab.');
  }
  return <form className="stack" onSubmit={event => {
    event.preventDefault();
    if (!/^(?:\d{1,5}|100000)$/.test(value)) {
      tell('Enter a whole number from 0 to 100000.');
      return;
    }
    apply(Number(value));
  }}>
    <p className="dim">{sent} approved in this tab · {remaining === null ? 'No limit set' :
      remaining === 0 ? 'New requests paused' : remaining + ' remaining'}</p>
    <p className="small dim">Set a total for this tab, including requests already approved. Failed attempts count too. Zero pauses new provider requests. Local models and Colab run separately.</p>
    <Field label="Request limit">
      <input className="input" inputMode="numeric" placeholder="No limit" value={value}
        onChange={event => { edit(event.target.value); tell(''); }} />
    </Field>
    <div className="row wrap">
      <Button type="submit" tone="white" disabled={!value || value === String(limit ?? '')}>Apply limit</Button>
      {remaining !== 0 && <Button onClick={() => apply(0)}>Pause requests</Button>}
      {limit !== null && <Button onClick={() => apply(null)}>Remove limit</Button>}
    </div>
    {message && <p role="status">{message}</p>}
  </form>;
}

export function RequestLimitPanel() {
  const { sent, limit } = useLive(usage);
  return <details>
    <summary style={{ cursor: 'pointer' }}>Provider requests · {sent} approved{limit === null ? '' :
      sent >= limit ? ' · Paused' : ' of ' + limit}</summary>
    <div style={{ marginTop: 12 }}><RequestLimit /></div>
  </details>;
}
