"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { Download, Film } from "lucide-react";
import { addClip, newEdit, type EditCard } from "@/components/editor/edit";
import { lengthOfMedia } from "@/components/editor/film";
import { edits } from "@/components/editor/requests";
import { save } from "@/components/editor/media";
import { useAskBeforeUpload } from "@/lib/api";
import { postFile } from "@/lib/upload";
import s from "./audio-entry.module.css";

const designs = [
  ["Dusk", "#2f164f", "#d35646", "#ffeaa8"],
  ["Tide", "#0f3046", "#087683", "#b1ffdd"],
  ["Petal", "#421731", "#b5367c", "#ffdbef"],
  ["Night", "#101836", "#405b90", "#fedc8d"],
];

function paint(canvas: HTMLCanvasElement, design: number, message: string, from: string) {
  const g = canvas.getContext("2d");
  if (!g) return;
  const [, a, b, accent] = designs[design];
  const sky = g.createLinearGradient(0, 0, 1280, 720);
  sky.addColorStop(0, a);
  sky.addColorStop(1, b);
  g.fillStyle = sky;
  g.fillRect(0, 0, 1280, 720);
  for (let i = 0; i < 145; i++) {
    const x = (i * 179) % 1280;
    const y = (i * i * 37) % 720;
    g.fillStyle = accent + "ab";
    g.beginPath();
    g.arc(x, y, 1 + (i % 5) / 2, 0, Math.PI * 2);
    g.fill();
  }
  for (let i = 0; i < 5; i++) {
    g.fillStyle = i % 2 ? a + "66" : accent + "22";
    g.beginPath();
    g.moveTo(0, 720);
    for (let x = 0; x <= 1280; x += 4) g.lineTo(x, 540 + 35 * i + 65 * Math.sin(x / (95 + design * 21) + 1.2 * i));
    g.lineTo(1280, 720);
    g.fill();
  }
  g.textAlign = "center";
  g.fillStyle = accent;
  g.font = "54px Georgia, serif";
  g.fillText("✧    ✦    ✧", 640, 218);
  g.fillStyle = "#ffffff";
  g.font = "bold 91px Georgia, serif";
  g.fillText(message, 640, 351, 1150);
  g.font = "40px sans-serif";
  g.fillText(from, 640, 438, 1080);
}

export function Greeting() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const audio = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState("Happy birthday");
  const [from, setFrom] = useState("With love");
  const [design, setDesign] = useState(0);
  const [recording, setRecording] = useState<File>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const active = useRef<AbortController | null>(null);
  const router = useRouter();
  const ask = useAskBeforeUpload({ hold: false });
  const cache = useQueryClient();
  useEffect(() => () => active.current?.abort(), []);
  useEffect(() => { if (canvas.current) paint(canvas.current, design, message, from); }, [design, message, from]);

  async function transfer(editor: boolean) {
    const picture = canvas.current;
    if (active.current || !picture || (editor && ask())) return;
    const job = new AbortController();
    active.current = job;
    setBusy(true);
    setError("");
    try {
      const image = await new Promise<Blob>((resolve, reject) => picture.toBlob((b) => b ? resolve(b) : reject(new Error("Could not save this card."))));
      if (!editor) return save(image, "greeting.png");
      if (recording && (!recording.type.startsWith("audio/") || !recording.size || recording.size > 50 * 1024 * 1024)) throw new Error("Choose an audio recording of up to 50 MB.");
      const duration = recording ? await lengthOfMedia(recording, "audio") : 5;
      if (!Number.isFinite(duration) || duration < 0.5 || duration > 60) throw new Error("Choose a recording between half a second and one minute.");
      const frame = await postFile(new File([image], "greeting.png", { type: "image/png" }), job.signal);
      let doc = addClip(newEdit("Greeting card"), { kind: "image", assetId: frame.url, full: duration, length: duration, name: "Greeting" });
      if (recording) {
        const audio = await postFile(recording, job.signal);
        doc = addClip(doc, { kind: "audio", assetId: audio.url, full: duration, length: duration, name: recording.name });
      }
      job.signal.throwIfAborted();
      const card = await edits<EditCard>("", "POST", { doc });
      void cache.invalidateQueries({ queryKey: ["assets"] });
      void cache.invalidateQueries({ queryKey: ["editor-projects"] });
      if (!job.signal.aborted) router.push("/editor?id=" + encodeURIComponent(card.id));
    } catch (error) {
      if (!job.signal.aborted) setError(error instanceof Error ? error.message : "Please try again.");
    } finally {
      active.current = null;
      setBusy(false);
    }
  }

  return <section className={s.greeting}>
    <h1>Musical cards</h1>
    <p>Pair a greeting with your own recording.</p>
    <div className={s.actions}>
      <button onClick={() => void transfer(false)} disabled={busy}><Download size={17} /> Save image</button>
      <button onClick={() => void transfer(true)} disabled={busy}><Film size={17} />{busy ? "Preparing…" : "Open in Editor"}</button>
    </div>
    <canvas width={1280} height={720} ref={canvas} role="img" aria-label={message + " · " + from} />
    <fieldset disabled={busy}>
      <legend>Card design</legend>
      <div className={s.actions}>
        {designs.map(([name], i) => <button key={name} onClick={() => setDesign(i)} aria-pressed={i === design}>{name}</button>)}
      </div>
      <label>Greeting<input value={message} onChange={(e) => setMessage(e.target.value)} maxLength={48} /></label>
      <label>Signature<input value={from} onChange={(e) => setFrom(e.target.value)} maxLength={68} /></label>
      <label>Soundtrack<input ref={audio} type="file" accept="audio/*" onChange={(e) => setRecording(e.target.files?.[0])} /></label>
      <p>Use a recording you own or have permission to use, up to 60 seconds. Opening Editor saves the picture and any recording in your Library. Export the film there.</p>
      {recording && <button className="underline" onClick={() => {
        if (audio.current) audio.current.value = "";
        setRecording(undefined);
      }}>Remove soundtrack</button>}
    </fieldset>
    {error && <p role="alert">{error}</p>}
  </section>;
}
