/** Drawing and mixing for the editing room. The preview and the export use the same drawing code, so they match. */
import { EffectPass } from './effects.ts';
import { paintFramed } from '../framing.tsx';
import { asset, clipAt, clipVolume, momentAt, momentClip, soundFades, soundVolume, sourceAt, speedOf, wrapLine, type Clip, type Edit, type Moment, type TransitionKind } from '@openhiggsfield/studio-core';
const playerKey = (clip: Clip) => clip.id + '/' + clip.assetId;
/** Keeps one player per clip, and one bitmap per picture. */
export class Pictures {
  exporting = false;
  layer?: HTMLCanvasElement; frame = 0;
  effects?: EffectPass;
  warn?: (message: string) => void;
  private videos = new Map<string, Promise<HTMLVideoElement | undefined>>(); private sounds = new Map<string, Promise<HTMLAudioElement | undefined>>(); private images = new Map<string, Promise<ImageBitmap | undefined>>();
  private async link(id: string) { const blob = await asset(id); return blob && URL.createObjectURL(blob); }
  video(c: Clip) {
    const key = playerKey(c);
    let video = this.videos.get(key);
    if (!video) {
      video = this.link(c.assetId).then(url => {
        if (!url) return undefined;
        const el = document.createElement('video');
        el.playsInline = true;
        el.preload = 'auto';
        return new Promise<HTMLVideoElement | undefined>(resolve => {
          const done = (ok: boolean) => {
            clearTimeout(timer);
            el.onloadeddata = el.onerror = null;
            if (!ok) { URL.revokeObjectURL(url); el.removeAttribute('src'); el.load(); }
            resolve(ok ? el : undefined);
          };
          const timer = setTimeout(() => done(false), 15000);
          el.onloadeddata = () => done(true);
          el.onerror = () => done(false);
          el.src = url;
        });
      });
      this.videos.set(key, video);
    }
    return video;
  }
  image(c: Clip) {
    let picture = this.images.get(c.assetId);
    if (!picture) {
      picture = asset(c.assetId).then(async file => {
        if (!file) return;
        try { return await createImageBitmap(file); }
        catch { throw Error('Replace the unreadable picture ' + c.name + ' with a PNG or JPEG.'); }
      });
      this.images.set(c.assetId, picture);
    }
    return picture;
  }
  private sound(c: Clip) { const key = playerKey(c); let s = this.sounds.get(key); if (!s) { s = this.link(c.assetId).then((url) => { if (!url) return undefined; const el = new Audio(url); el.preload = 'auto'; return el; }); this.sounds.set(key, s); } return s; }
  /** Release decoders behind the playhead, including those still loading during a jump. */
  retain(edit?: Edit, t = 0) {
    const keep = new Set<string>();
    const nearby = (clip: Clip) => {
      if (t >= clip.start - 1.6 && t <= clip.start + clip.length + .6)
        keep.add(clip.kind === 'image' ? clip.assetId : playerKey(clip));
    };
    edit?.clips.forEach(nearby);
    edit?.sounds.forEach(nearby);
    edit?.moments?.forEach(m => { const clip = momentClip(m); if (clip) nearby(clip); });
    for (const players of [this.videos, this.sounds]) for (const [key, pending] of players) {
      if (keep.has(key)) continue;
      players.delete(key);
      void pending.then(player => {
        if (!player) return;
        player.pause();
        URL.revokeObjectURL(player.src);
        player.removeAttribute('src');
        player.load();
      });
    }
    for (const [key, pending] of this.images) if (!keep.has(key)) {
      this.images.delete(key);
      void pending.then(bitmap => bitmap?.close(), () => {});
    }
  }
  private generation = 0;
  /** Ignore late media callbacks from a previous seek, edit or stopped preview. */
  play(e: Edit, t: number, mixedSounds = false, fail?: (reason: string) => void) {
    const generation = this.generation;
    const follow = (p: Promise<HTMLMediaElement | undefined>, c: Clip, volume = c.volume) => {
      void p.then(el => {
        if (generation !== this.generation) return;
        const inside = t >= c.start && t < c.start + c.length;
        if (!inside) { if (el && !el.paused) el.pause(); return; }
        if (!el) throw Error('Missing media');
        el.volume = volume;
        const want = sourceAt(c, t);
        if (el.playbackRate !== speedOf(c)) el.playbackRate = speedOf(c);
        if (Math.abs(el.currentTime - want) > (el.paused ? .02 : .3)) el.currentTime = want;
        if (el.paused) return el.play();
      }).catch(error => {
        if (generation !== this.generation || error?.name === 'AbortError') return;
        const message = error?.name === 'NotAllowedError'
          ? 'Playback was blocked. Allow sound in this browser and press Play again.'
          : 'Could not play ' + c.name + '. Replace the file and try again.';
        (fail ?? this.warn)?.(message);
      });
    };
    const near = (c: Clip) => t > c.start - 1.5 && t < c.start + c.length + .5;
    for (const [i, c] of e.clips.entries()) if (c.kind === 'video' && near(c)) follow(this.video(c), c, clipVolume(e, i, t));
    for (const m of e.moments ?? []) {
      const c = momentClip(m);
      if (c && near(c)) follow(this.video(c).then(v => { if (v) v.muted = true; return v; }), c);
    }
    if (!mixedSounds) for (const c of e.sounds) if (near(c)) follow(this.sound(c), c, soundVolume(c, t));
  }
  async pauseAll() {
    this.generation++;
    await Promise.allSettled([...this.videos.values(), ...this.sounds.values()].map(async player => (await player)?.pause()));
  }
  dispose() {
    this.frame++;
    this.effects?.dispose();
    this.effects = undefined;
    void this.pauseAll();
    this.retain();
  }
}
const seekTo = (v: HTMLVideoElement, t: number) => new Promise<boolean>(resolve => {
  const time = Math.min(t, Math.max(0, v.duration - 0.001));
  if (!v.seeking && Math.abs(v.currentTime - time) < 0.0001 && v.readyState >= 2) return resolve(true);
  function done(ok: boolean) {
    clearTimeout(timer);
    v.removeEventListener('seeked', seeked);
    resolve(ok);
  }
  // Scrubbing can queue another seek before the first event is delivered.
  // Do not paint that earlier frame as the current preview.
  const seeked = () => {
    if (v.seeking) return;
    done(v.readyState >= 2 && Math.abs(v.currentTime - time) < .012);
  };
  const timer = setTimeout(() => done(false), 3000);
  v.addEventListener('seeked', seeked);
  v.currentTime = time;
});
type Context = CanvasRenderingContext2D;
type Paint = (g: Context) => void;
async function picture(c: Clip | undefined, t: number, pictures: Pictures, exact: boolean): Promise<Paint> {
  let source: CanvasImageSource | undefined; let w = 0; let h = 0;
  if (c?.kind === 'video') {
    const v = await pictures.video(c);
    if (v) {
      if (exact && !await seekTo(v, sourceAt(c, t)) && pictures.exporting)
        throw Error('A video frame did not load in time. Retry or replace ' + c.name + '.');
      source = v; w = v.videoWidth; h = v.videoHeight;
    }
  } else if (c) {
    const image = await pictures.image(c); if (image) { source = image; w = image.width; h = image.height; }
  }
  if (c && (!source || !w || !h)) throw Error('Replace the missing or unreadable clip ' + c.name + ' and retry.');
  return (g) => {
    const { width: W, height: H } = g.canvas; g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
    if (!source || !w) return;
    paintFramed(g, source, w, h, c?.framing, c ? sourceAt(c, t) : 0);
  };
}
/** Baked edits are independent silent layers between live effects. */
async function paintMoments(g: Context, moments: Moment[], t: number, pictures: Pictures, frame: number, exact: boolean) {
  const { width, height } = g.canvas;
  let group: Moment[] = [];
  const flush = async () => {
    if (!group.length) return;
    const effects = pictures.effects ??= new EffectPass();
    try {
      await effects.prepare();
      if (frame === pictures.frame) effects.paint(g, group, t);
    } catch { throw new Error('Moment effects need WebGL. Enable graphics acceleration or remove the effects to export.'); }
    group = [];
  };
  for (const m of moments) {
    const step = momentAt(m, t);
    if (!step?.power) continue;
    const layer = momentClip(m);
    if (!layer) { group.push(m); continue; }
    await flush();
    if (frame !== pictures.frame) return;
    const player = await pictures.video(layer);
    if (frame !== pictures.frame) return;
    if (!player || (exact && !await seekTo(player, layer.from + t - layer.start)))
      throw new Error('This rendered section could not be read. Reopen the edit or remove the section.');
    if (frame !== pictures.frame) return;
    g.save();
    const box = m.render?.box;
    if (box) {
      g.beginPath();
      g.rect(box.left * width, box.top * height, box.width * width, box.height * height);
      g.clip();
    }
    g.globalAlpha = step.power;
    g.drawImage(player, 0, 0, width, height);
    g.restore();
  }
  await flush();
}
function blend(g: Context, pictures: Pictures, a: Paint, b: Paint, kind: TransitionKind, p: number) {
  const { width: w, height: h } = g.canvas;
  // Composite the entire incoming frame, including black bars and transparent areas.
  const layer = pictures.layer ??= document.createElement('canvas');
  if (layer.width !== w || layer.height !== h) { layer.width = w; layer.height = h; }
  const scratch = layer.getContext('2d')!;
  const zoom = (k: number) => { g.translate(w / 2, h / 2); g.scale(k, k); g.translate(-w / 2, -h / 2); };
  g.save();
  if (kind === 'black') {
    (p < 0.5 ? a : b)(g); g.globalAlpha = 1 - Math.abs(2 * p - 1); g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
  } else {
    g.save();
    if (kind === 'push') g.translate(-Math.round(w * p), 0);
    if (kind === 'zoom') zoom(1 + p * 0.4);
    a(g); g.restore(); b(scratch);
    if (kind === 'slide' || kind === 'push') g.translate(w - Math.round(w * p), 0);
    else if (kind === 'fade' || kind === 'zoom' || kind === 'blur') {
      g.globalAlpha = p; if (kind === 'zoom') zoom(1.4 - p * 0.4);
    } else {
      const horizontal = kind === 'left' || kind === 'right';
      g.beginPath(); g.rect(kind === 'left' ? w * (1 - p) : 0, kind === 'up' ? h * (1 - p) : 0, horizontal ? w * p : w, horizontal ? h : h * p); g.clip();
    }
    g.drawImage(layer, 0, 0);
    if (kind === 'blur' && p > 0 && p < 1) {
      const radius = Math.sin(Math.PI * p) * Math.min(w, h) / 32; g.globalAlpha = 1;
      if (typeof scratch.filter === 'string') { scratch.filter = `blur(${radius}px)`; scratch.drawImage(g.canvas, 0, 0); scratch.filter = 'none'; g.drawImage(layer, 0, 0); }
      else { const scale = 1 + radius; scratch.drawImage(g.canvas, 0, 0, w / scale, h / scale); g.drawImage(layer, 0, 0, w / scale, h / scale, 0, 0, w, h); }
    }
  }
  g.restore();
}

function drawCaptions(g: Context, e: Edit, t: number) {
  const active = e.captions?.filter((c) => c.text.trim() && t >= c.start && t < c.start + c.length);
  if (!active?.length) return 0;
  const { width: w, height: h } = g.canvas; const style = e.captionStyle ?? 'box';
  g.save(); g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  const size = Math.min(w, h) * 0.06; g.font = `700 ${size}px sans-serif`;
  const lines = active.flatMap((cue) => cue.text.split('\n')).flatMap((line) =>
    wrapLine(line.trim().replace(/\s+/g, ' '), w * 0.86, (row) => g.measureText(row).width));
  const lineHeight = size * 1.32; const block = lines.length * lineHeight;
  const scale = Math.min(1, h * 0.8 / block); g.translate(w / 2, h * 0.93); g.scale(scale, scale);
  lines.forEach((line, i) => {
    const y = (i + 0.5) * lineHeight - block; const width = Math.min(w * 0.86, g.measureText(line).width) + size * 0.66;
    if (style === 'box') { g.fillStyle = '#000c'; g.fillRect(-width / 2, y - lineHeight / 2, width, lineHeight + 0.5); }
    else { g.lineWidth = size * 0.13; g.strokeStyle = '#000'; g.strokeText(line, 0, y, w * 0.86); }
    g.fillStyle = style === 'yellow' ? '#ffdf52' : '#fff'; g.fillText(line, 0, y, w * 0.86);
  });
  g.restore(); return block * scale;
}
/** Draws one moment. Both players seek to their own source time before a frame is exported. */
export async function drawFrame(canvas: HTMLCanvasElement, e: Edit, t: number, pictures: Pictures, exact: boolean, original = false): Promise<void> {
  const frame = ++pictures.frame; const g = canvas.getContext('2d')!; const { width: W, height: H } = canvas;
  pictures.retain(e, t);
  const last = e.clips.at(-1); const c = clipAt(e, t) ?? (last && Math.abs(t - last.start - last.length) < 0.001 ? last : undefined);
  const next = c?.transition && e.clips[e.clips.indexOf(c) + 1];
  const incoming = next && t >= next.start ? next : undefined;
  const [a, b] = await Promise.all([picture(c, t, pictures, exact), picture(incoming, t, pictures, exact)]);
  if (frame !== pictures.frame) return;
  if (c?.transition && incoming) blend(g, pictures, a, b, c.transition.kind, Math.min(1, (t - incoming.start) / c.transition.length));
  else a(g);
  if (c && !original && e.moments?.some(m => t >= m.start && t < m.start + m.length)) {
    try {
      await paintMoments(g, e.moments, t, pictures, frame, exact);
      if (frame !== pictures.frame) return;
      pictures.warn?.('');
    } catch (error) {
      if (frame !== pictures.frame) return;
      if (!pictures.warn) throw error;
      pictures.warn((error as Error).message);
    }
  }
  const captions = drawCaptions(g, e, t);
  for (const title of e.titles) { if (t < title.start || t >= title.start + title.length) continue; const fade = Math.min(1, (t - title.start) / 0.25, (title.start + title.length - t) / 0.25); const size = Math.round(Math.min(W, H) * 0.085); g.save(); g.globalAlpha = Math.max(0, fade); g.font = `700 ${size}px 'Space Grotesk Variable', sans-serif`; g.textAlign = 'center'; g.fillStyle = '#fff'; g.shadowColor = 'rgba(0,0,0,.7)'; g.shadowBlur = size * 0.4; const lines = title.text.split('\n').flatMap((line) => wrapLine(line, W * 0.86, (row) => g.measureText(row).width)); lines.forEach((line, i) => g.fillText(line, W / 2, H * 0.86 - captions - (lines.length - 1 - i) * size * 1.12)); g.restore(); }
}
/** Decoded sound by source, and by clip where a clip plays at its own speed. */
type Files = Map<string, AudioBuffer | null>;
const soundKey = (c: Clip) => speedOf(c) === 1 ? c.assetId : c.id + '@' + speedOf(c);
const audible = (e: Edit, seconds: number) => [...e.clips.filter((c) => c.kind === 'video'), ...e.sounds].filter((c) => c.volume > 0 && c.length > 0 && c.start < seconds);
async function decode(list: Clip[], context: OfflineAudioContext, files: Files, signal?: AbortSignal) {
  for (const c of list) {
    signal?.throwIfAborted();
    if (!files.has(c.assetId)) {
      const blob = await asset(c.assetId);
      if (!blob) throw Error('An original file is missing. Add ' + c.name + ' again.');
      const input = c.kind === 'video' ? await (await import('@openhiggsfield/on-device')).audioForMix(blob, signal)
        : { bytes: await blob.arrayBuffer(), required: true };
      signal?.throwIfAborted();
      let track: AudioBuffer | null = null;
      if (input) {
        // decodeAudioData can detach the input. Read the track table first.
        const required = input.required || (await import('@openhiggsfield/on-device')).readCadence(input.bytes)?.audio !== false;
        try { track = await context.decodeAudioData(input.bytes); }
        catch { if (required) throw Error('Could not read the sound in ' + c.name + '. Replace it or mute it.'); }
      }
      files.set(c.assetId, track);
    }
    const normal = files.get(c.assetId);
    if (normal && speedOf(c) !== 1 && !files.has(soundKey(c))) {
      const { stretch } = await import('@openhiggsfield/on-device');
      const from = Math.round(c.from * normal.sampleRate); const length = Math.ceil(c.length * normal.sampleRate);
      const parts = Array.from({ length: normal.numberOfChannels }, (_, i) => normal.getChannelData(i).subarray(from, from + Math.ceil(length * speedOf(c))));
      const result = context.createBuffer(parts.length, length, normal.sampleRate);
      (await stretch(parts, normal.sampleRate, speedOf(c), length, signal)).forEach((samples, i) => result.copyToChannel(samples, i));
      files.set(soundKey(c), result);
    }
    if (!files.get(c.assetId) && c.kind === 'audio') throw new Error('A sound file could not be read. Replace it or mute it.');
  }
}
/** Schedules one clip with its volume, transitions and fades. */
function place(mix: OfflineAudioContext, out: AudioNode, e: Edit, c: Clip, files: Files) {
  const buffer = files.get(soundKey(c)); const from = speedOf(c) === 1 ? c.from : 0;
  if (!buffer || from >= buffer.duration) return false;
  const s = mix.createBufferSource(); const v = mix.createGain(); s.buffer = buffer;
  const i = e.clips.indexOf(c); const fades = soundFades(c);
  const enter = e.clips[i - 1]?.transition?.length || fades.enter; const leave = c.transition?.length || fades.leave;
  v.gain.setValueAtTime(enter ? 0 : c.volume, c.start);
  if (enter) v.gain.linearRampToValueAtTime(c.volume, c.start + enter);
  if (leave) {
    if (!enter || c.length - leave > enter + 1e-6) v.gain.setValueAtTime(c.volume, c.start + c.length - leave);
    v.gain.linearRampToValueAtTime(0, c.start + c.length);
  }
  s.connect(v).connect(out); s.start(c.start, from, c.length);
  return true;
}
type Ranges = { start: number; end: number }[];
let heardBefore: { key: string; ranges: Ranges } | undefined;
/** When something other than the lowered sounds is heard. Kept for the next Play, because finding out reads every file. */
async function voicesIn(e: Edit, seconds: number, files: Files, signal?: AbortSignal): Promise<Ranges> {
  const voices = audible(e, seconds).filter(c => !c.lower);
  const key = JSON.stringify([seconds, voices.map(c => [c.assetId, c.start, c.from, c.length, c.speed, c.volume, soundFades(c), c.transition?.length, e.clips[e.clips.indexOf(c) - 1]?.transition?.length])]);
  if (heardBefore?.key === key) return heardBefore.ranges;
  let ranges: Ranges = [];
  if (voices.length) {
    const mix = new OfflineAudioContext(1, Math.ceil(seconds * 16000), 16000);
    await decode(voices, mix, files, signal);
    if (voices.filter(c => place(mix, mix.destination, e, c, files)).length) {
      const sound = await mix.startRendering();
      const { soundLevels, voiceRanges } = await import('@openhiggsfield/on-device');
      ranges = voiceRanges(soundLevels(sound.getChannelData(0), sound.sampleRate));
    }
  }
  signal?.throwIfAborted();
  heardBefore = { key, ranges };
  return ranges;
}
/** Puts the sound of clips and the sound track into one recording. `whole` is the timeline to listen to for
 * voices when `e` leaves part of it out, as the preview does with clips that play by themselves. */
export async function mixSound(e: Edit, seconds: number, speech = false, signal?: AbortSignal, whole = e): Promise<AudioBuffer | null> {
  const heard = audible(e, seconds);
  if (!heard.length) return null;
  const rate = speech ? 16000 : 48000; const mix = new OfflineAudioContext(speech ? 1 : 2, Math.ceil(seconds * rate), rate);
  const files: Files = new Map();
  await decode(heard, mix, files, signal);
  // Analysis gets its own files, so a copy read at its lower sample rate can never end up in the mix.
  const voices = heard.some(c => c.lower) ? await voicesIn(whole, seconds, new Map(), signal) : [];
  let any = false;
  for (const c of heard) {
    let out: AudioNode = mix.destination;
    if (c.lower && voices.length) {
      const { lowered } = await import('@openhiggsfield/on-device');
      const under = mix.createGain();
      lowered(voices, c.lower, c.start, c.start + c.length).forEach(([at, gain], i) => i ? under.gain.linearRampToValueAtTime(gain, at) : under.gain.setValueAtTime(gain, at));
      under.connect(mix.destination);
      out = under;
    }
    if (place(mix, out, e, c, files)) any = true;
  }
  return any ? mix.startRendering() : null;
}
