import type { Creation } from '@openhiggsfield/contracts';
import { creations } from '@openhiggsfield/studio-core';
import { Button, Segments, toast } from '@openhiggsfield/ui';
import { useAsset, useLive } from '../../kit/live.ts';
import { MediaButton } from '../../kit/media-pick.tsx';
import type { Media } from '../../kit/media.ts';
import { Pic, reportReference } from '../../kit/reference-book.tsx';
import { libraryReference } from '../../kit/reference-media.ts';
import { reviewShot, type Cast, type ShotReview } from './cast.ts';

function Comparison({ shot, change, remove }: { shot:ShotReview; change:(v:ShotReview) => void; remove:() => void }) {
  const link = useAsset(shot.assetId);
  return <div className="stack cast-review">
    <div className="cast-pair">
      <figure><Pic id={shot.reference} alt="Reference" /><figcaption>Reference</figcaption></figure>
      <figure>{link && (shot.kind === 'video' ? <video controls playsInline preload="metadata" src={link}/> : <img src={link} alt="Shot"/>)}
        <figcaption>Shot</figcaption></figure>
    </div>
    <Segments label="Does the shot match?" value={shot.verdict} onChange={verdict => change({ ...shot, verdict })}
      options={[['review','To review'], ['match','Matches'], ['different','Different']]}/>
    <input className="input" value={shot.note} aria-label="Review note" placeholder="Details to keep or change" onChange={e => change({ ...shot, note:e.target.value })}/>
    <Button size="small" tone="plain" onClick={remove}>Remove comparison</Button>
  </div>;
}

export function Reviews({ cast, update }: { cast: Cast; update:(next:Cast,field?:string) => void }) {
  const list = useLive(creations.items);
  const reviews = cast.reviews ?? [];
  const sheets = cast.sheets ?? [];
  const pending = list.filter(c => c.status === 'done' && c.assetId && c.kind !== 'audio' && c.from.startsWith('character/' + cast.id + '/') &&
    !reviews.some(r => r.id === c.id) && !sheets.includes(c.assetId));
  function attach(item: Creation) {
    try {
      const referenceSource = item.sourceIds?.[0] ? creations.find(item.sourceIds[0]) : undefined;
      const generated = item.from.startsWith('character/' + cast.id + '/');
      const original = (generated ? referenceSource?.assetId : undefined) ?? cast.imageIds[0];
      if (!original) throw Error('Add a reference picture first.');
      const source = creations.items.get().find(c => c.assetId === original);
      const shot = reviewShot(item, original, source?.id);
      if (reviews.some(r => r.id === shot.id && r.reference === original)) throw Error('This shot is already in the review.');
      update({ ...cast, reviews:[shot, ...reviews] });
    } catch (error) { reportReference(error as Error); }
  }
  async function pick(media: Media) {
    try { attach(await libraryReference(media, 'character-review')); }
    catch (error) { toast((error as Error).message, { bad:true }); }
    finally { URL.revokeObjectURL(media.url); }
  }
  return <section className="stack">
    <h3>Check consistency</h3>
    <p className="dim small">Compare the face, clothing and details against the original. Save to keep your decisions with this version.</p>
    {pending.length > 0 && <div className="cast-candidates">{pending.map(item => {
      const sheet = item.from.endsWith('/sheet');
      return <button key={item.id} type="button" onClick={() => sheet
        ? update({ ...cast, sheets:[item.assetId!, ...sheets] }) : attach(item)}>
        <Pic id={item.assetId!} alt={item.prompt}/>{sheet ? 'Pin sheet' : 'Compare shot'}
      </button>;
    })}</div>}
    {cast.imageIds.length > 0 && <div className="row wrap">
      <MediaButton label="Compare a picture" accept="image" onPick={([m]) => m && void pick(m)}>Compare a picture</MediaButton>
      <MediaButton label="Compare a clip" accept="video" onPick={([m]) => m && void pick(m)}>Compare a clip</MediaButton>
    </div>}
    {reviews.map((r,i) => <Comparison key={r.id+'/'+r.reference} shot={r}
      change={next => update({ ...cast, reviews:reviews.with(i,next) }, r.verdict === next.verdict ? r.id : '')}
      remove={() => update({ ...cast, reviews:reviews.filter((_,n) => n !== i) })} />)}
  </section>;
}
