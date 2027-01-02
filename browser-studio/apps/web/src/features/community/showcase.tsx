import { sampleClip } from '../../kit/reel.ts';
import { projects } from '@openhiggsfield/studio-core';
import { Button, Dialog, Empty, IconButton, LinkButton, toast } from '@openhiggsfield/ui';
import { ChevronLeft, ChevronRight, Heart, Play } from 'lucide-react';
import { useState } from 'react';
import { filmRoute, type Film } from '../../kit/films.ts';
import { exampleProject, STUDIO_NAME } from './credit.ts';
import { exampleRoute } from './directory.tsx';
import { Player } from './player.tsx';
import { go } from '../../kit/router.ts';

export function Showcase({ films, saved, toggle }: { films: Film[]; saved: string[]; toggle: (id: string) => void }) {
  const [selected, choose] = useState('');
  const [preview, watch] = useState(false);
  const [busy, saving] = useState(false);
  const first = films.find(f => f.id === selected) ?? films[0];
  if (!first) return <Empty title="No matching films">Try a different search or save a film from Community.</Empty>;
  const film = first;
  const index = films.indexOf(film);
  const nearby = (step: number) => films[(index + step + films.length) % films.length]!;
  const liked = saved.includes(film.id);
  async function remix() {
    saving(true);
    try {
      const project = exampleProject(film);
      await projects.save(project);
      go('cinema/' + project.id);
    } catch (e) { toast((e as Error).message, { bad: true }); }
    finally { saving(false); }
  }
  return <section className="showcase" aria-label="Featured films">
    <div className="show-stage">
      {films.length > 1 && ([-1, 1] as const).map(direction => <button type="button" key={direction}
        className={direction === 1 ? 'show-next' : 'show-prev'} aria-label={direction === 1 ? 'Next film' : 'Previous film'}
        onClick={() => choose(nearby(direction).id)}>
        <img alt="" src={'./reel/' + nearby(direction).cover + '.avif'}/>
        {direction === 1 ? <ChevronRight/> : <ChevronLeft/>}
      </button>)}
      <div className="show-feature">
        <video key={film.id} muted loop playsInline autoPlay={!matchMedia('(prefers-reduced-motion: reduce)').matches}
          poster={'./reel/' + film.cover + '.avif'} src={sampleClip(film.cover)}/>
        <span>Watch a film and make it your own</span>
        <div className="show-description" aria-live="polite">
          <h2>{film.title}</h2><p>{film.description}</p>
          <div className="row">
            <Button tone="white" onClick={() => watch(true)}><Play size={16} fill="currentColor"/>Watch &amp; Explore</Button>
            <IconButton label={liked ? 'Remove saved film' : 'Save film'} aria-pressed={liked} onClick={() => toggle(film.id)}>
              <Heart size={19} fill={liked ? 'currentColor' : 'none'}/>
            </IconButton>
          </div>
        </div>
      </div>
    </div>
    <div className="show-picks">{films.map(item => <button key={item.id} type="button" aria-label={item.title} aria-pressed={film === item} onClick={() => choose(item.id)}>
      <img alt="" src={'./reel/' + item.cover + '.avif'}/>{film === item && <span>{item.title}</span>}
    </button>)}</div>
    <Dialog open={preview} title={film.title} onClose={() => watch(false)} width={820}>
      <div className="stack">
        <Player key={film.id} id={film.id} title={film.title} src={sampleClip(film.cover)}/>
        <a className="com-credit" href={exampleRoute(film)} onClick={() => watch(false)}>View project by {STUDIO_NAME}</a>
        <p className="dim">The preview illustrates the mood. Remix the three-shot storyboard in Cinema Studio or recreate one shot in Video.</p>
        <Button tone="lime" busy={busy} onClick={() => void remix()}>Remix in Cinema Studio</Button>
        {film.shots.map((action, i) => <div key={action} className="show-shot">
          <span>{i + 1}. {action}</span><LinkButton size="small" href={filmRoute(film, i, 'video')}>Recreate shot {i + 1}</LinkButton>
        </div>)}
      </div>
    </Dialog>
  </section>;
}
