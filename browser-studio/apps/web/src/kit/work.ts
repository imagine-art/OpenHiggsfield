import { edits, flows, projects } from '@openhiggsfield/studio-core';
import { useMemo } from 'react';
import { useLive } from './live.ts';

export interface Work {
  name: string;
  about: string;
  href: string;
  kind: 'Film' | 'Edit' | 'Canvas';
  updatedAt: number;
  cover?: string;
  video?: boolean;
}

export function useWork(): Work[] {
  const films = useLive(projects.items);
  const timelines = useLive(edits.items);
  const canvases = useLive(flows.items);
  return useMemo(() => [
    ...films.map((p): Work => {
      const shot = p.shots.find(s => s.imageId || s.videoId || s.guideId);
      return { kind: 'Film', href: '#/cinema/' + encodeURIComponent(p.id), name: p.title || 'Untitled film',
        about: p.shots.length + ' shots · ' + Math.round(p.shots.reduce((sum, s) => sum + s.durationSec, 0) * 100) / 100 + 's · ' + p.aspect,
        updatedAt: p.updatedAt, cover: shot?.imageId || shot?.guideId || shot?.videoId,
        video: !!shot?.videoId && !shot.imageId && !shot.guideId };
    }),
    ...timelines.map((e): Work => ({ kind: 'Edit', name: e.name || 'Untitled edit', href: '#/editor/' + encodeURIComponent(e.id),
      about: (e.room?.clips ?? e.clips.length) + ' clips · ' + e.aspect, updatedAt: e.updatedAt, cover: e.clips[0]?.assetId, video: e.clips[0]?.kind === 'video' })),
    ...canvases.map((f): Work => ({ kind: 'Canvas', name: f.name || 'Untitled canvas', href: '#/canvas/' + encodeURIComponent(f.id),
      about: f.nodes.length + ' nodes · ' + f.edges.length + ' links', updatedAt: f.updatedAt }))
  ].sort((a, b) => b.updatedAt - a.updatedAt), [films, timelines, canvases]);
}
