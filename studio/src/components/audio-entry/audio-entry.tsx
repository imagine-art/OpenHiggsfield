"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowUpRight, AudioLines } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Speech } from "@/components/audio-tools/voice/browser-voice";
import type { Voice } from "@/components/audio-tools/voice/files";
import { Scene } from "@/components/launch/art";
import { useAskBeforeUpload } from "@/lib/api";
import { postFileWithProgress } from "@/lib/upload";
import { Greeting } from "./greeting";
import s from "./audio-entry.module.css";

const voices = {
  "ai-voice-generator": ["Find the voice", "for your story", "Try four English voices on your device, then save a recording or send it to the Editor."],
  "ai-voice-over": ["Record a voiceover", "", "Write a line for your film and choose a voice. Use the Editor to time the narration to your footage."],
  "text-to-speech": ["Turn written words", "into speech", "Choose a voice and a speaking pace. Make a WAV in your browser, with no account or API key."],
  "voice-cloning": ["Use your own voice", "", "Choose a clear sample of your voice or one you have permission to use. Opening Speech saves it to your studio for review."],
} as const;
const sounds = [
  ["Rain", "A slow patter of rain on the skylight of a quiet railway station"],
  ["Wheels", "A single skateboard coasts across a wooden boardwalk"],
  ["Shore", "A small wave breaks against loose round stones on a beach"],
  ["Studio", "A camera shutter clicks twice, followed by the winding of film"],
];
type Route = keyof typeof voices | "ai-podcast-generator" | "epidemic-sfx-intro" | "musical-cards";

function StudioVoice({ page }: { page: keyof typeof voices }) {
  const clone = page === "voice-cloning";
  const [title, after, note] = voices[page];
  const [text, setText] = useState("");
  const [voice, setVoice] = useState<Voice>("af_heart");
  const [open, setOpen] = useState(false);
  const [sample, setSample] = useState<File>();
  const [permission, setPermission] = useState(false);
  const [progress, setProgress] = useState<number>();
  const [error, setError] = useState("");
  const active = useRef<AbortController | null>(null);
  const ask = useAskBeforeUpload({ hold: false });
  const router = useRouter();
  useEffect(() => () => active.current?.abort(), []);
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!clone) {
      if (text.trim()) setOpen(true);
      return;
    }
    if (active.current || (sample && (!permission || ask()))) return;
    const params = new URLSearchParams();
    if (text.trim()) params.set("prompt", text.trim());
    if (sample) {
      if (!sample.type.startsWith("audio/") || !sample.size || sample.size > 25 * 1024 * 1024) return setError("Choose an audio file of up to 25 MB.");
      const job = new AbortController();
      active.current = job;
      setError("");
      setProgress(0);
      try {
        const asset = await postFileWithProgress(sample, (p) => {
          if (!job.signal.aborted) setProgress(Math.round(100 * p));
        }, job.signal);
        job.signal.throwIfAborted();
        params.set("voice", asset.url);
      } catch (err) {
        if (!job.signal.aborted) setError(err instanceof Error ? err.message : "Try uploading your sample again.");
        return;
      } finally {
        active.current = null;
        setProgress(undefined);
      }
    }
    router.push("/audio/speech" + (params.size ? "?" + params : ""));
  }
  return <section className={s.voice} data-page={page}>
    <Scene mode={clone ? "video" : after ? "edit" : "image"} tag="audio" />
    <h1>{title}{after && <><br />{after}</>}</h1>
    <p>{note}</p>
    <form onSubmit={submit}>
      <div className={s.mark} aria-hidden><AudioLines size={78} /></div>
      <div className={s.controls}>
        <div>
          <textarea disabled={progress !== undefined} placeholder="Enter a line to read" aria-label="Narration" maxLength={clone ? 1200 : 5000} value={text} onChange={(e) => setText(e.target.value)} />
          {clone ? <input className={s.sample} type="file" accept="audio/*" disabled={progress !== undefined}
            aria-label="Voice sample" onChange={(e) => { setSample(e.target.files?.[0]); setPermission(false); setError(""); }} /> :
            <select aria-label="English voice" value={voice} onChange={(e) => setVoice(e.target.value as Voice)}>
              <option value="af_heart">Heart</option><option value="af_bella">Bella</option>
              <option value="am_adam">Adam</option><option value="am_michael">Michael</option>
            </select>}
        </div>
        {progress !== undefined ?
          <button type="button" onClick={() => active.current?.abort()}>Cancel {progress}%</button> :
          <button disabled={clone ? !!sample && !permission : !text.trim()}>{clone ? "Open Speech" : "Review voice"}</button>}
      </div>
    </form>
    {sample && <label className={s.consent}><input type="checkbox" checked={permission}
      disabled={progress !== undefined} onChange={(e) => setPermission(e.target.checked)} /> I have permission to use this voice.</label>}
    {error && <p role="alert">{error}</p>}
    <p className={s.caption}>{clone ? "The words go into the studio address. Keep private details out." : "US English · Free local synthesis · Review downloads before running."}</p>
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-h-[90dvh] grid-cols-1 overflow-y-auto sm:max-w-md">
        <DialogTitle>Make a voice recording</DialogTitle>
        <DialogDescription>Save a WAV or add your recording to a timeline. Saving to Library and Editor uploads the audio to your studio.</DialogDescription>
        <Speech initial={text} initialVoice={voice} />
      </DialogContent>
    </Dialog>
  </section>;
}

function Effects() {
  return <>
    <section className={s.effects}>
      <Scene mode="image" tag="foley" />
      <h1>Build the sound<br />of a scene</h1>
      <p>Describe a single sound, or add effects to your own clip using a configured model.</p>
      <div className={s.actions}><Link href="/audio/sfx">Create a sound</Link><Link href="/audio/video">Sound for video</Link></div>
    </section>
    <section className={s.ideas} aria-label="Sound ideas">
      {sounds.map(([name, idea], index) => <Link href={"/audio/sfx?prompt=" + encodeURIComponent(idea)} key={name}>
        <Scene mode={index % 2 ? "video" : "edit"} tag={"sound" + index} />
        <strong>{name}<ArrowUpRight size={20} /></strong><p>{idea}</p>
      </Link>)}
    </section>
  </>;
}

function Podcast() {
  return <section className={s.podcast}>
    <Scene mode="video" tag="pod" />
    <h1>Make a <span>podcast</span></h1>
    <p>Write a conversation line by line. Assign speakers, edit the dialogue and mix the recording with your own audio.</p>
    <div className={s.actions}><Link href="/audio/dialogue">Write a conversation <ArrowUpRight size={18} /></Link></div>
  </section>;
}

export function AudioEntry({ page }: { page: Route }) {
  return <div className={s.main}>
    {page === "musical-cards" ? <Greeting /> : page === "ai-podcast-generator" ? <Podcast /> :
      page === "epidemic-sfx-intro" ? <Effects /> : <StudioVoice page={page} />}
    <section className={s.links}>
      <h2>Finish your recording</h2>
      <p>Choose a studio to keep working with the audio.</p>
      <div>
        <Link href="/audio/clean">Clean a voice</Link><Link href="/audio/dialogue">Write dialogue</Link>
        <Link href="/audio/join">Join recordings</Link><Link href="/editor">Mix with video</Link>
        <Link href="/audio">All audio tools</Link>
      </div>
    </section>
  </div>;
}
