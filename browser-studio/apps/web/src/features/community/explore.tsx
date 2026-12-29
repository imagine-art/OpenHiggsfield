import { LinkButton } from '@openhiggsfield/ui';
import { Children, type ReactNode } from 'react';
import { filmRoute, type Film } from '../../kit/films.ts';
import { useKept } from '../../kit/live.ts';
import { ShowcaseFeed } from '../../vendor/community-rosesfield/explore-sections.tsx';
import { exploreCellsOf } from '../../vendor/community-rosesfield/explore-view.ts';
import { MediaFeed } from '../../vendor/community-rosesfield/media-feed.tsx';
import { useAvailableWidth } from '../../vendor/community-rosesfield/tile-columns.ts';
import { tileSizes } from '../../vendor/community-rosesfield/tile-scale.ts';

// Keep source links and permission checks in the studio. Explore arranges the supplied cards.
export function CreatorRow({ name, children }: { name: string; children: ReactNode }) {
  const [measure, width] = useAvailableWidth();
  return <div ref={measure} className="com-strip-cards">
    <MediaFeed key={Children.count(children)} label={'Projects by ' + name} layout="row"
      cellWidth={Math.min(280, Math.floor(width * .75) || 228)}
      rowLabels={{ previous: 'Previous project by ' + name, next: 'Next project by ' + name }}>
      {children}
    </MediaFeed>
  </div>;
}

function useGallery(label: string) {
  const [measure, width] = useAvailableWidth();
  const [large, enlarge] = useKept('community.large.' + label, false);
  const { feed } = exploreCellsOf(width, large ? tileSizes.max : tileSizes.start, width >= 660);
  const control = <label className="com-size small">
    <input type="checkbox" checked={large} onChange={e => enlarge(e.target.checked)}/>
    Large previews
  </label>;
  return { measure, control, feed };
}

export function PostGallery({ label, children }: { label: string; children: ReactNode }) {
  const { measure, control, feed } = useGallery('posts');
  return <div ref={measure}>
    <MediaFeed label={label} cellWidth={feed} header={control}>{children}</MediaFeed>
  </div>;
}

export function ShotGallery({ shots }: { shots: { f: Film; action: string; index: number }[] }) {
  const { measure, control, feed } = useGallery('examples');
  const entries = shots.map(({ f, action, index }) => ({
    group: f.id,
    card: <article className="com-idea stack" key={f.id + '-' + index}>
      <a href={'#/community/projects/' + f.id} aria-label={'Open ' + f.title}>
        <img loading="lazy" src={'./reel/' + f.cover + '.jpg'} alt=""/>
      </a>
      <h3>{f.title} · {index + 1}</h3><p className="dim">{action}</p>
      <div className="row wrap">
        <LinkButton size="small" href={filmRoute(f, index, 'image')}>Create image</LinkButton>
        <LinkButton size="small" href={filmRoute(f, index, 'video')}>Create video</LinkButton>
      </div>
    </article>
  }));
  return <div ref={measure} className="section">
    <ShowcaseFeed label="Shot ideas" entries={entries} cellWidth={feed} header={
      <div className="section-head">
        <div><h2>Shot ideas</h2><p>Use a shot prompt and its camera settings. Posters illustrate each story.</p></div>
        {control}
      </div>
    }/>
  </div>;
}
