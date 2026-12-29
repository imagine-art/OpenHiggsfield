"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowUpRight, Copy, Play } from "lucide-react";
import { Scene } from "@/components/launch/art";
import { example, formats, listModels, types, type Model, type ModelType, type Format } from "./catalog";
import s from "./studio-api.module.css";

const state = { real: "Connected", demo: "Simulated", refused: "Setup needed" };
const labels = { image: "Images", video: "Videos", audio: "Audio", text: "Text", model3d: "3D models" };

export function StudioApi() {
  const [kind, setKind] = useState<ModelType>("image");
  const [words, setWords] = useState("");
  const [format, setFormat] = useState<Format>("HTTP");
  const [feedback, setFeedback] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [models, setModels] = useState<Model[]>();
  const current = useRef<AbortController | null>(null);
  const code = example(kind, words, format);
  useEffect(() => () => current.current?.abort(), []);

  async function run() {
    if (current.current) return;
    const job = new AbortController();
    current.current = job;
    setBusy(true);
    setError("");
    setModels(undefined);
    try {
      const list = await listModels(kind, words, job.signal);
      if (!job.signal.aborted) setModels(list);
    } catch (e) {
      if (!job.signal.aborted) setError(e instanceof TypeError ? "Can't reach the studio. Check your connection." :
        e instanceof Error ? e.message : "Try the catalog again.");
    } finally {
      setBusy(false);
      current.current = null;
    }
  }
  function reset() {
    setModels(undefined);
    setError("");
    setFeedback("");
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
      setFeedback("Copied");
    } catch { setFeedback("Select the example and copy it manually."); }
  }

  return <div className={s.main}>
    <section className={s.hero}>
      <Scene mode="image" tag="surface" />
      <nav aria-label="Breadcrumb"><Link href="/">Home</Link> / Studio API</nav>
      <h1>One studio API</h1>
      <p>Explore the models on this studio. Bring your image, video and sound tools into a script or your own application.</p>
      <div className={s.actions}>
        <a href="#catalog">Try the catalog <ArrowDown size={15} /></a>
        <a href="#guide">View the guide <ArrowDown size={15} /></a>
      </div>
      <Link className={s.quick} href="/settings#security">Access settings <ArrowUpRight size={14} /></Link>
    </section>
    <section id="catalog" className={s.catalog}>
      <h2>Query the catalog</h2>
      <p>Read the available models and their connection status. A lookup runs on this studio without creating a job or spending credits.</p>
      <form onSubmit={(e) => { e.preventDefault(); void run(); }}>
        <div className={s.filters}>
          <label>Category
            <select value={kind} disabled={busy} onChange={(e) => { setKind(e.target.value as ModelType); reset(); }}>
              {types.map((k) => <option key={k} value={k}>{labels[k]}</option>)}
            </select>
          </label>
          <label>Search models
            <input disabled={busy} value={words} onChange={(e) => { setWords(e.target.value); reset(); }} maxLength={90} placeholder="Model name or operation" />
          </label>
          {busy ? <button type="button" onClick={() => current.current?.abort()}>Stop</button> :
            <button type="submit"><Play size={15} /> Read models</button>}
        </div>
        <div role="group" className={s.formats} aria-label="Example language">
          {formats.map((f) => <button key={f} type="button" aria-pressed={f === format} onClick={() => { setFormat(f); setFeedback(""); }}>{f}</button>)}
        </div>
        <pre><code>{code}</code></pre>
        <button type="button" onClick={() => void copy()}><Copy size={15} /> Copy example</button>
        <span role="status">{feedback}</span>
        {format === "CLI" && <p>In the studio folder, use a POSIX shell. The CLI connects to the server selected in your CLI settings.</p>}
        {error && <p role="alert">{error}</p>}
        {models && <>
          <h3 role="status">{models.length} {models.length === 1 ? "model" : "models"} found</h3>
          {models.length === 0 && <p>Try a different category or clear your search.</p>}
          <ul aria-label="Model results">
            {models.map((m) => <li key={m.id}>
              <div><strong>{m.name}</strong><code>{m.id}</code></div>
              <span>{state[m.runs]}</span>
              <div>{m.opIds.join(", ")}</div>
            </li>)}
          </ul>
        </>}
      </form>
    </section>
    <section id="guide" className={s.catalog}>
      <h2>Connect to your studio</h2>
      <h3>1. Find a model</h3>
      <p>Use <code>GET /api/models</code> to see supported operations and model IDs. This page uses your normal studio access. Private installations may require an API token for external tools. Keep credentials on a server and out of shared links and browser code.</p>
      <h3>2. Review the request</h3>
      <p>From the studio folder, use <code>node bin/fuobe.mjs estimate --help</code> for the available controls. Check provider costs before sending any job. A connected model may be billed by the provider.</p>
      <h3>3. Find your output</h3>
      <p>The CLI and studio share the same Library. Use <code>GET /api/generations/&lt;id&gt;</code> for a job you own or open Library to review and download it.</p>
      <div className={s.actions}><Link href="/library">Open Library</Link><Link href="/plugins/blender">App imports</Link><Link href="/settings">Studio settings</Link></div>
    </section>
  </div>;
}
