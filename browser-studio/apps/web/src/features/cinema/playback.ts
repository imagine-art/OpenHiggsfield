import type { Project, Shot } from '@openhiggsfield/contracts';
import { moveId, poseAt } from '@openhiggsfield/catalog';
import { addClip, newEdit } from '@openhiggsfield/studio-core';
import { centered } from '../../kit/framing.tsx';

export function clipLevel(shot: Shot) {
  const level = shot.extras.clipLevel;
  return typeof level === 'number' && Number.isFinite(level) ? Math.min(1, Math.max(0, level)) : 1;
}

/** Percentages of the displayed frame, shared by the player and downloaded movie. */
export function cameraPose(shot: Shot, t: number) {
  const p = poseAt(moveId(shot.move), t, shot.speed);
  const zoom = Math.max(1.06, (1.12 + Math.max(-0.05, p.forward) * .7) / p.zoom);
  const x = Math.max(-4, Math.min(4, -p.side * 12 - p.orbit * .12 - p.pan * .4));
  const y = Math.max(-4, Math.min(4, p.up * 12 + p.lift * .1 + p.tilt * .4));
  return { zoom, x, y, angle: p.roll * .6 };
}

export function filmTimeline(project: Project) {
  let edit = newEdit(project.title);
  for (const [index, shot] of project.shots.entries()) {
    const assetId = shot.videoId ?? shot.imageId ?? shot.guideId;
    if (!assetId) throw Error('Add a picture or a clip to shot ' + (index + 1) + ' first. Stand-ins stay out of your movie.');
    edit = addClip(edit, { assetId, kind: shot.videoId ? 'video' : 'image', name: shot.title,
      length: shot.durationSec, full: shot.videoId ? shot.durationSec : 60, framing: centered });
    if (shot.videoId) edit.clips[index]!.volume = clipLevel(shot);
  }
  if (!edit.clips.length) throw Error('Add a shot with a photo or a clip first.');
  return { ...edit, aspect: project.aspect };
}
