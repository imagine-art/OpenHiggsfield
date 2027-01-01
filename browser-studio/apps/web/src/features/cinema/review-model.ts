import type { Project, Shot } from '@openhiggsfield/contracts';

export const decisions = ['pending', 'changes', 'approved'] as const;
export type Decision = typeof decisions[number];
export type ReviewStatus = Decision | 'stale';
export interface ShotReview { decision: Decision; note: string; snapshot: string; }
const key = 'cinemaReview';

/** A review is evidence about the actual creative inputs and take, not just a shot ID. */
export function reviewSnapshot(project: Project, shot: Shot): string {
  const cast = shot.characterIds.map(id => project.characters.find(c => c.id === id) ?? {id});
  return JSON.stringify([shot.id, shot.title, shot.action, shot.durationSec, shot.framing, shot.move,
    shot.speed, shot.imageId ?? null, shot.videoId ?? null, shot.guideId ?? null, shot.blocking ?? null,
    project.aspect, project.look, project.setup, cast]);
}

export function readReview(shot: Shot): ShotReview | undefined {
  const value = shot.extras[key];
  if (!value || typeof value !== 'object') return;
  const r = value as Partial<ShotReview>;
  if (!decisions.includes(r.decision as Decision) || typeof r.note !== 'string' || typeof r.snapshot !== 'string') return;
  return { decision: r.decision!, note: r.note.slice(0, 1000), snapshot: r.snapshot };
}

export function shotStatus(project: Project, shot: Shot): ReviewStatus {
  const review = readReview(shot);
  if (!review || review.decision === 'pending') return 'pending';
  return review.snapshot === reviewSnapshot(project, shot) ? review.decision : 'stale';
}

export function updateReview(project: Project, id: string, decision: Decision, note: string): Project {
  const shot = project.shots.find(s => s.id === id);
  if (!shot || !decisions.includes(decision)) return project;
  const review: ShotReview = {decision, note: note.trim().slice(0, 1000), snapshot: reviewSnapshot(project, shot)};
  const prior = readReview(shot);
  if (prior && prior.decision === review.decision && prior.note === review.note && prior.snapshot === review.snapshot) return project;
  return {...project, shots: project.shots.map(s => s.id === id ? {...s, extras: {...s.extras, [key]: review}} : s)};
}

export function reviewRows(project: Project) {
  let start = 0;
  return project.shots.map((shot, i) => {
    const row = {shot, number: i + 1, start, end: start + shot.durationSec, status: shotStatus(project, shot), note: readReview(shot)?.note ?? ''};
    start = row.end;
    return row;
  });
}
export function reviewTotals(project: Project) {
  const totals: Record<ReviewStatus, number> = {pending: 0, changes: 0, approved: 0, stale: 0};
  for (const shot of project.shots) totals[shotStatus(project, shot)]++;
  return totals;
}

/** Track approved running time, not just shot count; a long unresolved shot can dominate the cut. */
export function reviewRuntime(project: Project) {
  const seconds: Record<ReviewStatus, number> = {pending: 0, changes: 0, approved: 0, stale: 0};
  for (const shot of project.shots) {
    seconds[shotStatus(project, shot)] += shot.durationSec;
  }
  const total = Object.values(seconds).reduce((sum, value) => sum + value, 0);
  return {seconds, total, approvedPercent: total ? Math.round(100 * seconds.approved / total) : 0};
}
export function nextUnreviewed(project: Project, currentId: string) {
  const start = project.shots.findIndex(shot => shot.id === currentId) + 1;
  const ordered = [...project.shots.slice(start), ...project.shots.slice(0, start)];
  return ordered.find(shot => shotStatus(project, shot) !== 'approved')?.id;
}
