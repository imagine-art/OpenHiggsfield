import type { Project } from '@openhiggsfield/contracts';
import { Button, Dialog } from '@openhiggsfield/ui';
import { useState } from 'react';
import { save } from '../../kit/media.ts';
import { decisions, readReview, reviewRows, reviewTotals, reviewRuntime, nextUnreviewed, updateReview, type Decision, type ReviewStatus } from './review-model.ts';
import { reviewCsv, reviewLabels } from './review-export.ts';
import './review-panel.css';

interface Props { project: Project; close(): void; select(id: string): void; change(fn: (p: Project) => Project): void; }
export function ReviewPanel({project, close, select, change}: Props) {
  const [filter, setFilter] = useState<'all' | ReviewStatus>('all');
  const [selected, setSelected] = useState(project.shots[0]?.id ?? '');
  const totals = reviewTotals(project);
  const runtime = reviewRuntime(project);
  const next = nextUnreviewed(project, selected);
  const rows = reviewRows(project).filter(row => filter === 'all' || row.status === filter);
  const active = project.shots.find(shot => shot.id === selected);
  return <Dialog title="Shot review" open onClose={close} width={760}>
    <div className="cine-review stack">
      <p className="dim">Review the current cut locally. Changing a reviewed shot or its shared visual settings marks it for another review.</p>
      <div className="cine-review-count" role="status">{totals.approved} approved / {project.shots.length} shots · {totals.changes} changes requested · {totals.stale} changed since review</div>
      <p className="small">Approved running time: {runtime.seconds.approved.toFixed(1)}s / {runtime.total.toFixed(1)}s ({runtime.approvedPercent}%).</p>
      <div className="row wrap">
        <Button disabled={!next} onClick={() => {if (next) {setFilter('all'); setSelected(next);}}}>Next unapproved shot</Button>
        <label className="row">Show <select className="input" value={filter} onChange={e => setFilter(e.target.value as typeof filter)}>
          <option value="all">All shots ({project.shots.length})</option>
          {(Object.keys(reviewLabels) as ReviewStatus[]).map(status => <option key={status} value={status}>{reviewLabels[status]} ({totals[status]})</option>)}
        </select></label>
        <Button disabled={!project.shots.length} onClick={() => save(new Blob([reviewCsv(project)], {type:'text/csv;charset=utf-8'}), 'shot-review.csv')}>Download review CSV</Button>
      </div>
      <div className="cine-review-list" role="list" aria-label="Shot reviews">
        {rows.map(row => <div key={row.shot.id} role="listitem" className="row cine-review-row">
          <button className="chip grow" aria-pressed={selected === row.shot.id} onClick={() => setSelected(row.shot.id)}>
            {row.number}. {row.shot.title || 'Untitled'} · {row.shot.durationSec}s
          </button>
          <span className="small">{reviewLabels[row.status]}</span>
          <Button size="small" onClick={() => {select(row.shot.id); close();}}>Go to shot</Button>
        </div>)}
        {!rows.length && <p className="dim">No shots in this filter.</p>}
      </div>
      {active && <DecisionForm key={active.id + JSON.stringify(readReview(active))} shot={active} apply={(decision, note) => change(p => updateReview(p, active.id, decision, note))}/>}
      <p className="dim small">Review notes travel with the editable project and are included in the CSV. Nothing is sent to a model.</p>
    </div>
  </Dialog>;
}
function DecisionForm({shot, apply}: {shot: Project['shots'][number]; apply(decision: Decision, note: string): void;}) {
  const prior = readReview(shot);
  const [decision, setDecision] = useState<Decision>(prior?.decision ?? 'pending');
  const [note, setNote] = useState(prior?.note ?? '');
  return <div className="stack cine-review-form">
    <strong>{shot.title || 'Untitled shot'}</strong>
    <label className="stack">Decision<select className="input" value={decision} onChange={e => setDecision(e.target.value as Decision)}>
      {decisions.map(value => <option key={value} value={value}>{reviewLabels[value]}</option>)}
    </select></label>
    <label className="stack">Review note<textarea className="input" maxLength={1000} rows={3} value={note} onChange={e => setNote(e.target.value)} /></label>
    <Button tone="lime" onClick={() => apply(decision, note)}>Save review</Button>
  </div>;
}
