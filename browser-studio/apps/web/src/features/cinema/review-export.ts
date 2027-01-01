import type { Project } from '@openhiggsfield/contracts';
import { reviewRows, type ReviewStatus } from './review-model.ts';

export const reviewLabels: Record<ReviewStatus, string> = {
  pending: 'Not reviewed', changes: 'Changes requested', approved: 'Approved', stale: 'Changed since review',
};

// Spreadsheet programs interpret a leading formula marker even inside CSV quotes.
function cell(value: string | number) {
  let text = String(value);
  if (typeof value === 'string' && /^[\s\uFEFF]*[=+@-]/u.test(text)) text = "'" + text;
  return '"' + text.replaceAll('"', '""') + '"';
}

/** Plain review handoff, never project media, credentials or generation prompts. */
export function reviewCsv(project: Project) {
  const rows = [
    ['Shot', 'Title', 'Start (seconds)', 'End (seconds)', 'Review status', 'Review note'],
    ...reviewRows(project).map(row => [row.number, row.shot.title, row.start, row.end, reviewLabels[row.status], row.note]),
  ];
  return rows.map(row => row.map(cell).join(',')).join('\r\n') + '\r\n';
}
