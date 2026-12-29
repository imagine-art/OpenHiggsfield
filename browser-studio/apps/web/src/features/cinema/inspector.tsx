import { FRAMINGS, type Element, type Framing, type Project, type Shot } from '@openhiggsfield/contracts';
import { addCoverage, ANGLES, asset, checkContinuity, crossing, editShot, elements, MOODS, moveName, newId, projectPoint, putCue, readCues, removeCharacter, savedAs, saveTake, takesOf, useTake as applyTake, buildPrompt, keep, type Mood } from '@openhiggsfield/studio-core';
import { Button, Field, IconButton, Pick, Range, Segments, toast } from '@openhiggsfield/ui';
import { Bookmark, CircleCheck, Clapperboard, Plus, Trash2, TriangleAlert, UserPlus } from 'lucide-react';
import { useEffect, useState } from 'react';
import { MediaSlot } from '../../kit/media-pick.tsx';
import { picture, type Media } from '../../kit/media.ts';
import { clipLevel } from './playback.ts';
import { useAsset, useLive, useKept } from '../../kit/live.ts';
import { MoveDialog } from '../../kit/move-pick.tsx';

export interface EditProps { project: Project; change: (f: (p: Project) => Project) => void; shot: Shot; select: (id: string) => void }
type Tab = 'shot' | 'cast' | 'acting' | 'coverage' | 'takes' | 'check';
function ShotTab({ project, shot, change }: EditProps) {
  const [moving, setMoving] = useState(false); const set = (patch: Partial<Shot>) => change((p) => editShot(p, shot.id, patch));
  return <div className="stack"><Field label="Name"><input className="input" value={shot.title} onChange={(e) => set({ title: e.target.value })} /></Field><Field label="What happens"><textarea className="input" rows={4} value={shot.action} onChange={(e) => set({ action: e.target.value })} /></Field>
    <div><span className="label">Framing</span><Segments label="Framing" value={shot.framing} options={FRAMINGS.map((f) => [f, f[0]!.toUpperCase() + f.slice(1)] as [Framing, string])} onChange={(framing) => set({ framing })} /></div>
    <button type="button" className="big-row" onClick={() => setMoving(true)}><Clapperboard size={18} /><span className="grow"><small>Camera move</small><strong>{moveName(shot.move)}</strong></span></button><MoveDialog open={moving} onClose={() => setMoving(false)} value={shot.move} onPick={(move) => set({ move })} />
    <Range label="Length" value={shot.durationSec} min={1} max={15} show={`${shot.durationSec} s`} onChange={(durationSec) => set({ durationSec })} /><Range label="How strong the move is" value={shot.speed} min={0.25} max={2} step={0.05} show={`${shot.speed.toFixed(2)}×`} onChange={(speed) => set({ speed })} />
    {shot.videoId && <Range label="Clip volume" value={Math.round(clipLevel(shot) * 100)} min={0} max={100}
      show={Math.round(clipLevel(shot) * 100) + '%'}
      onChange={percent => set({ extras: { ...shot.extras, clipLevel: percent / 100 } })} />}
    <small className="dim">Framing, cast and film setup guide new generations. {shot.videoId
      ? 'Camera directions apply when you make a new clip. Short clips hold their final frame until the cut.'
      : 'Camera moves also animate stills in the movie export.'}</small>
    <div><span className="label">Who is in it</span><div className="row wrap" style={{ marginTop: 6 }}>{project.characters.map((c) => <button key={c.id} type="button" className="pill" aria-pressed={shot.characterIds.includes(c.id)} onClick={() => set({ characterIds: shot.characterIds.includes(c.id) ? shot.characterIds.filter((x) => x !== c.id) : [...shot.characterIds, c.id] })}>{c.name || 'Unnamed'}</button>)}{!project.characters.length && <span className="faint small">Add people in the Cast tab.</span>}</div></div>
    <details className="small dim"><summary>The full prompt</summary><p className="viewer-prompt" style={{ marginTop: 6 }}>{buildPrompt(project, shot)}</p></details></div>;
}
function Portrait({ id, onChange }: { id?: string; onChange: (id?: string) => void }) {
  const url = useAsset(id);
  const [value, setValue] = useState<Media>();
  const [loading, wait] = useState(false);
  useEffect(() => {
    let here = true;
    if (id && url) void asset(id).then(blob => {
      if (here && blob) setValue({ url, blob, assetId: id, name: 'Reference', kind: 'image' });
    });
    return () => { here = false; };
  }, [id, url]);
  async function change(media?: Media) {
    if (!media) { onChange(); return; }
    wait(true);
    try {
      (await picture(media.blob)).close();
      onChange(media.assetId ?? await keep(media.blob, media.name));
    } catch {
      toast('Could not open the portrait. Check the picture and free space, then try again.', { bad: true });
    } finally {
      URL.revokeObjectURL(media.url);
      wait(false);
    }
  }
  return loading ? <span role="status">Opening…</span> : <MediaSlot accept="image" label="Reference"
    value={id && value?.assetId === id ? value : undefined} onChange={m => void change(m)} />;
}
function CastTab({ project, shot, change }: EditProps) {
  const people = useLive(elements.items).filter((e) => e.kind === 'character'); const add = (e?: Element) => { const id = newId('char'); change((p) => ({ ...p, characters: [...p.characters, { id, name: e?.name ?? 'New person', description: e?.about ?? '', wardrobe: e?.wardrobe ?? '', ...(e?.imageIds[0] ? { imageId: e.imageIds[0] } : {}) }], shots: p.shots.map((s) => (s.id === shot.id ? { ...s, characterIds: [...s.characterIds, id] } : s)) })); };
  return <div className="stack">{project.characters.map((c) => { const set = (patch: Partial<typeof c>) => change((p) => ({ ...p, characters: p.characters.map((x) => (x.id === c.id ? { ...x, ...patch } : x)) })); return <div key={c.id} className="cast"><Portrait id={c.imageId} onChange={(imageId) => change((p) => ({ ...p, characters: p.characters.map((x) => { if (x.id !== c.id) return x; const { imageId: _old, ...rest } = x; return imageId ? { ...rest, imageId } : rest; }) }))} /><div className="stack" style={{ gap: 6 }}><div className="row"><input className="input" aria-label="Name" value={c.name} onChange={(e) => set({ name: e.target.value })} /><IconButton label={`Remove ${c.name}`} onClick={() => change((p) => removeCharacter(p, c.id))}><Trash2 size={15} /></IconButton></div><input className="input" aria-label="Looks" placeholder="Age, face, hair" value={c.description} onChange={(e) => set({ description: e.target.value })} /><input className="input" aria-label="Clothes" placeholder="Clothes" value={c.wardrobe} onChange={(e) => set({ wardrobe: e.target.value })} /></div></div>; })}<Button wide onClick={() => add()}><UserPlus size={15} />Add a person</Button>{people.length > 0 && <div className="row wrap">{people.map((e) => <button key={e.id} type="button" className="chip" onClick={() => add(e)}><Plus size={13} />{e.name}</button>)}</div>}</div>;
}
function ActingTab({ project, shot, change }: EditProps) {
  const cast = project.characters.filter((c) => shot.characterIds.includes(c.id)); const [actor, setActor] = useState(cast[0]?.id ?? ''); const [at, setAt] = useState(0); const [mood, setMood] = useState<Mood>('resolve'); const [level, setLevel] = useState(60); const [note, setNote] = useState(''); const cues = readCues(shot); const who = cast.find((c) => c.id === actor) ?? cast[0]; const save = (next: typeof cues) => change((p) => editShot(p, shot.id, { extras: { ...shot.extras, performance: next } }));
  if (!who) return <p className="dim">Put someone in this shot first. Then you can say how they feel, and when.</p>;
  return <div className="stack"><p className="dim small">Feelings change during a shot. Place them on the line and they go into the video prompt.</p><div className="cue-line">{cues.filter((c) => c.actor === who.id).map((c) => <button key={c.at} type="button" title={`${MOODS[c.mood][0]} at ${c.at}%`} style={{ left: `${c.at}%`, background: MOODS[c.mood][1], height: 14 + c.level / 4 }} onClick={() => { setAt(c.at); setMood(c.mood); setLevel(c.level); setNote(c.note); }} />)}</div>{cast.length > 1 && <Pick label="Person" value={who.id} values={cast.map((c) => c.id)} names={Object.fromEntries(cast.map((c) => [c.id, c.name]))} onChange={setActor} />}<Range label="When" value={at} min={0} max={100} show={`${((at * shot.durationSec) / 100).toFixed(1)} s`} onChange={setAt} /><div className="moods">{Object.entries(MOODS).map(([id, [name, colour]]) => <button key={id} type="button" aria-pressed={id === mood} style={{ '--c': colour } as React.CSSProperties} onClick={() => setMood(id as Mood)}>{name}</button>)}</div><Range label="How much" value={level} min={1} max={100} onChange={setLevel} /><Field label="In your own words (optional)"><input className="input" value={note} placeholder={MOODS[mood][2]} onChange={(e) => setNote(e.target.value)} /></Field><div className="row"><Button tone="lime" onClick={() => save(putCue(cues, { actor: who.id, at, mood, level, note }))}>Set</Button>{cues.some((c) => c.actor === who.id && c.at === at) && <Button tone="line" onClick={() => save(cues.filter((c) => c.actor !== who.id || c.at !== at))}>Remove</Button>}</div></div>;
}
function CoverageTab({ shot, change }: EditProps) {
  const [picked, setPicked] = useState<number[]>([]);
  return <div className="stack"><p className="dim small">Two people, nine camera places. Pick the ones you want and they are added after this shot. A red mark means the cut jumps over the line between them.</p><div className="coverage">{ANGLES.map((a, i) => { const A = projectPoint(a, -1, 1.6); const B = projectPoint(a, 1, 1.6); const jump = crossing(0, a.angle) === 'crosses axis'; return <button key={a.title} type="button" aria-pressed={picked.includes(i)} onClick={() => setPicked(picked.includes(i) ? picked.filter((x) => x !== i) : [...picked, i])}><svg viewBox="0 0 240 135" aria-hidden>{[[A, '#d1fe17', -1], [B, '#8ab4ff', 1]].map(([p, colour, x]) => { const q = p as typeof A; if (q.depth < 0.2) return null; const foot = projectPoint(a, x as number, 0); const r = Math.min(60, q.scale * 0.14); return <g key={x as number} fill={colour as string}><circle cx={q.x} cy={q.y} r={r} /><path d={`M${q.x - r * 1.6} ${foot.y} L${q.x - r * 1.5} ${q.y + r * 1.8} Q${q.x} ${q.y + r * 0.9} ${q.x + r * 1.5} ${q.y + r * 1.8} L${q.x + r * 1.6} ${foot.y}Z`} opacity=".8" /></g>; })}</svg><small>{a.title}{jump && <i />}</small></button>; })}</div><Button tone="lime" disabled={!picked.length} onClick={() => { change((p) => addCoverage(p, shot.id, picked.sort((a, b) => a - b).map((i) => ANGLES[i]!))); toast(`${picked.length} shots added.`); setPicked([]); }}>Add {picked.length || ''} shots</Button></div>;
}
function TakesTab({ shot, change }: EditProps) { const takes = takesOf(shot); const now = savedAs(shot); return <div className="stack"><p className="dim small">Keep a version before you change it. Going back never loses the current one.</p><Button disabled={Boolean(now)} onClick={() => change((p) => ({ ...p, shots: p.shots.map((s) => (s.id === shot.id ? saveTake(s) : s)) }))}><Bookmark size={15} />{now ? `Saved as ${now.label}` : 'Keep this take'}</Button>{takes.map((t) => <div key={t.id} className="big-row"><span className="grow"><strong>{t.label}</strong><small className="cut">{t.framing}, {moveName(t.move)}, {t.durationSec} s{t.videoId ? ', clip' : t.imageId ? ', picture' : t.guideId ? ', 3D guide' : ''}</small></span><Button size="small" disabled={now?.id === t.id} onClick={() => change((p) => ({ ...p, shots: p.shots.map((s) => (s.id === shot.id ? applyTake(s, t.id) : s)) }))}>Use</Button></div>)}</div>; }
function CheckTab({ project, select, open }: EditProps & { open: (tab: Tab) => void }) {
  const issues = checkContinuity(project);
  return <div className="stack">{issues.length ? issues.map((issue, index) =>
    <button key={index} type="button" className="issue" onClick={() => {
      if (issue.shotId) select(issue.shotId);
      open(issue.shotId ? 'shot' : 'cast');
    }}><TriangleAlert size={14} />{issue.message}</button>) :
    <p className="row"><CircleCheck size={16} color="var(--good)" />Nothing stands out.</p>}
  </div>;
}
export function useInspectorTab(id: string, saved: unknown) {
  const valid = (value: unknown): value is Tab =>
    typeof value === 'string' && ['shot', 'cast', 'acting', 'coverage', 'takes', 'check'].includes(value);
  const [tab, setTab] = useKept<Tab>('cinema.inspector.' + id, valid(saved) ? saved : 'shot');
  return { tab: valid(tab) ? tab : 'shot' as Tab, setTab };
}
export function Inspector(props: EditProps & ReturnType<typeof useInspectorTab>) {
  const { tab, setTab } = props;
  const issues = checkContinuity(props.project).length;
  const Body = { shot: ShotTab, cast: CastTab, acting: ActingTab, coverage: CoverageTab, takes: TakesTab, check: CheckTab }[tab];
  return <>
    <Segments label="Shot tools" look="tabs" value={tab} options={[['shot', 'Shot'], ['cast', 'Cast'], ['acting', 'Acting'],
      ['coverage', 'Angles'], ['takes', 'Takes'], ['check', `Check${issues ? ` ${issues}` : ''}`]]} onChange={setTab} />
    <div className="inspect-body" key={props.shot.id + tab}><Body {...props} open={setTab} /></div>
  </>;
}
