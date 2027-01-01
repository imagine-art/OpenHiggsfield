import { examplePicture } from '../../kit/example-picture.ts';
import { addClip, addCreation, sources, creations, edits, keep, newEdit, sourceIds, type Framing } from '@openhiggsfield/studio-core';
import { Button, Pick, Segments, toast } from '@openhiggsfield/ui';
import { ArrowRight, Crop, Download, Film, ImageIcon, Pause, Play } from 'lucide-react';
import { Fragment, useEffect, useRef, useState } from 'react';
import type { PageProps } from '../../features.ts';
import { lengthOfMedia } from '../../kit/duration.ts';
import { TrackButton } from '../../kit/follow.tsx';
import { keepFocus } from '../../kit/focus.ts';
import { centered, FramingControls, paintFramed, shapes } from '../../kit/framing.tsx';
import { ratioOf } from '../../kit/local.ts';
import { MediaButton } from '../../kit/media-pick.tsx';
import { fileName, fromCreation, picture, save, type Media } from '../../kit/media.ts';
import { png } from '../../kit/paint.ts';
import { go } from '../../kit/router.ts';
import { beginSteps, PictureDraft, usePictureSteps } from '../../kit/picture-draft.tsx';
import { useLive } from '../../kit/live.ts';
import { askForSource, modelLists, pairedImageEdit } from '../../kit/studio.ts';
import { expand, type Expansion } from './edges.ts';
import './reframe.css';

function Preview({ media, aspect, frame, ready }: {
  media: Media; aspect: string; frame: Framing; ready: (enabled: boolean) => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [playing, play] = useState(false);
  const video = useRef<HTMLVideoElement>(null);
  const still = useRef<HTMLImageElement>(null);
  const [loaded, setLoaded] = useState(false);
  const ratio = ratioOf(aspect);
  useEffect(() => {
    if (!loaded) return;
    const surface = canvas.current!;
    const g = surface.getContext('2d')!;
    let raf = 0;
    const paint = () => {
      const source = video.current ?? still.current;
      if (!source) return;
      const w = video.current?.videoWidth ?? still.current!.naturalWidth;
      const h = video.current?.videoHeight ?? still.current!.naturalHeight;
      g.fillStyle = '#000';
      g.fillRect(0, 0, surface.width, surface.height);
      if (w && h) paintFramed(g, source, w, h, frame, video.current?.currentTime ?? 0);
      if (playing) raf = requestAnimationFrame(paint);
    };
    paint();
    return () => cancelAnimationFrame(raf);
  }, [loaded, playing, frame, aspect]);
  const loadedMedia = () => { setLoaded(true); ready(true); };
  const failed = () => { ready(false); toast('This browser cannot open that file.', { bad: true }); };
  return <>
    {media.kind === 'video'
      ? <video ref={video} hidden playsInline preload="auto" muted loop src={media.url} onLoadedData={loadedMedia} onError={failed} onPlay={() => play(true)} onPause={() => play(false)} />
      : <img ref={still} hidden alt="" src={media.url} onLoad={loadedMedia} onError={failed} />}
    <canvas ref={canvas} role="img" aria-label="Reframed preview" width={Math.round(960 * Math.min(1, ratio))} height={Math.round(960 / Math.max(1, ratio))} />
    {media.kind === 'video' && <Button className="reframe-play" size="small" disabled={!loaded}
      onClick={() => playing ? video.current?.pause() : void video.current?.play().catch(failed)}>
      {playing ? <><Pause size={14} />Pause</> : <><Play size={14} />Play</>}
    </Button>}
  </>;
}

export default function Reframe({ query }: PageProps) {
  const [source, pick] = useState<Media>();
  const history = usePictureSteps<Expansion & { result?:Blob }>({aspect:'9:16',framing:centered,fill:'texture',prompt:''});
  const {aspect, framing, fill, prompt, result} = history.steps.current;
  const change = (patch:Partial<Expansion>,field?:string) => history.change({...patch,result:undefined},field);
  const adjust = (frame:Framing,field?:string) => change({framing:frame},field);
  const [status,report] = useState('');
  const job = useRef<AbortController|null>(null);
  const panel = useRef<HTMLElement>(null);
  const focus = (selector: string) => keepFocus(() => panel.current?.querySelector(selector));
  const [preview,show] = useState('');
  const connected = useLive(sources);
  useLive(modelLists);
  const video = source?.kind === 'video';
  const setup = fill === 'cloud' ? !connected.fal?.on : fill === 'computer' && !(connected.comfyui?.on || (!video && pairedImageEdit()));
  useEffect(() => () => job.current?.abort(), []);
  useEffect(() => {
    if (!result) { show(''); return; }
    const url = URL.createObjectURL(result);
    show(url);
    return () => URL.revokeObjectURL(url);
  },[result]);
  const [busy, wait] = useState(false);
  const [ready, enable] = useState(false);
  function select(next: Media) {
    enable(false);
    history.replace(beginSteps({...history.steps.current, framing:framing.track?centered:framing,result:undefined}));
    pick(next);
  }
  useEffect(() => {
    const id = query.get('use');
    if (!id) return;
    let active = true;
    void fromCreation(id).then((media) => {
      if (!active) { if (media) URL.revokeObjectURL(media.url); return; }
      if (!media || media.kind === 'audio') { if (media) URL.revokeObjectURL(media.url); toast('Select a video or still from Library.', { bad: true }); return; }
      const item = creations.find(id);
      select({ ...media, name: item?.title || item?.prompt || media.name });
    }).catch((error) => { if (active) toast((error as Error).message, { bad: true }); });
    return () => { active = false; };
  }, [query]);
  useEffect(() => () => { if (source) URL.revokeObjectURL(source.url); }, [source]);
  async function extend() {
    if (!source || !ready || busy || job.current) return;
    if (setup) {
      askForSource(fill==='cloud'?'Connect your fal key. Your file is sent only after review.':video?'Connect ComfyUI with Wan VACE 1.3B.':'Set up Z-Image Turbo or connect ComfyUI with Qwen Image Edit.',
        fill==='cloud'?'fal':video?'comfyui':undefined);
      return;
    }
    const control = new AbortController();
    job.current = control;
    wait(true); report('Reading the source'); focus('.reframe-stop');
    try {
      const blob = await expand(source,history.steps.current,control.signal,report);
      control.signal.throwIfAborted();
      history.change({result:blob});
      report('Saving to Library');
      try {
        const copy = await addCreation(blob,{kind:source.kind,aspect,from:'reframe',prompt:'Extended · '+source.name.slice(0,54),
          modelName:fill==='texture'?'Texture fill':fill==='cloud'?video?'LTX Reframe':'Qwen Image Edit Plus':video?'Wan VACE':pairedImageEdit()?'Z-Image Turbo':'Qwen Image Edit',
          ...(fill!=='texture' && {ai:'edited' as const}), sourceIds:sourceIds(source.assetId)});
        toast('Saved to Library.',{href:'#/assets?open='+copy.id,link:'Open'});
      } catch { toast('Browser storage is full. Download your result to keep it.',{bad:true}); }
    } catch(e) { if (!control.signal.aborted) toast((e as Error).message,{bad:true}); }
    finally { job.current=null; wait(false); report(''); focus('.reframe-main'); }
  }
  async function example() {
    try {
      const blob = await examplePicture('./reel/after-hours.avif');
      select({name:'Petrol station at night',kind:'image',blob,url:URL.createObjectURL(blob)});
      focus('.reframe-shape');
    } catch { toast('The example could not load. Choose a picture.',{bad:true}); }
  }
  async function saveStill() {
    if (!source || source.kind !== 'image' || !ready || busy) return;
    const from = document.activeElement;
    wait(true);
    try {
      const { movieSize } = await import('@openhiggsfield/on-device');
      const canvas = Object.assign(document.createElement('canvas'), movieSize(ratioOf(aspect), 1920));
      const ctx = canvas.getContext('2d')!;
      const image = await picture(source.blob);
      try {
        ctx.fillStyle = '#000';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        paintFramed(ctx, image, image.width, image.height, framing);
      } finally { image.close(); }
      const result = await png(canvas);
      const prompt = 'Reframe · ' + source.name.slice(0, 54);
      save(result, fileName(prompt, result.type));
      try {
        const copy = await addCreation(result, {
          kind: 'image', modelName: 'Reframe', from: 'reframe', aspect, prompt,
          resolution: canvas.width + '×' + canvas.height, sourceIds: sourceIds(source.assetId),
        });
        toast('Picture saved to Library.', { href: '#/assets?open=' + copy.id, link: 'Open' });
      } catch { toast('Keep the downloaded picture. Browser storage could not save a Library copy.', { bad: true }); }
    } catch (error) { toast((error as Error).message, { bad: true }); }
    finally { wait(false); keepFocus(() => from); }
  }
  async function create() {
    if (!source || !ready || busy) return;
    const from = document.activeElement;
    wait(true);
    try {
      const full = source.kind === 'image' ? 60 : await lengthOfMedia(result ?? source.blob, source.kind);
      const assetId = result ? await keep(result, source.name) : source.assetId ?? await keep(source.blob, source.name);
      const name = source.name.slice(0, 54);
      const edit = addClip({ ...newEdit(`Reframe · ${name}`), aspect }, {
        kind: source.kind, name, assetId, full, length: source.kind === 'image' ? 3 : full, framing:result ? centered : framing,
      });
      await edits.save(edit);
      go('editor/' + edit.id, { clip: edit.clips[0]!.id });
    } catch (error) { toast((error as Error).message, { bad: true }); wait(false); keepFocus(() => from); }
  }
  return <div className="reframe-page">
    <aside className="stack" ref={panel}>
      <h1 className="display">Reframe</h1>
      <p className="dim">Change the shape of a photo or clip by cropping it or extending the scene.</p>
      <fieldset className="stack" disabled={busy}>
      <div className="row">
        <MediaButton label="Choose video" className="btn btn-soft grow" accept="video" onPick={([m]) => m && select(m)}><Film size={16} />Video</MediaButton>
        <MediaButton label="Choose image" className="btn btn-soft grow" accept="image" onPick={([m]) => m && select(m)}><ImageIcon size={16} />Image</MediaButton>
      </div>
      {!source && <Button onClick={() => void example()}>Try an example</Button>}
      <div className="row wrap">
        {source && history.controls}
        <PictureDraft name="reframe" file={source} state={history.steps} restore={(next,steps) => {enable(!!steps.current.result); pick(next); history.replace(steps);}}/>
      </div>
      <div className="row between"><span className="label">Output shape</span><Pick label="Shape" className="chip reframe-shape" value={aspect} values={shapes} onChange={value => change({aspect:value})} /></div>
      <FramingControls label="Crop and zoom" value={framing} change={(next,group) => adjust(next ?? centered,group ? 'framing' : undefined)} />
      {source?.kind === 'video' && ready && <TrackButton key={source.url} source={source} framing={framing} change={adjust} />}
      {source && !result && (framing.mode !== 'fit' ?
        <Button onClick={() => { adjust({...framing,mode:'fit',zoom:100}); focus('.reframe-fill [tabindex="0"]'); }}>Extend the edges</Button> :
        <section className="stack reframe-fill">
          <h2 className="section-title">Extend the edges</h2>
          <Segments label="Edge fill" options={[[ 'texture','Texture'],['computer','My model'],['cloud','My key']]} value={fill} onChange={value=>change({fill:value})}/>
          {fill === 'texture' ? <p className="dim small">Build the missing edges from nearby detail on this device. {video && 'Each shot gets a fixed background, best for a still camera. Use an MP4 up to 60 seconds.'}</p> :
            fill === 'computer' ? <p className="dim small">{video ? 'Wan VACE generates moving borders on your connected computer. Choose a quarter-second to five-second MP4.' : 'Use Z-Image Turbo on this computer or Qwen Image Edit on your connected server.'}</p> :
            <p className="dim small">{video?'LTX Reframe on fal uses a centered Fit at 100% zoom. Use a square, 4:5, 16:9 or 9:16 MP4 up to 60 seconds.':'Qwen Image Edit Plus on fal receives your picture and a border mask.'} Review the upload first. Your account may be charged.</p>}
          {(fill==='computer' || fill==='cloud' && !video) && <textarea className="input" aria-label="What to add" value={prompt}
            placeholder="Continue the trees under a pink sky" maxLength={1500} onChange={e=>change({prompt:e.target.value},'prompt')}/>}
          <Button tone="lime" className="reframe-main" disabled={!ready} onClick={() => void extend()}>{setup?'Set up edge fill':'Generate edges'}</Button>
        </section>)}
      {result ? <><Button tone="lime" className="reframe-main" onClick={() => save(result,fileName('extended',result.type))}>Download extended {video?'MP4':'PNG'}</Button>
        <Button onClick={() => { history.change({result:undefined}); focus('.reframe-main'); }}>Back to original</Button></> :
        source?.kind === 'image' && <Button disabled={!ready || busy} onClick={() => void saveStill()}>
        <Download size={16} />Save PNG
      </Button>}
      <Button tone={framing.mode === "fit" ? "soft" : "lime"} disabled={!ready} busy={busy && !status} onClick={() => void create()}>Open in Editing Room <ArrowRight size={16} /></Button>
      <p className="small dim">{source?.kind === 'image' && 'PNG uses a 1920 px long edge. '}Editing Room creates a new timeline. Trim, add captions and export there.</p>
      </fieldset>
      {status && <><p role="status">{status.split(/( · )/).map((part,i) => <Fragment key={i}>{part}</Fragment>)}</p>
        {status !== 'Saving to Library' && <Button className="reframe-stop" onClick={() => job.current?.abort()}>Stop</Button>}</>}
    </aside>
    <section className="reframe-stage" aria-label="Preview">
      {result && preview ? video ? <video className="reframe-result" controls playsInline src={preview} aria-label="Extended clip"/> :
        <img className="reframe-result" src={preview} alt="Extended picture"/> :
        source ? <Preview key={source.url} media={source} frame={framing} aspect={aspect} ready={enable} /> :
        <div className="reframe-example">
          <img src="./reel/after-hours.avif" alt="" />
          <div style={{ aspectRatio: String(ratioOf(aspect)), width: `min(88cqw, ${88 * ratioOf(aspect)}cqh)` }}><Crop size={24} />{aspect}</div>
        </div>}
      <span className="small cut" translate={source ? 'no' : undefined}>{source ? source.name : 'Choose a video or image to start'}</span>
    </section>
  </div>;
}
