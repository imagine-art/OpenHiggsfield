import { PROVIDERS } from '@openhiggsfield/providers';
import { Button, Dialog } from '@openhiggsfield/ui';
import { NotebookCard } from './notebook-card.tsx';
import { QuickSetup } from './quick-setup.tsx';
import { SourceCard } from './source-card.tsx';
import { useLive } from './live.ts';
import { sourceDialog } from './studio.ts';

export { NotebookCard, SourceCard };
export function SourceDialog() {
  const { open, reason, provider, kind, use } = useLive(sourceDialog);
  const close = () => sourceDialog.set({ open: false, reason: '' });
  const target = PROVIDERS.find(p => p.id === provider);
  if (target) return <Dialog open={open} onClose={close} title="Connect a provider" width={540}>
    <div className="stack">
      {reason && <p role="status">{reason}</p>}
      <SourceCard key={target.id} provider={target} start onDone={close} />
      <Button onClick={() => sourceDialog.set({ open: true, reason: '' })}>Other ways to create</Button>
    </div>
  </Dialog>;
  return <Dialog open={open} onClose={close} title={kind === 'text' ? 'Text settings' : 'Set up generation'} width={760}>
    <QuickSetup close={close} kind={kind} onUse={use}>
      <div className="stack">
        {reason && <p className="note">{reason}</p>}
        <NotebookCard close={close} />
        {PROVIDERS.map((p) => <SourceCard key={p.id} provider={p} onDone={close} />)}
      </div>
    </QuickSetup>
  </Dialog>;
}
