"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, ArrowUpRight, AudioLines, ImagePlus, Video } from "lucide-react";
import { Scene } from "@/components/launch/art";
import { LookMotif } from "@/components/shorts/look-motif";
import { useAskBeforeUpload } from "@/lib/api";
import { postFileWithProgress } from "@/lib/upload";
import { MIXED_PRESETS } from "@/lib/catalog/mixed-media";
import s from "./video-entry.module.css";

function Mix() {
  const [index, setIndex] = useState(0);
  const look = MIXED_PRESETS[index]!;
  const href = "/mixed-media?preset=" + look.id;
  const count = MIXED_PRESETS.length;
  const change = (by: number) => setIndex((index + count + by) % count);
  return <>
    <section className={s.mixed}>
      <h1>Make every <span>frame</span><br />a work of art</h1>
      <Link href="/mixed-media">Start a clip</Link>
      <div className={s.beforeAfter} role="img" aria-label="Two painted treatments of a coastal landscape">
        <Scene mode="video" tag="mixOriginal" />
        <div><Scene mode="video" tag="mixEdited" /></div>
      </div>
    </section>
    <section className={s.styles}>
      <h2>Choose your first look</h2>
      <div className={s.preview}>
        <div style={{ filter: "hue-rotate(" + look.hue + "deg)" }}><Scene mode="image" tag="mixPicker" /></div>
        <LookMotif id={look.id} hue={look.hue} />
      </div>
      <div aria-live="polite"><h3>{look.name}</h3><p>{look.description}</p></div>
      <div className={s.actions}>
        <button type="button" aria-label="Previous look" onClick={() => change(-1)}><ArrowLeft size={20} /></button>
        <Link href={href}>Use this look <ArrowUpRight size={18} /></Link>
        <button type="button" aria-label="Next look" onClick={() => change(1)}><ArrowRight size={20} /></button>
      </div>
    </section>
  </>;
}

type Source = "image" | "video";
function Sync() {
  const [source, setSource] = useState<Source>("image");
  const [portrait, setPortrait] = useState<File>();
  const [clip, setClip] = useState<File>();
  const [audio, setAudio] = useState<File>();
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const router = useRouter();
  const ask = useAskBeforeUpload({ hold: false });
  const active = useRef<AbortController | null>(null);
  const stored = useRef(new WeakMap<File, string>());
  const file = source === "image" ? portrait : clip;
  useEffect(() => () => active.current?.abort(), []);

  async function review() {
    if (active.current || ask()) return;
    if (!file || !audio) return setError("Select a portrait or clip and a voice recording.");
    if (!file.type.startsWith(source + "/") || !audio.type.startsWith("audio/") || !file.size || !audio.size) {
      return setError("Choose a readable picture or video and a sound file.");
    }
    const job = new AbortController();
    active.current = job;
    setError("");
    const put = async (f: File, label: string) => {
      const url = stored.current.get(f);
      if (url) return url;
      setStatus("Adding " + label);
      const asset = await postFileWithProgress(f, (value) => {
        if (!job.signal.aborted) setStatus(label + " · " + Math.round(value * 100) + "%");
      }, job.signal);
      job.signal.throwIfAborted();
      stored.current.set(f, asset.url);
      return asset.url;
    };
    try {
      const inputs = new URLSearchParams();
      inputs.set(source, await put(file, source === "image" ? "Portrait" : "Video"));
      inputs.set("audio", await put(audio, "Voice"));
      job.signal.throwIfAborted();
      router.push("/lipsync?" + inputs);
    } catch (err) {
      if (!job.signal.aborted) setError(err instanceof Error ? err.message : "Please try again.");
    } finally {
      active.current = null;
      setStatus("");
    }
  }

  return <>
    <aside className={s.rail}>
      <h2>Prepare a clip</h2>
      <p>Use a picture of a single speaker facing the camera, or a clip where the face stays visible.</p>
      <p>Bring a clear recording with one voice. You can record your part or make a voice in Speech.</p>
      <Link href="/text-to-speech">Open Speech</Link>
      <Link href="/audio/clean">Clean a recording</Link>
    </aside>
    <section className={s.sync}>
      <h1>Make a portrait speak<br />or sync a real clip</h1>
      <div className={s.creator}>
        <div className={s.heroArt}><Scene mode="edit" tag="talk" /></div>
        <div>
          <div className={s.actions}>
            {(["image", "video"] as const).map((kind) => <button key={kind} aria-pressed={source === kind} disabled={!!status}
              onClick={() => { setSource(kind); setError(""); }}>{kind === "image" ? "Portrait" : "Video"}</button>)}
          </div>
          <fieldset disabled={!!status}>
            <legend>Use recordings and likenesses you have permission to edit.</legend>
            <label>
              {source === "image" ? <ImagePlus /> : <Video />}
              <span>{file?.name || (source === "image" ? "Choose a portrait" : "Choose a clip")}</span>
              <input key={source} type="file" accept={source === "image" ? "image/jpeg,image/png,image/webp" : "video/mp4,video/webm,video/quicktime"}
                aria-label={source === "image" ? "Portrait file" : "Video file"}
                onChange={(e) => { (source === "image" ? setPortrait : setClip)(e.target.files?.[0]); setError(""); }} />
            </label>
            <label>
              <AudioLines /><span>{audio?.name || "Choose a recording"}</span>
              <input type="file" accept="audio/*" aria-label="Voice recording" onChange={(e) => { setAudio(e.target.files?.[0]); setError(""); }} />
            </label>
            <button type="button" onClick={() => void review()}>Review in studio <ArrowRight size={18} /></button>
          </fieldset>
          {status && <button type="button" onClick={() => active.current?.abort()}>Cancel · {status}</button>}
          {error && <p role="alert">{error}</p>}
          <p>Review uploads the two files to your studio. Pick a model and check the settings there.</p>
        </div>
      </div>
    </section>
    <section className={s.styles}>
      <h2>Choose a starting point</h2>
      <div className={s.actions}>
        <Link href="/lipsync">Open the full studio</Link>
        <Link href="/genjutsu-intro">Explore video swap</Link>
        <Link href="/text-to-speech">Make a new voice</Link>
        <Link href="/audio/clean">Clean a recording</Link>
        <Link href="/editor">Edit a clip</Link>
      </div>
    </section>
  </>;
}

export function VideoEntry({ page }: { page: "lipsync-studio" | "mixed-media-intro" }) {
  return <div className={s.main}>{page === "lipsync-studio" ? <Sync /> : <Mix />}</div>;
}
