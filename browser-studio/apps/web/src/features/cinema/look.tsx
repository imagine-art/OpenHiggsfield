import { APERTURES, CAMERAS, ERAS, FOCALS, GENRES, LENSES, LIGHTS, PALETTES, setupOption, TEMPOS, type Option, type SetupKey } from '@openhiggsfield/catalog';
import type { Look } from '@openhiggsfield/contracts';
import { mainColours } from '@openhiggsfield/studio-core';
import { Button, Dialog, Segments, toast } from '@openhiggsfield/ui';
import { Aperture, Camera, Clapperboard, Lightbulb, Palette, Pipette } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { MediaButton } from '../../kit/media-pick.tsx';
import { picture } from '../../kit/media.ts';
import { MoveGrid } from '../../kit/move-pick.tsx';
import { Art } from '../../kit/scene.tsx';

/** A column that snaps to one choice, like a ring on a lens. */
function Wheel({ label, options, value, onChange }: { label: string; options: Option[]; value: string; onChange: (id: string) => void }) {
  const box = useRef<HTMLDivElement>(null); const timer = useRef(0); const all: Option[] = [{ id: '', name: 'Any', note: 'The model decides', prompt: '' }, ...options]; const at = Math.max(0, all.findIndex((o) => o.id === value)); const H = 74;
  const current = useRef({ value, onChange });
  useEffect(() => { current.current = { value, onChange }; }, [value, onChange]);
  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => { const el = box.current; if (el && Math.abs(el.scrollTop - at * H) > 2) el.scrollTo({ top: at * H, behavior: 'smooth' }); }, [at]);
  return <div className="wheel"><span className="label">{label}</span><div ref={box} role="listbox" aria-label={label} tabIndex={0} onKeyDown={(e) => { const by = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0; if (by) { e.preventDefault(); const next = all[Math.min(all.length - 1, Math.max(0, at + by))]!; onChange(next.id); } }} onScroll={(e) => { const el = e.currentTarget; clearTimeout(timer.current); timer.current = window.setTimeout(() => { const next = all[Math.round(el.scrollTop / H)]; if (next && next.id !== current.current.value) current.current.onChange(next.id); }, 130); }}>{all.map((o) => <button key={o.id} type="button" tabIndex={-1} role="option" aria-selected={o.id === all[at]!.id} onClick={() => onChange(o.id)}><strong>{o.name}</strong><small>{o.note}</small></button>)}</div></div>;
}
type Panel = 'film' | 'camera' | 'palette' | 'light';
const Tiles = ({ options, value, onPick, art }: { options: Option[]; value: string; onPick: (id: string) => void; art?: boolean }) => <div className={art ? 'look-tiles art-tiles' : 'look-tiles'}>{options.map((o) => <button key={o.id} type="button" aria-pressed={o.id === value} onClick={() => onPick(o.id === value ? '' : o.id)}>{art && <Art name={`${o.id} light portrait`} about="portrait face" />}<strong>{o.name}</strong><small>{o.note}</small></button>)}</div>;
/** The row under the title: film setup, camera, colours, light. */
export function LookBar({ value, onChange, move, onMove, words, onWords }: { value: Look; onChange: (l: Look) => void; move?: string; onMove?: (id: string) => void; words?: string; onWords?: (w: string) => void }) {
  const [open, setOpen] = useState<Panel>(); const [tab, setTab] = useState<'setup' | 'move'>('setup'); const [film, setFilm] = useState<'genre' | 'era' | 'tempo'>('genre'); const set = (key: SetupKey, id: string) => onChange({ ...value, [key]: id }); const names = (keys: SetupKey[]) => keys.flatMap((k) => { const o = value[k] ? setupOption(k, value[k]) : undefined; return o ? [o.name] : []; }).join(' · ');
  const fromPicture = async (blob: Blob) => {
    let image: ImageBitmap | undefined;
    try {
      image = await picture(blob);
      const sample = document.createElement('canvas');
      const scale = 160 / Math.max(image.width, image.height);
      sample.width = Math.max(1, Math.round(image.width * scale));
      sample.height = Math.max(1, Math.round(image.height * scale));
      const context = sample.getContext('2d');
      if (!context) throw Error('Close other tabs and try again.');
      context.drawImage(image, 0, 0, sample.width, sample.height);
      const colours = mainColours(context.getImageData(0, 0, sample.width, sample.height).data, 5);
      if (!colours.length) throw Error('Choose a picture with visible colours.');
      onWords?.([words, 'Colours: ' + colours.join(', ')].filter(Boolean).join('. '));
      toast('Colours added to the look of this film.');
      setOpen(undefined);
    } catch (e) { toast((e as Error).message, { bad: true }); }
    finally { image?.close(); }
  };
  const items: [Panel, string, typeof Camera, string][] = [['film', 'Film setup', Clapperboard, names(['genre', 'era', 'tempo'])], ['camera', 'Camera', Camera, names(['camera', 'lens', 'focal', 'aperture'])], ['palette', 'Colour palette', Palette, names(['palette'])], ['light', 'Lighting', Lightbulb, names(['lighting'])]];
  return <><div className="look-bar">{items.map(([id, name, Icon, now]) => <button key={id} type="button" onClick={() => setOpen(id)} data-on={now ? '' : undefined}><Icon size={16} /><span><strong>{name}</strong><small>{now || 'Any'}</small></span></button>)}</div>
    <Dialog open={open === 'camera'} onClose={() => setOpen(undefined)} title="Camera" width={710}><div className="stack">{onMove && <Segments label="Camera" value={tab} options={[['setup', 'Setup'], ['move', 'Movement']]} onChange={setTab} />}{tab === 'setup' || !onMove ? <><div className="wheels"><Wheel label="Camera" options={CAMERAS} value={value.camera} onChange={(id) => set('camera', id)} /><Wheel label="Lens" options={LENSES} value={value.lens} onChange={(id) => set('lens', id)} /><Wheel label="Focal length" options={FOCALS} value={value.focal} onChange={(id) => set('focal', id)} /><Wheel label="Aperture" options={APERTURES} value={value.aperture} onChange={(id) => set('aperture', id)} /></div><div className="row"><Aperture size={16} className="faint" /><span className="dim small grow">{names(['camera', 'lens', 'focal', 'aperture']) || 'Turn a ring to choose.'}</span><Button tone="lime" onClick={() => setOpen(undefined)}>Done</Button></div></> : <MoveGrid {...(move ? { value: move } : {})} onPick={(id) => { onMove(id); setOpen(undefined); }} />}</div></Dialog>
    <Dialog open={open === 'film'} onClose={() => setOpen(undefined)} title="Film setup" width={710}><div className="stack"><Segments label="Setup" value={film} options={[['genre', 'Genre'], ['era', 'Era'], ['tempo', 'Tempo']]} onChange={setFilm} /><Tiles options={{ genre: GENRES, era: ERAS, tempo: TEMPOS }[film]} value={value[film]} onPick={(id) => set(film, id)} /></div></Dialog>
    <Dialog open={open === 'palette'} onClose={() => setOpen(undefined)} title="Colour palette" width={710}><div className="palettes">{onWords && <MediaButton accept="image" label="Take colours from a picture" className="palette-new" onPick={([m]) => m && void fromPicture(m.blob).finally(() => URL.revokeObjectURL(m.url))}><Pipette size={18} /><strong>From a picture</strong></MediaButton>}{PALETTES.map((p) => <button key={p.id} type="button" aria-pressed={p.id === value.palette} onClick={() => set('palette', p.id === value.palette ? '' : p.id)}><span>{p.colours.map((c) => <i key={c} style={{ background: c }} />)}</span><strong>{p.name}</strong></button>)}</div></Dialog>
    <Dialog open={open === 'light'} onClose={() => setOpen(undefined)} title="Lighting" width={760}><Tiles art options={LIGHTS} value={value.lighting} onPick={(id) => set('lighting', id)} /></Dialog></>;
}
