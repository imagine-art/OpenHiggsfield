import { Launch } from '../../kit/launch.tsx';
import { STYLES } from '@openhiggsfield/catalog';
import { pixelArt } from '@openhiggsfield/providers';
import { Button, Dialog, SearchBox } from '@openhiggsfield/ui';
import { LayoutGrid, Palette, Pencil, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { PageProps } from '../../features.ts';
import { Dock } from '../../kit/composer.tsx';
import { useDraft } from '../../kit/draft.ts';
import { DrawDialog } from '../../kit/draw.tsx';
import { MediaButton } from '../../kit/media-pick.tsx';
import type { Media } from '../../kit/media.ts';
import { linkedSettings, useLinkedInput } from '../../kit/linked-input.ts';
import { Results, useMade } from '../../kit/results.tsx';
import { stylePhoto } from '../../kit/featured-covers.ts';
import { photosFor } from '../../kit/photos.ts';
import { Art } from '../../kit/scene.tsx';
import { Variations } from './variations.tsx';
import { Trainer } from './train.tsx';
import './image.css';

const IDEAS = [
  ['headshot', 'A naturally lit portrait of a ceramicist in her workshop, fine grain and crisp detail'],
  ['amber-dunes', 'Two hikers on the sharp ridge of a desert dune, long shadows, seen from far away'],
  ['night-crossing', 'A double-decker bus driving through the shallow sea at night, warm light in its windows'],
  ['product-shot', 'A blue steel flask on pale limestone, hard sidelight, a splash of water and a bold shadow'],
] as const;
function StyleDialog({ open, onClose, onPick }: { open: boolean; onClose: () => void; onPick: (id: string) => void }) {
  const [find, setFind] = useState(''); const [group, setGroup] = useState('All'); const groups = ['All', ...new Set(STYLES.map((s) => s.category))]; const list = STYLES.filter((s) => (group === 'All' || s.category === group) && `${s.name} ${s.about}`.toLowerCase().includes(find.toLowerCase()));
  const photos = photosFor(list);
  return <Dialog open={open} onClose={onClose} title="Style" width={860}><div className="stack"><SearchBox value={find} onChange={setFind} label={`Search ${STYLES.length} styles`} /><div className="pills">{groups.map((g) => <button key={g} type="button" className="pill" aria-pressed={g === group} onClick={() => setGroup(g)}>{g}</button>)}</div>{!list.length && <p role="status" className="dim">No matching style. Try another category or clear your search.</p>}<div className="style-grid">{list.map((s, i) => <button key={s.id} type="button" title={s.about} onClick={() => { onPick(s.id); onClose(); }}><Art name={s.name} about={s.about} photo={stylePhoto(s.id) ?? photos[i]} /><span>{s.name}</span></button>)}</div></div></Dialog>;
}
export default function ImagePage({ path, query }: PageProps) {
  const draft = useDraft({ kind: 'image', from: 'image', keep: 'image', initial: linkedSettings(query), prompt: query.get('prompt') ?? '', ...(query.get('model') ? { model: query.get('model')! } : {}) }); const [style, setStyle] = useState(query.get('style') ?? ''); const [choosing, setChoosing] = useState(false); const [all, setAll] = useState(false); const [wall, setWall] = useState<boolean>();
  const [draw, setDraw] = useState<Media>();
  const made = useMade((c) => c.kind === 'image' && (all || c.from === 'image')); const look = useMemo(() => STYLES.find((s) => s.id === style), [style]);
  useLinkedInput(query, draft, ['ref']);
  const sprite = draft.model?.provider === pixelArt.provider;
  const send = () => { setWall(true); void draft.send(!sprite && look && draft.prompt.trim() ? `${draft.prompt.trim()}\n\nStyle: ${look.prompt}` : draft.prompt); };
  const show = wall ?? (made.length > 0 && !query.size);
  const [advanced, setAdvanced] = useState(false);
  if (!advanced && !path.length && !query.size && !made.length) return <Launch draft={draft} expand={() => setAdvanced(true)} />;
  return <div className="image-page">
    <div className="image-top"><Trainer startOpen={query.get('train') === '1'} />{made.length ? <Button size="small" tone="line" onClick={() => setWall(!show)}><LayoutGrid size={13} />{show ? 'Back to start' : `View ${made.length}`}</Button> : <a className="btn btn-line" href="#/assets"><LayoutGrid size={14} />View</a>}</div>
    {show && made.length ? <div className="image-results"><div className="row between" style={{ marginBottom: 14 }}><h1 className="section-title">Your images</h1><Button size="small" tone="plain" onClick={() => setAll(!all)}>{all ? 'Only from this page' : 'Show all images'}</Button></div><Results list={made} /></div>
      : <div className="image-hero center">
        <div className="image-ideas">{(sprite ? [
          ['world-car', 'Red car'], ['ember-tide', 'Orange lighthouse'],
          ['product-shot', 'Blue bottle'], ['violet-gate', 'Purple gate']
        ] as const : IDEAS).map(([cover, idea]) =>
          <button key={cover} type="button" aria-label={`Use prompt · ${idea}`} title={idea} onClick={() => draft.setPrompt(idea)}>
            <img src={`./reel/${cover}.avif`} alt="" />
          </button>)}</div>
        <h1 className="display page-title">Make a picture with<br /><span className="title-lime">{draft.model?.name ?? 'Image Studio'}</span></h1>
        <p>{sprite ? 'Draw a 16 × 16 sprite from English words. First use needs up to 50 MB.' : 'Describe a scene, character or style, or choose an example above.'}</p>
      </div>}
    <div className="dock-place"><Dock draft={draft} before={!sprite && draft.model?.provider!=='launcher-image' && !draft.references.length ? <div><MediaButton accept="image" label="Draw on a picture" onPick={([m]) => setDraw(m)}><Pencil size={14} />Draw on a picture</MediaButton></div> : null} placeholder={sprite ? "Describe an object in up to 12 English words" : "Describe the picture"} onSend={send} extra={<><Variations draft={draft} made={made} resetStyle={() => setStyle('')} />{sprite ? <small className="dim">16 × 16 PNG</small> : look ? <span className="chip"><Palette size={14} /><button type="button" onClick={() => setChoosing(true)}>{look.name}</button><button type="button" aria-label="Remove style" onClick={() => setStyle('')}><X size={13} /></button></span> : <button type="button" className="chip" onClick={() => setChoosing(true)}><Palette size={14} />Style</button>}</>} /></div>
    {draw && <DrawDialog source={draw.blob} close={() => setDraw(undefined)} apply={(drawing, flat) => draft.setReferences([{ ...draw, drawing: flat ? drawing : undefined, flat }])} />}
    <StyleDialog open={choosing} onClose={() => setChoosing(false)} onPick={setStyle} />
  </div>;
}
