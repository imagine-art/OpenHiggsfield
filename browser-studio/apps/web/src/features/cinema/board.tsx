import type { Creation, Project } from '@openhiggsfield/contracts';
import { asset, creations, isRunning, stop, breakdown, buildPrompt, editShot, exportBundle, keep, moveShot, moveName, newId, newShot, positionAt, projects, projectSources, recordTake, removeShot, shotDrawing, withDrawing, toCsv, toMarkdown } from '@openhiggsfield/studio-core';
import { Button, Dialog, Empty, IconButton, MenuItem, Pick, Pop, toast } from '@openhiggsfield/ui';
import { ArrowLeft, ArrowRight, Box, Camera, Copy, Download, FileJson, Film, ImageIcon, Pause, Play, Plus, Undo2, Redo2, Scissors, Sheet, Text, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { CountStepper, SettingChips } from '../../kit/composer.tsx';
import { DrawButton } from '../../kit/draw.tsx';
import { useDraft } from '../../kit/draft.ts';
import { inspectSharedMedia } from '../../kit/duration.ts';
import { IncludedFiles, type FileReview } from '../../kit/included-files.tsx';
import { MediaButton } from '../../kit/media-pick.tsx';
import { clock, save } from '../../kit/media.ts';
import { cameraClip } from '../../kit/local.ts';
import { ModelChip } from '../../kit/model-pick.tsx';
import { go } from '../../kit/router.ts';
import { useFilmHistory } from './history.ts';
import { askForSource, isOn } from '../../kit/studio.ts';
import { useAsset, useKept, useLive } from '../../kit/live.ts';
import { Previz } from './previz.tsx';
import { shotPictures } from './shot-pictures.ts';
import { Inspector, useInspectorTab } from './inspector.tsx';
import { LookBar } from './look.tsx';
import { ReviewPanel } from './review-panel.tsx';
import { ShotView } from './shot-view.tsx';
import { letter } from '../../kit/shortcut.ts';

export function Board({ project }: { project: Project }) {
  const latest = useRef(project);
  const [reviewing, setReviewing] = useState(false);
  const [blocking, setBlocking] = useState(false);
  const [progress, setProgress] = useState<number>();
  const [preparing, setPreparing] = useState(false);
  const movie = useRef<AbortController | null>(null);
  const cameras = useRef(new Map<string, AbortController>());
  const [pending, setPending] = useState(false);
  const [problem, setProblem] = useState(false);
  // Imported films have a new ID. Seed their local controls from the archived view.
  const resume = project.extras.cinemaView as { shot?: unknown; time?: unknown; make?: unknown; tab?: unknown } | undefined;
  const inspector = useInspectorTab(project.id, resume?.tab);
  const [make, setMake] = useKept<'image' | 'video'>('cinema.make.' + project.id, resume?.make === 'video' ? 'video' : 'image');
  const first = project.shots.find(s => s.id === resume?.shot) ?? project.shots[0];
  const [id, setId] = useKept('cinema.selected.' + project.id, first?.id ?? '');
  const shot = project.shots.find(s => s.id === id) ?? project.shots[0];
  const [savedTime, remember] = useKept('cinema.position.' + project.id, typeof resume?.time === 'number' && Number.isFinite(resume.time) ? Math.max(0, resume.time) : 0);
  const [time, setTime] = useState(savedTime);
  const [playing, setPlaying] = useState(false);
  const [scene, setScene] = useState<string>();
  const [work, setWork] = useState<Record<string, string>>({});
  const lengths = project.shots.map(s => s.durationSec);
  const total = lengths.reduce((a, b) => a + b, 0);
  const place = positionAt(lengths, Math.min(time, total - .001));
  const view = useRef({ shot: shot?.id, time, make, tab: inspector.tab });
  view.current = { shot: playing && place ? project.shots[place.index]?.id : shot?.id, time, make, tab: inspector.tab };
  const jobLabel = (shotId: string) => 'cinema/' + project.id + '/' + shotId;
  const jobs = useLive(creations.items).filter(c => shot && c.from === jobLabel(shot.id) && isRunning(c.id));
  useEffect(() => {
    if (!playing && time !== savedTime) remember(time);
  }, [time, playing]);
  useEffect(() => {
    const index = project.shots.findIndex(s => s.id === shot?.id);
    if (!playing && (place?.index !== index || time > total)) setTime(startOf(Math.max(0, index)));
  }, [shot?.id, total, project.shots]);
  useEffect(() => {
    const rememberPlayback = () => {
      const {shot, time} = view.current;
      try {
        localStorage.setItem('openhiggsfield.cinema.selected.' + project.id, JSON.stringify(shot ?? ''));
        localStorage.setItem('openhiggsfield.cinema.position.' + project.id, String(time));
      } catch { /* The last saved project also keeps its own view. */ }
    };
    const hide = () => { if (document.hidden) { setPlaying(false); rememberPlayback(); } };
    document.addEventListener('visibilitychange', hide);
    window.addEventListener('pagehide', rememberPlayback);
    return () => {
      document.removeEventListener('visibilitychange', hide);
      window.removeEventListener('pagehide', rememberPlayback);
      rememberPlayback();
      movie.current?.abort();
      for (const control of cameras.current.values()) control.abort();
    };
  }, [project.id]);
  const withView = (value: Project) => ({ ...value, extras: { ...value.extras, cinemaView: view.current } });
  const persist = (value: Project, manual = false) => {
    if (!projects.find(project.id)) return;
    const next = { ...withView(value), updatedAt: Date.now() };
    latest.current = next;
    setPending(true);
    void projects.save(next).then(() => {
      if (latest.current !== next) return;
      setPending(false);
      setProblem(false);
      if (manual) toast('Film saved on this device.');
    }, () => {
      if (latest.current !== next) return;
      setPending(false);
      setProblem(true);
      toast('Could not save the film. Export a project copy or free space and retry.', { bad: true });
    });
  };
  const history = useFilmHistory(project, next => { setPlaying(false); persist(next); }, !blocking);
  const change = (f: (p: Project) => Project) => {
    const current = projects.find(project.id);
    if (!current) return;
    const next = f(current);
    if (next === current) return;
    setPlaying(false);
    history.record(next);
    persist(next);
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.altKey || !((e.metaKey || e.ctrlKey) && letter(e) === 's') || document.querySelector('dialog[open]')) return;
      e.preventDefault();
      persist(latest.current, true);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });
  const image = useDraft({ kind: 'image', from: 'cinema' });
  const video = useDraft({ kind: 'video', from: 'cinema', filter: useMemo(() => (m) => !m.slots.video?.required && !m.slots.audio?.required && !m.slots.end?.required, []) });
  useEffect(() => { if (!playing) return; let frame = 0; let before = performance.now(); let at = time >= total ? 0 : time; const step = (now: number) => { at += (now - before) / 1000; before = now; if (at >= total) { setTime(0); setId(project.shots[0]?.id ?? ''); setPlaying(false); return; } setTime(at); frame = requestAnimationFrame(step); }; frame = requestAnimationFrame(step); return () => cancelAnimationFrame(frame); }, [playing, total]);
  useEffect(() => { if (playing && place) setId(project.shots[place.index]!.id); }, [place?.index, playing]);
  const say = (shotId: string, words: string | undefined) => setWork((w) => { const next = { ...w }; if (words) next[shotId] = words; else delete next[shotId]; return next; });
  const attach = (shotId: string, made: Creation[]) => {
    const takes = made.filter(c => c.status === 'done' && c.assetId);
    if (!takes.length) return;
    change(project => {
      if (!project.shots.some(s => s.id === shotId)) return project;
      return takes.reduce((film, result) => recordTake(film, shotId, result.kind === 'video'
        ? { videoId: result.assetId } : { imageId: result.assetId, videoId: undefined }), project);
    });
    if (takes.length > 1) toast('Saved ' + takes.length + ' versions. Open Takes to choose one.');
  };
  const guide = useAsset(shot?.guideId);
  const generate = async () => {
    if (!shot) return;
    if (!draft.model || !isOn(draft.model.provider)) { askForSource('Connect an image or video model to make this shot.'); return; }
    say(shot.id, 'Generating');
    try {
      const pictures = await shotPictures(project, shot, make, draft.model?.slots ?? {});
      const lengths = make === 'video' ? video.model?.duration?.values ?? [] : [];
      const near = lengths.length ? lengths.reduce((a, b) => Math.abs(parseFloat(b) - shot.durationSec) < Math.abs(parseFloat(a) - shot.durationSec) ? b : a) : undefined;
      attach(shot.id, await draft.send(buildPrompt(project, shot, make === 'image'), { ...pictures, ...(near ? { duration: near } : {}), ...(draft.model?.aspect?.values.includes(project.aspect) ? { aspect: project.aspect } : {}) }, jobLabel(shot.id)));
    } catch (e) { toast((e as Error).message, { bad: true }); } finally { say(shot.id, undefined); }
  };
  const free = async () => {
    if (!shot || cameras.current.has(shot.id)) return;
    const control = new AbortController();
    cameras.current.set(shot.id, control);
    say(shot.id, 'Starting');
    try {
      const blob = await asset(shot.imageId ?? shot.guideId);
      if (!blob) throw Error('That photo is missing. Add it again to make a clip.');
      const clip = await cameraClip(blob, { move: shot.move, seconds: shot.durationSec, strength: shot.speed,
        aspect: project.aspect }, (_, words) => say(shot.id, words), control.signal);
      control.signal.throwIfAborted();
      const videoId = await keep(clip, shot.title);
      if (!control.signal.aborted) change(p => recordTake(p, shot.id, { videoId }));
    } catch (e) {
      if (!control.signal.aborted) toast((e as Error).message, { bad: true });
    } finally { say(shot.id, undefined); cameras.current.delete(shot.id); }
  };
  const [included, setIncluded] = useState<FileReview>();
  const exportProject = async () => {
    try {
      const film = withView(project);
      setIncluded({ files: await projectSources(film), async save() {
        const bundle = await exportBundle(film);
        if (bundle.missing) throw Error('A source file is missing. Restore or replace it before sharing.');
        save(bundle.file, file + '.openhiggsfield.json');
      } });
    } catch (e) { toast((e as Error).message, { bad: true }); }
  };
  const render = async (toEditor = false) => {
    if (movie.current) return;
    setPlaying(false);
    const control = movie.current = new AbortController();
    setPreparing(toEditor);
    setProgress(0);
    try {
      const { saveMovie, saveFilmEdit } = await import('./movie.ts');
      control.signal.throwIfAborted();
      if (toEditor) {
        const edit = await saveFilmEdit(project, control.signal, setProgress);
        if (!control.signal.aborted) go('editor/' + edit.id);
      } else {
        await saveMovie(project, control.signal, setProgress);
        toast('Movie saved to your library.');
      }
    } catch (e) { if (!control.signal.aborted) toast((e as Error).message, { bad: true }); }
    finally { movie.current = null; setProgress(undefined); }
  };
  const text = (t: string, name: string, type: string) => save(new Blob([t], { type }), name); const file = project.title.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-') || 'film'; const draft = make === 'image' ? image : video;
  const startOf = (index: number) => lengths.slice(0, index).reduce((a, b) => a + b, 0); const select = (shotId: string) => { setPlaying(false); setId(shotId); setTime(startOf(project.shots.findIndex((s) => s.id === shotId))); };
  return <div className="board" onPointerDownCapture={history.separate} onFocusCapture={history.separate}>
    {reviewing && <ReviewPanel project={project} close={() => setReviewing(false)} select={select} change={change} />}
    {included && <IncludedFiles review={included} onClose={() => setIncluded(undefined)} />}
    <header className="board-top"><a className="icon-btn" href="#/cinema" aria-label="Back to Cinema Studio"><ArrowLeft size={17} /></a><input className="board-title" aria-label="Film title" value={project.title} onChange={(e) => change((p) => ({ ...p, title: e.target.value }))} /><span className="faint small">{project.shots.length} shots · {clock(total)}</span><div className="row">
      <IconButton label="Undo film change" disabled={!history.canUndo} onClick={history.undo}><Undo2 size={15}/></IconButton>
      <IconButton label="Redo film change" disabled={!history.canRedo} onClick={history.redo}><Redo2 size={15}/></IconButton>
      <Button size="small" disabled={pending} onClick={() => persist(latest.current, true)}>{pending ? 'Saving…' : problem ? 'Retry save' : 'Save film'}</Button>
      {history.failed && <span className="small" role="alert">Undo history unsaved. Free storage and <button type="button" onClick={() => void history.retry()}>retry</button>.</span>}
    </div><span className="grow" /><Pick label="Shape" value={project.aspect} values={['16:9', '9:16', '1:1', '4:3', '3:4', '21:9']} onChange={(aspect) => change((p) => ({ ...p, aspect }))} /><Button size="small" disabled={!project.shots.length} onClick={() => { setPlaying(false); setReviewing(true); }}>Shot review</Button><Button size="small" onClick={() => setScene('')}><Text size={14} />Write a scene</Button><Button size="small" disabled={progress !== undefined} onClick={() => void render(true)}><Scissors size={14} />Editing room</Button>{progress !== undefined ? <Button size="small" onClick={() => movie.current?.abort()}>{preparing ? 'Stop preparing edit' : 'Stop movie'} · {Math.round(progress * 100)}%</Button> : <Pop label="Export" className="btn btn-lime btn-small" width={240} face={<><Download size={14} />Export</>}>{(close) => <><MenuItem icon={<Film size={15}/>} onClick={() => { close(); void render(); }}>Movie with shot timing</MenuItem><MenuItem icon={<FileJson size={15} />} onClick={() => { close(); void exportProject(); }}>Project with all files</MenuItem><MenuItem icon={<Sheet size={15} />} onClick={() => { close(); text(toCsv(project), `${file}.csv`, 'text/csv'); }}>Shot list (spreadsheet)</MenuItem><MenuItem icon={<Text size={15} />} onClick={() => { close(); text(toMarkdown(project), `${file}.md`, 'text/markdown'); }}>Prompts (text)</MenuItem></>}</Pop>}</header>
    {blocking && shot && <Previz key={shot.id} project={project} shot={shot} close={() => setBlocking(false)} patch={fields => change(p => {
      // A blocking still replaces the visible take, including an older clip.
      if (fields.guideId) return recordTake(p, shot.id, { ...fields, imageId: undefined, videoId: undefined });
      return fields.videoId ? recordTake(p, shot.id, fields) : editShot(p, shot.id, fields);
    })} />}
    {shot ? <><div className="board-mid"><div className="board-stage"><div className="board-frame" style={{ aspectRatio: project.aspect.replace(':', '/') }}><ShotView guides key={shot.id + (shot.videoId ?? '') + (shot.imageId ?? shot.guideId ?? '')} shot={shot} playing={playing} t={place && project.shots[place.index]?.id === shot.id ? place.progress : 0} />{work[shot.id] && <span className="board-work">{jobs[0]?.note || work[shot.id]}
          {(jobs.length > 0 || cameras.current.has(shot.id)) && <button type="button" onClick={() => {
            cameras.current.get(shot.id)?.abort();
            jobs.forEach(job => stop(job.id));
          }}>{jobs.length ? 'Stop waiting' : 'Stop'}</button>}</span>}</div><LookBar value={project.setup} onChange={(setup) => change((p) => ({ ...p, setup }))} move={shot.move} onMove={(move) => change((p) => editShot(p, shot.id, { move }))} words={project.look} onWords={(look) => change((p) => ({ ...p, look }))} />
        <div className="board-make">
          <button type="button" className="chip" onClick={() => { setPlaying(false); setBlocking(true); }}><Box size={14} />Block in 3D</button>
          {shot.guideId && <span className="row small">{guide && <img src={guide} alt="3D guide" width={44} height={30} style={{ objectFit: 'contain' }} />}Guide for generation<IconButton label="Remove guide" onClick={() => change((p) => editShot(p, shot.id, { guideId: undefined }))}><Trash2 size={14} /></IconButton></span>}
          <div className="seg"><button type="button" aria-selected={make === 'image'} onClick={() => setMake('image')}><ImageIcon size={14} /> Picture</button><button type="button" aria-selected={make === 'video'} onClick={() => setMake('video')}><Film size={14} /> Clip</button></div><ModelChip draft={draft} /><SettingChips draft={draft} only={['resolution', 'sound', 'more']} />{draft.model?.provider !== 'launcher-image' && <CountStepper draft={draft} />}<MediaButton accept={make} label="Use my own file" onPick={([m]) => { if (m) void inspectSharedMedia(m.blob).then(() => m.assetId ?? keep(m.blob, m.name)).then((a) => change((p) => recordTake(p, shot.id, make === 'image' ? { imageId: a, videoId: undefined } : { videoId: a }))).catch(() => toast('Cannot save this file. Check its format and available space, then try again.', { bad: true })).finally(() => URL.revokeObjectURL(m.url)); }}>Use my file</MediaButton>
          {shot.imageId && <DrawButton key={shot.id + shot.imageId} source={shot.imageId} drawing={shotDrawing(shot)} apply={(drawing) => change((p) => ({ ...p, shots: p.shots.map((s) => s.id === shot.id ? withDrawing(s, drawing) : s) }))} />}
          {(shot.imageId || shot.guideId) && <button type="button" className="chip" title="Uses the clean picture and a depth model in this browser" disabled={Boolean(work[shot.id])} onClick={() => void free()}><Camera size={14} />Free camera clip</button>}{shot.videoId && <button type="button" className="chip" onClick={() => change((p) => ({ ...p, shots: p.shots.map((s) => { if (s.id !== shot.id) return s; const { videoId: _v, ...rest } = s; return rest; }) }))}>Remove clip</button>}<button type="button" className="generate" disabled={Boolean(work[shot.id])} onClick={() => void generate()}><span>{draft.model && isOn(draft.model.provider) ? 'Generate shot' : 'Set up a model'}</span></button></div></div><aside className="board-side"><Inspector {...inspector} project={project} shot={shot} change={change} select={select} /><div className="board-look"><span className="label">Look of the whole film</span><textarea className="input" rows={2} aria-label="Look of the whole film" value={project.look} placeholder="Light, colour, place" onChange={(e) => change((p) => ({ ...p, look: e.target.value }))} /></div></aside></div>
      <footer className="board-line"><div className="board-play"><IconButton label={playing ? 'Pause' : 'Play the whole film'} onClick={() => setPlaying(!playing)}>{playing ? <Pause size={18} /> : <Play size={18} />}</IconButton><span className="small">{clock(time)} / {clock(total)}</span><input type="range" aria-label="Position" min={0} max={total} step={0.01} value={time} onChange={(e) => { setPlaying(false); const t = Number(e.target.value); setTime(t); const p = positionAt(lengths, Math.min(total - .001, t)); if (p) setId(project.shots[p.index]!.id); }} /><IconButton disabled={project.shots[0] === shot} label="Move shot earlier" onClick={() => change((p) => moveShot(p, shot.id, -1))}><ArrowLeft size={15} /></IconButton><IconButton disabled={project.shots.at(-1) === shot} label="Move shot later" onClick={() => change((p) => moveShot(p, shot.id, 1))}><ArrowRight size={15} /></IconButton><IconButton label="Copy shot" onClick={() => { const copy = { ...structuredClone(shot), id: newId('shot'), title: `${shot.title} copy` }; change((p) => { const at = p.shots.findIndex((s) => s.id === shot.id); return { ...p, shots: [...p.shots.slice(0, at + 1), copy, ...p.shots.slice(at + 1)] }; }); setId(copy.id); }}><Copy size={15} /></IconButton><IconButton label="Delete shot" onClick={() => { const at = project.shots.indexOf(shot); const next = project.shots[at + 1] ?? project.shots[at - 1]; change((p) => removeShot(p, shot.id)); if (next) setId(next.id); }}><Trash2 size={15} /></IconButton></div>
        <div className="shots">{project.shots.map((s, i) => <button key={s.id} type="button" aria-pressed={s.id === shot.id} style={{ flexGrow: s.durationSec }} onClick={() => select(s.id)}><ShotView shot={s} /><b>{i + 1}</b><span><strong>{s.title}</strong><small>{s.durationSec} s · {moveName(s.move)}</small></span>{work[s.id] && <em className="shot-work">{work[s.id]}</em>}</button>)}<button type="button" className="shot-add" aria-label="Add a shot" onClick={() => { const s = newShot({ characterIds: shot.characterIds }); change((p) => ({ ...p, shots: [...p.shots, s] })); setId(s.id); }}><Plus size={20} /></button></div></footer></>
      : <Empty title="No shots yet" action={<div className="row"><Button tone="lime" onClick={() => setScene('')}>Write a scene</Button><Button onClick={() => change((p) => ({ ...p, shots: [newShot()] }))}>Add one shot</Button></div>}>Paste a scene and it is split into shots, or start with an empty one.</Empty>}
    <Dialog open={scene !== undefined} onClose={() => setScene(undefined)} title="Write a scene" width={640}><div className="stack"><p className="dim">One sentence becomes one shot. Framing, camera and length are guessed from the words, and you can change all of it.</p><textarea className="input" rows={8} data-focus aria-label="Scene" value={scene ?? ''} placeholder={'The engineer walks across the black beach.\nShe stops and looks up.\nThe dial on her radio lights up.'} onChange={(e) => setScene(e.target.value)} /><div className="row"><span className="dim grow">{breakdown(scene ?? '').length} shots</span><Button tone="lime" disabled={!breakdown(scene ?? '').length} onClick={() => { const shots = breakdown(scene ?? '', project.characters); change((p) => ({ ...p, shots: [...p.shots, ...shots] })); setId(shots[0]!.id); setScene(undefined); }}>Add to the film</Button></div></div></Dialog>
  </div>;
}
