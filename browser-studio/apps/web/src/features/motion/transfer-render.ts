/** Wan 2.1 VACE uses the existing ComfyUI adapter, fed by the studio's oflow,
 * PySceneDetect, massless and mp4-muxer modules (see THIRD-PARTY-NOTICES).
 * Paid alternative schema: https://fal.ai/models/fal-ai/kling-video/o3/standard/video-to-video/edit/api
 * Each cloud request goes through the studio's upload review and spending limit.
 */
import type { GenerateRequest, MediaInput, ModelSpec } from '@openhiggsfield/contracts';
import { mediaEvent, movieSource, scanCuts, selectCuts, writeMovie, type Movie } from '@openhiggsfield/on-device';
import { LOCAL_MODELS, providerById } from '@openhiggsfield/providers';
import { addCreation, asset, creations, isRunning, resume, sourceIds } from '@openhiggsfield/studio-core';
import { contextOf, isOn, run } from '../../kit/studio.ts';
import { instruction, layers, modes, position, problem, sourceTime, visible, windows, type Draft, type Role, type Window } from './transfer-plan.ts';

export const cloudId = 'fal-ai/kling-video/o3/standard/video-to-video/edit';
type Report = (note: string, fraction?: number) => void;
type Size = { width: number; height: number };
type Take = { blob: Blob; role?: Role };
type Shot = Window & { takes: Take[] };

async function modelFor(d: Draft, signal: AbortSignal): Promise<ModelSpec> {
  if (!isOn(d.source)) throw Error('Connect the selected source before rendering.');
  if (d.source === 'comfyui') {
    const local = LOCAL_MODELS.find(m => m.id === 'wan-vace-edit');
    if (!local) throw Error('Reload to update the local video tools.');
    return local;
  }
  const provider = providerById('fal');
  const spec = await provider?.describe?.({
    provider: 'fal', id: cloudId, maker: 'Kling', name: 'Kling O3 Standard Edit',
    output: 'video', promptRequired: true, about: '', slots: {}, extras: [], partial: true,
  }, { ...contextOf('fal'), signal });
  if (!spec || spec.slots.video?.key !== 'video_url' || spec.slots.references?.key !== 'image_urls' || !spec.promptKey)
    throw Error('The editing service changed its inputs. Try the local model instead.');
  return spec;
}

async function player(blob: Blob, signal: AbortSignal) {
  signal.throwIfAborted();
  const video = Object.assign(document.createElement('video'), { muted: true, playsInline: true, preload: 'auto' });
  const url = URL.createObjectURL(blob);
  const close = () => { video.removeAttribute('src'); video.load(); URL.revokeObjectURL(url); };
  try {
    const ready = mediaEvent(video, 'loadeddata', signal);
    video.src = url;
    await ready;
    if (!video.videoWidth || !video.videoHeight || !Number.isFinite(video.duration) || video.duration <= 0)
      throw Error('The clip has no readable duration. Choose a different MP4.');
    return { video, close, async frame(time: number) {
      signal.throwIfAborted();
      const at = Math.max(0, Math.min(time, video.duration - .001));
      if (Math.abs(video.currentTime - at) > .00001) {
        const done = mediaEvent(video, 'seeked', signal);
        video.currentTime = at;
        await done;
      }
      return video;
    } };
  } catch (error) { close(); throw error; }
}
type Player = Awaited<ReturnType<typeof player>>;
function paint(size: Size) {
  const canvas = document.createElement('canvas');
  canvas.width = size.width; canvas.height = size.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw Error('The browser could not open a drawing surface. Close another tab and retry.');
  return ctx;
}
function ellipse(ctx: CanvasRenderingContext2D, role: Role, point: { x:number; y:number }) {
  const { width, height } = ctx.canvas;
  ctx.moveTo(width * (point.x + role.width / 2) / 100, height * point.y / 100);
  ctx.ellipse(width * point.x / 100, height * point.y / 100, width * role.width / 200, height * role.height / 200, 0, 0, 2 * Math.PI);
}
function drawMask(ctx: CanvasRenderingContext2D, role: Role, time: number, invert: boolean) {
  const p = position(role, time);
  ctx.fillStyle = invert && p ? 'white' : 'black';
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  if (p) {
    ctx.fillStyle = invert ? 'black' : 'white';
    ctx.beginPath(); ellipse(ctx, role, p); ctx.fill();
  }
}
function dimensions(ratio: number, shortest: number): Size {
  const even = (n: number) => Math.round(n / 2) * 2;
  if (ratio < 1/3 || ratio > 3) throw Error('Crop the clip to a shape between 1:3 and 3:1 first.');
  return { width: even(Math.max(1,ratio) * shortest), height: even(Math.max(1,1/ratio) * shortest) };
}
function modelSize(ratio: number, cloud: boolean): Size {
  if (cloud) return dimensions(ratio, 720);
  const block = (n: number) => 16 * Math.round(n / 16);
  return { width: block(512 * Math.min(1, ratio)), height: block(512 * Math.min(1, 1/ratio)) };
}

// Contain pictures within the model's aspect, so the VACE center crop doesn't
// discard a portrait or the outer tiles of an ordered style board.
async function board(items: MediaInput[], size: Size, signal: AbortSignal) {
  if (!items.length) return;
  const width = size.width * 2, height = size.height * 2;
  const ctx = paint({ width, height });
  ctx.fillStyle = '#808080'; ctx.fillRect(0,0,width,height);
  const cols = Math.min(items.length, Math.max(1, Math.round(Math.sqrt(items.length * width / height))));
  const w = width / cols, h = height / Math.ceil(items.length / cols);
  for (const [i, item] of items.entries()) {
    signal.throwIfAborted();
    const image = await createImageBitmap(item.blob);
    try {
      const fit = Math.min(w / image.width, h / image.height);
      const x = image.width * fit, y = image.height * fit;
      ctx.drawImage(image, i % cols * w + (w-x)/2, Math.floor(i/cols) * h + (h-y)/2, x,y);
    } finally { image.close(); }
  }
  const blob = await new Promise<Blob>((resolve,reject) => ctx.canvas.toBlob(b => b ? resolve(b) : reject(Error('Choose a smaller reference.')), 'image/png'));
  return { blob, name:'reference.png' };
}

async function guide(part: Window, size: Size, signal: AbortSignal, draw: (ctx: CanvasRenderingContext2D, time: number) => void | Promise<void>, update: (n: number) => void) {
  const ctx = paint(size);
  const blob = await writeMovie({
    canvas: ctx.canvas, signal, fps: part.fps, seconds: part.frames / part.fps,
    onProgress: update, requireFrameEncoding: true,
    draw: (_, t) => draw(ctx, sourceTime(part,t)),
  });
  return { blob, name: 'motion.mp4' };
}

// Every submission has a stable ID. A retry after reload or a failed export
// reuses finished takes, including earlier roles in the same shot.
async function take(id: string, build: () => Promise<GenerateRequest>, signal: AbortSignal, onStatus: (note:string)=>void) {
  signal.throwIfAborted();
  let record = creations.find(id);
  if (isRunning(id)) throw Error('This take is still being collected. Check Library, then retry.');
  if (record && (record.note === 'resume' || record.handle && (record.status !== 'failed' || record.error?.startsWith('Stopped.')))) {
    const provider = providerById(record.provider);
    if (!provider || !isOn(record.provider)) throw Error('Reconnect the source to collect this take.');
    record = await resume(record, provider, { ...contextOf(record.provider), signal, onStatus });
  } else if (!record || record.status === 'failed') {
    const request = await build();
    signal.throwIfAborted();
    record = await run(request, 'motion/take', { id, signal, onStatus });
  }
  signal.throwIfAborted();
  if (!record) throw Error('Nothing was sent. Check the source and try again.');
  if (record.status !== 'done') throw Error(record.error || 'The take is still processing. Check Library, then retry.');
  const blob = await asset(record.assetId);
  if (!blob) throw Error('A saved take is missing. Start a new variation.');
  return blob;
}

type Tracks = Pick<Movie,'frameTimes'|'originalAudio'|'sound'>;
async function soundtrack(d: Draft, seconds: number, info: Awaited<ReturnType<typeof movieSource>>): Promise<Tracks> {
  const frameTimes = info?.times;
  if (d.audio === 'silent' || (d.audio === 'original' && info && !info.hasAudio)) return { frameTimes };
  if (d.audio === 'original' && info?.audio) return { frameTimes, originalAudio: info.audio };
  const bytes = await (d.audio === 'new' ? d.replacement! : d.clip!).blob.arrayBuffer();
  const ctx = new OfflineAudioContext(2, 1, 48000);
  const sound = await ctx.decodeAudioData(bytes).catch(() => { throw Error('Could not read the sound. Choose a stereo recording or select Silent.'); });
  if (sound.numberOfChannels > 2) throw Error('Choose mono or stereo sound.');
  if (d.audio === 'new' && sound.duration + .04 < seconds) throw Error('The recording is shorter than the clip. Use a longer recording.');
  return { frameTimes, sound };
}

async function assemble(d: Draft, source: Player, shots: Shot[], size: Size, duration: number, tracks: Tracks, fps: number, signal: AbortSignal, report: Report) {
  const ctx = paint(size);
  const { width, height } = size;
  let active: Shot | undefined;
  const loaded: { clip: Player; role?: Role }[] = [];
  const release = () => loaded.splice(0).forEach(({clip}) => clip.close());
  try {
    return await writeMovie({
      canvas: ctx.canvas, signal, ...tracks, seconds: duration, fps, requireFrameEncoding: true,
      onProgress: n => report('Joining scenes and sound', n),
      async draw(_, time) {
        const part = shots.find(p => time < p.end) ?? shots.at(-1)!;
        if (active !== part) {
          release(); active = part;
          for (const take of part.takes) {
            const clip = await player(take.blob, signal);
            loaded.push({ role: take.role, clip });
            if (clip.video.duration + .1 < part.end - part.start)
              throw Error('The model returned a short take. Start a new variation or adjust the cuts.');
          }
        }
        // Occluded and unselected regions always come from the original.
        ctx.drawImage(await source.frame(time),0,0,width,height);
        for (const {clip,role} of loaded) {
          const point = role && position(role, time);
          if (role && !point) continue;
          const image = await clip.frame(time - part.start);
          ctx.save();
          if (role && point) {
            ctx.beginPath();
            if (d.target === 'place') ctx.rect(0,0,width,height);
            ellipse(ctx,role,point); ctx.clip('evenodd');
          }
          ctx.drawImage(image,0,0,width,height);
          ctx.restore();
        }
      },
    });
  } finally { release(); }
}

export async function render(d: Draft, signal: AbortSignal, report: Report) {
  if (!d.clip) throw Error('Add a source clip first.');
  report('Checking the clip');
  const source = await player(d.clip.blob, signal);
  try {
    const { videoWidth, videoHeight } = source.video;
    const info = await movieSource(d.clip.blob,signal);
    const duration = info?.duration ?? source.video.duration;
    const issue = problem(d,duration);
    if (issue) throw Error(issue);
    const ratio = videoWidth / videoHeight;
    const out = dimensions(ratio, Number(d.scale));
    const cloud = d.source === 'fal';
    const size = modelSize(ratio,cloud);
    const tracks = await soundtrack(d, duration, info);
    const model = await modelFor(d,signal);
    let cuts = d.cuts ?? [];
    if (!cloud && !d.cuts) {
      const scan = await scanCuts(d.clip.blob, signal, n => report('Finding cuts',n), { from:0, length:duration });
      cuts = selectCuts(scan.frames,duration,27,.25,176);
    }
    const shots: Shot[] = windows(duration,cuts,cloud).map(part => ({ ...part, takes: [] }));
    const jobs = shots.flatMap(shot => layers(d).filter(role => visible(role,shot)).map(role => ({ shot,role })));
    if (!jobs.length) throw Error('There are no visible targets. Mark a visible frame and follow it again.');
    let previous: Shot | undefined, control: MediaInput | undefined;
    await creations.load();
    for (const [i,{shot,role}] of jobs.entries()) {
      const prefix = 'Take ' + (i+1) + ' of ' + jobs.length + ' · ';
      report(prefix + 'Checking saved work');
      const id = d.revision + '_' + shot.start + '_' + shot.end + '_' + (role?.id ?? 'style');
      const blob = await take(id, async () => {
        if (previous !== shot || !control) {
          control = await guide(shot,size,signal, async (ctx,time) => {
            ctx.drawImage(await source.frame(time),0,0,size.width,size.height);
          }, n => report(prefix + 'Reading motion', n));
          previous = shot;
        }
        const mask = !cloud && role ? await guide(shot,size,signal,(ctx,time) => drawMask(ctx,role,time,d.target === 'place'), n => report(prefix + 'Tracing the selection', n)) : undefined;
        const ref = await board(role ? [role.picture] : d.roles.map(r => r.picture), size, signal);
        return {
          model, prompt: instruction(d,role), video: control, references: ref ? [ref] : [],
          ...(!cloud && { mask, seed: d.seed, extras: { width:String(size.width), height:String(size.height), frames:String(shot.frames) } }),
        };
      },signal,note => report(prefix + note));
      shot.takes.push({ blob, role });
    }
    const fps = info ? info.times.length/duration : cloud ? 24 : 16;
    const blob = await assemble(d,source,shots,out,duration,tracks,fps,signal,report);
    signal.throwIfAborted();
    const check = await movieSource(blob,signal);
    if (!check || Math.abs(check.duration - duration) > .065 || check.hasAudio !== !!(tracks.sound || tracks.originalAudio)
      || (info && (info.times.length !== check.times.length || info.times.some((time,i)=>Math.abs(time-check.times[i]!) > .005))))
      throw Error('Output timing or sound did not match the selection. Retry in a browser with MP4 support.');
    signal.throwIfAborted();
    return await addCreation(blob,{
      kind:'video', from:'motion/' + d.mode, modelName: modes[d.mode] + ' · ' + model.name,
      model:model.id, provider:model.provider, duration:duration.toFixed(3), resolution:d.scale+'p',
      prompt: layers(d).map(r => instruction(d,r)).join('\n'),
      sourceIds: sourceIds(d.clip.assetId,...d.roles.map(r => r.picture.assetId), d.audio === 'new' ? d.replacement?.assetId : undefined),
      ...(!cloud && {seed:d.seed}),
    });
  } finally { source.close(); }
}
