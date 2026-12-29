"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { AudioLines, Download, ImagePlus, Upload, X } from "lucide-react";
import { Scene } from "@/components/launch/art";
import { LookMotif } from "@/components/shorts/look-motif";
import { usePresetActions } from "@/components/shorts/hooks";
import { VideoTrimmer, type VideoTrimmerHandle } from "@/components/studio/video-trimmer";
import { useAskBeforeUpload } from "@/lib/api";
import { SHORTS } from "@/lib/catalog/shorts";
import { useKeptDraft } from "@/lib/kept-draft";
import { postFileWithProgress } from "@/lib/upload";
import { defaults, looks, maxLength, readPlan, shortLink, type CelPlan } from "./cel";
import s from "./cel-video.module.css";

type Kind = "video" | "audio" | "image";
const allowances = { video: 200, audio: 50, image: 16 };
const message = (e: unknown) => e instanceof Error ? e.message : "Please try again.";

function checkUpload(kind: Kind, file: File) {
  if (!file.type.startsWith(kind + "/") || !file.size || file.size > allowances[kind] * 1024 * 1024) {
    throw new Error("Choose " + (kind === "video" ? "a " : "an ") + kind + " file up to " + allowances[kind] + " MB.");
  }
}

export function CelVideo() {
  const [plan, setPlan] = useState<CelPlan>(defaults);
  const { video, references, range, look, sound, result } = plan;
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [previewed, setPreviewed] = useState(false);
  const [revision, setRevision] = useState(0);
  const movie = useRef<HTMLInputElement>(null);
  const images = useRef<HTMLInputElement>(null);
  const recording = useRef<HTMLInputElement>(null);
  const panel = useRef<HTMLElement>(null);
  const trimmer = useRef<VideoTrimmerHandle>(null);
  const preview = useRef<HTMLCanvasElement>(null);
  const pending = useRef<AbortController | null>(null);
  const ask = useAskBeforeUpload({ hold: false });
  const router = useRouter();
  const cache = useQueryClient();
  const { create } = usePresetActions();
  const busy = !!status || create.isPending;
  const seconds = range ? range.endTime - range.startTime : 0;
  const style = looks[look];
  useEffect(() => () => pending.current?.abort(), []);
  useKeptDraft<CelPlan>("fuobe:kept:cel", plan, readPlan, setPlan,
    (p) => !p.video && !p.references.length && p.sound === "original" && !p.rays && !p.look && p.size === 480);
  function update(changes: Partial<CelPlan>) {
    setPlan((p) => ({ ...p, ...changes, result: undefined }));
    setPreviewed(false);
    setError("");
  }
  async function task(title: string, work: (signal: AbortSignal) => Promise<void>) {
    if (pending.current || create.isPending) return;
    const job = new AbortController();
    pending.current = job;
    setStatus(title);
    setError("");
    try {
      await work(job.signal);
    } catch (err) {
      if (!job.signal.aborted) setError(message(err));
    } finally {
      pending.current = null;
      setStatus("");
    }
  }
  async function save(file: File, signal: AbortSignal) {
    signal.throwIfAborted();
    const asset = await postFileWithProgress(file, (p) => {
      if (!signal.aborted) setStatus("Saving " + file.name + " · " + Math.round(100 * p) + "%");
    }, signal);
    signal.throwIfAborted();
    void cache.invalidateQueries({ queryKey: ["assets"] });
    return asset.url;
  }
  function upload(kind: Kind, el: HTMLInputElement) {
    const files = Array.from(el.files ?? []);
    el.value = "";
    if (!files.length || ask()) return;
    void task("Reading files", async (signal) => {
      if (kind === "image" && references.length + files.length > SHORTS.maxReferences) throw new Error("Use up to ten reference pictures.");
      for (const file of files) checkUpload(kind, file);
      const urls: string[] = [];
      for (const file of files) urls.push(await save(file, signal));
      if (kind === "video") {
        setRevision((v) => v + 1);
        update({ video: urls[0], range: null });
        requestAnimationFrame(() => panel.current?.scrollIntoView({ block: "start" }));
      } else if (kind === "audio") update({ sound: urls[0] });
      else update({ references: [...references, ...urls] });
    });
  }
  const choose = (target: HTMLInputElement | null) => {
    if (!busy && !ask()) target?.click();
  };
  const show = () => task("Drawing preview", async (signal) => {
    const canvas = preview.current;
    const blob = await trimmer.current?.grabFrame(range?.startTime, 800);
    if (!canvas || !blob) throw new Error("Wait for a frame or choose a different clip.");
    const image = await createImageBitmap(blob);
    try {
      const { brushes } = await import("./render");
      const paint = await brushes(plan, signal);
      signal.throwIfAborted();
      Object.assign(canvas, { width: image.width, height: image.height });
      canvas.getContext("2d", { willReadFrequently: true })!.drawImage(image, 0, 0);
      paint(canvas, 0);
      setPreviewed(true);
    } finally { image.close(); }
  });
  const render = () => {
    if (ask()) return;
    void task("Preparing frames", async (signal) => {
      const { renderCel } = await import("./render");
      const file = await renderCel(plan, signal, (p) => {
        if (!signal.aborted) setStatus("Drawing frames · " + Math.round(p * 100) + "%");
      });
      const result = await save(file, signal);
      setPlan((current) => ({ ...current, result }));
    });
  };
  async function model() {
    if (!video || !range || busy || ask()) return;
    setError("");
    try {
      const preset = references.length ? await create.mutateAsync({
        name: style.name, description: style.words, references,
      }) : null;
      router.push(shortLink(video, preset?.id ?? style.preset, range));
    } catch (err) { setError(message(err)); }
  }
  const action = <div className={s.actions}>
    <button disabled={busy} onClick={() => choose(movie.current)}><Upload size={17} /> {video ? "Replace clip" : "Choose a clip"}</button>
    {video ? <button disabled={busy} onClick={() => update({ video: null, range: null })}>Remove clip</button> : <a href="#styles">See styles</a>}
  </div>;
  const notice = <>
    {status && <div role="status"><p>{status}</p><button type="button" onClick={() => pending.current?.abort()}>Stop</button></div>}
    {error && <p role="alert">{error}</p>}
  </>;
  return <div className={s.main}>
    <input type="file" hidden ref={movie} aria-label="Source video" accept="video/mp4,video/webm,video/quicktime" onChange={(e) => upload("video", e.target)} />
    <input type="file" hidden ref={images} aria-label="Palette pictures" multiple accept="image/png,image/jpeg,image/webp" onChange={(e) => upload("image", e.target)} />
    <input type="file" hidden ref={recording} aria-label="Replacement recording" accept="audio/*" onChange={(e) => upload("audio", e.target)} />
    {!video ? <section className={s.hero}>
      <Scene mode="image" tag="cel" />
      <h1>Cel video</h1>
      <p>Give your footage ink contours, painted colors and motion lines. Export up to 44 seconds in this browser.</p>
      {action}
      <p className={s.note}>Choosing a file saves it to your studio. No model needed for the local effect.</p>
      {notice}
    </section> : <header><h1>Cel video</h1>{action}</header>}
    <section className={s.working} ref={panel} id="styles">
      {video && <div className={s.player}>
        <fieldset disabled={busy}>
          <legend>Choose up to 44 seconds</legend>
          <VideoTrimmer ref={trimmer} key={video + revision} src={video} min={0.5} max={maxLength} value={range}
            onChange={(range) => { if (!pending.current) update({ range }); }}
            onUnreadable={() => setError("This clip could not be opened. Try an H.264 MP4.")} />
        </fieldset>
        <canvas ref={preview} aria-label="Style preview" hidden={!previewed} />
        {result && <div>
          <video src={result} controls playsInline aria-label="Rendered clip" />
          <div className={s.actions}><a href={result} download="Cel-video.mp4"><Download size={16} /> Download MP4</a>
            <Link href={"/editing-room?video=" + encodeURIComponent(result)}>Edit this video</Link>
            <button disabled={busy} onClick={() => {
              setRevision((v) => v + 1);
              update({ ...defaults, video, look });
            }}>Restart with clip and style</button>
          </div>
        </div>}
      </div>}
      <div>
        <fieldset disabled={busy}>
          <legend>Choose a style</legend>
          <div className={s.gallery}>
            {looks.map((item, index) => <button key={item.name} aria-pressed={index === look} onClick={() => update({ look: index })}>
              <span style={{ background: "linear-gradient(145deg," + item.ink.map((c) => "#" + c).join(",") + ")" }}>
                <LookMotif id={item.preset} hue={140 + index * 47} />
              </span>
              {item.name}
            </button>)}
          </div>
          <p>{style.words}</p>
          <label className={s.check}><input type="checkbox" checked={plan.rays} onChange={(e) => update({ rays: e.target.checked })} /> Motion lines</label>
          <label className={s.row}>Output
            <select value={plan.size} onChange={(e) => update({ size: e.target.value === "480" ? 480 : 1080 })}>
              <option value="480">480p</option><option value="1080">1080p</option>
            </select>
          </label>
        </fieldset>
        {video && <>
          <fieldset disabled={busy}>
            <legend>Palette pictures · {references.length}/10</legend>
            <p>The browser blends colors from every picture with the chosen palette.</p>
            <div className={s.refs}>
              {references.map((url, i) => <button key={url + i} aria-label={"Remove reference " + (i + 1)} onClick={() => update({ references: references.filter((_, at) => at !== i) })}>
                <span style={{ backgroundImage: "url(" + JSON.stringify(url) + ")" }} /><X size={16} />
              </button>)}
            </div>
            <button disabled={references.length >= 10} onClick={() => choose(images.current)}><ImagePlus size={16} /> Add pictures</button>
          </fieldset>
          <fieldset disabled={busy}>
            <legend>Soundtrack</legend>
            <div className={s.actions}>
              <button aria-pressed={sound === "original"} onClick={() => update({ sound: "original" })}>Original</button>
              <button aria-pressed={sound === "silent"} onClick={() => update({ sound: "silent" })}>Silent</button>
              <button aria-pressed={sound.startsWith("/")} onClick={() => choose(recording.current)}><AudioLines size={16} /> Recording</button>
            </div>
            {sound.startsWith("/") && <audio src={sound} controls aria-label="New audio" />}
            <p>Use a recording you have permission to use. It starts with the selected clip and ends at the cut.</p>
          </fieldset>
          <div className={s.actions}>
            <button disabled={!range || busy} onClick={show}>Preview frame</button>
            <button disabled={!range || busy} onClick={render}>Render to Library</button>
          </div>
          {notice}
          <details>
            <summary>Use a video model instead</summary>
            <p>Open the selected range in Short Clips. The preset and references go with it. Select sound and size there. The model may use fewer pictures. You review the run before it starts.</p>
            {seconds < SHORTS.minSeconds && <p>Choose at least four seconds for the model.</p>}
            <button disabled={busy || seconds < SHORTS.minSeconds} onClick={model}>
              {create.isPending ? "Saving…" : references.length ? "Save look and review" : "Review in Short Clips"}
            </button>
          </details>
        </>}
      </div>
    </section>
  </div>;
}
