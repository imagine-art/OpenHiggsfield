import type { FocusEvent, MouseEvent } from 'react';
import { sampleClip } from '../../kit/reel.ts';
import type { movieCases } from '../../kit/guide-data.ts';

type Clip = typeof movieCases[number][1];

export function ClipPreview({ id }: { id: Clip }) {
  return <video muted playsInline loop preload="none" aria-hidden="true"
    poster={'./reel/' + id + '.avif'} src={sampleClip(id)}/>;
}

function play(event: MouseEvent | FocusEvent) {
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches)
    void event.currentTarget.querySelector('video')?.play().catch(error => {
      if (error?.name !== 'AbortError') console.warn('This preview could not play.', error);
    });
}
function pause(event: MouseEvent | FocusEvent) {
  event.currentTarget.querySelector('video')?.pause();
}
export const previewEvents = { onMouseEnter: play, onMouseLeave: pause, onFocus: play, onBlur: pause };
