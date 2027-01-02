import { sampleClip } from '../../kit/reel.ts';
import { Button, LinkButton, toast } from '@openhiggsfield/ui';
import { projects } from '@openhiggsfield/studio-core';
import { useState } from 'react';
import { filmRoute, type Film } from '../../kit/films.ts';
import { go } from '../../kit/router.ts';
import { STUDIO_HANDLE, STUDIO_NAME, exampleProject } from './credit.ts';
import { CreatorRow } from './explore.tsx';
import { Player } from './player.tsx';

export const exampleRoute = (film: Film) => '#/@' + STUDIO_HANDLE + '/projects/' + film.id;

export function CreatorStrip({ films, profile = false }: { films: Film[]; profile?: boolean }) {
  return <section className="com-creator section" aria-label="Example creator">
    <div className="com-person">
      <img className="com-avatar" src="./mark.svg" alt=""/>
      <div><h2><a href={'#/@' + STUDIO_HANDLE}>{STUDIO_NAME}</a></h2>
        <small className="dim">@{STUDIO_HANDLE} · Example projects</small>
        <p>Short storyboards for trying out framing, movement and pacing.</p>
      </div>
    </div>
    <CreatorRow name={STUDIO_NAME}>{films.map(film => <a key={film.id} className="card" href={profile ? exampleRoute(film) : '#/community/projects/' + film.id}>
      <span className="card-art"><img loading="lazy" src={'./reel/' + film.cover + '.avif'} alt=""/></span>
      <strong>{film.title}</strong><small>{film.shots.length} shots</small>
    </a>)}</CreatorRow>
  </section>;
}

export function ExampleDetail({ film, saved, toggle }: { film: Film; saved: boolean; toggle: (id: string) => void }) {
  const [busy, update] = useState(false);
  const shots = exampleProject(film).shots;
  async function remix() {
    update(true);
    try {
      const copy = exampleProject(film);
      await projects.save(copy);
      go('cinema/' + copy.id);
    } catch (error) { toast((error as Error).message, { bad: true }); }
    finally { update(false); }
  }
  return <article className="com-detail stack">
    <div className="row wrap between">
      <div><h2>{film.title}</h2><a className="dim" href={'#/@' + STUDIO_HANDLE}>Example by {STUDIO_NAME}</a></div>
      <div className="row wrap">
        <Button aria-pressed={saved} onClick={() => toggle(film.id)}>{saved ? 'Remove saved film' : 'Save film'}</Button>
        <Button tone="lime" busy={busy} onClick={() => void remix()}>Remix in Cinema Studio</Button>
      </div>
    </div>
    <Player key={film.id} id={film.id} title={film.title} src={sampleClip(film.cover)}/>
    <p>{film.description}</p>
    <p className="dim">The clip shows the mood. Remix copies the storyboard, camera settings and credit.</p>
    {shots.map((shot, i) => <div className="show-shot panel" key={i}>
      <div><h3>{i + 1} · {shot.title} · {shot.durationSec}s</h3><p>{shot.action}</p></div>
      <div className="row wrap">
        <LinkButton size="small" href={filmRoute(film, i, 'image')}>Create image</LinkButton>
        <LinkButton size="small" href={filmRoute(film, i, 'video')}>Create video</LinkButton>
      </div>
    </div>)}
    <div><LinkButton href="#/community/projects">All projects</LinkButton></div>
  </article>;
}
