"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowUpRight, Film, ImagePlus, Loader2, X } from "lucide-react";
import { connectedEngines } from "@/lib/connections";
import { engineForNextPage, useEngine, useStatus, useViewer } from "@/lib/api";
import { startClipPath, startModels, startOptions, startPath, type LaunchMode } from "@/lib/launch-draft";
import { postFileWithProgress } from "@/lib/upload";
import css from "./launch.module.css";

export function SetupLink() {
  const viewer = useViewer();
  if (viewer.isPending) return <span aria-busy className={css.setup}>Set up</span>;
  return <Link href={viewer.data?.owner ? "/settings#get-started" : "/connect"} className={css.setup}>Set up <ArrowUpRight size={14} /></Link>;
}

export function Brief({ mode, example, starter }: { mode: LaunchMode; example: string; starter?: { aspect: string; model?: string; clip?: "clip" | "remove" } }) {
  const router = useRouter();
  const status = useStatus().data;
  const [engine] = useEngine();
  const [explicit, setExplicit] = useState(!!starter?.model);
  const inputId = useId();
  const picker = useRef<HTMLInputElement>(null);
  const job = useRef<AbortController | null>(null);
  const uploaded = useRef<{ file: File; url: string } | null>(null);
  const [error, setError] = useState("");
  const [progress, setProgress] = useState<number>();
  const [photo, setPhoto] = useState<File>();
  const [prompt, setPrompt] = useState("");
  const [model, setModel] = useState(starter?.model ?? startModels[mode][0]!.id);
  const [aspect, setAspect] = useState(starter?.aspect ?? (mode === "video" ? "16:9" : "1:1"));
  const [seconds, setSeconds] = useState(starter?.model === "oss-wan21-compact" ? 3 : 5);
  const [expanded, setExpanded] = useState(!!starter);
  const [preview, setPreview] = useState("");
  const clip = starter?.clip;
  const canUseApi = !clip && !!status && !status.viewer && status.engineMode !== "open" && connectedEngines(status).cloud;
  const useApi = canUseApi && !explicit && engine === "cloud";
  const video = mode === "video";
  const editing = mode === "edit" || (mode === "image" && !!photo);
  const active = editing ? "edit" : mode;
  const options = startOptions(active, model);
  const busy = progress !== undefined;

  useEffect(() => () => job.current?.abort(), []);
  useEffect(() => () => {
    if (preview) URL.revokeObjectURL(preview);
  }, [preview]);
  function choose(file?: File) {
    if (!file || busy) return;
    setError("");
    const allowed = clip ? ["video/mp4", "video/webm", "video/quicktime", "video/x-m4v"] : ["image/png", "image/jpeg", "image/webp"];
    if (!allowed.includes(file.type) || file.size === 0 || file.size > 200 * 1024 * 1024) {
      setError(clip ? "Choose an MP4, MOV or WebM clip up to 200 MB." : "Choose a JPG, PNG or WebP picture up to 200 MB.");
      return;
    }
    uploaded.current = null;
    setPreview(URL.createObjectURL(file));
    setPhoto(file);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (job.current) return;
    if (!photo && editing) return picker.current?.click();
    if (!prompt.trim() && !photo) {
      setError("Describe what you want to make, or add a picture.");
      document.getElementById(inputId)?.focus();
      return;
    }
    const task = new AbortController();
    job.current = task;
    setError("");
    try {
      if (photo && uploaded.current?.file !== photo) {
        setProgress(0);
        const asset = await postFileWithProgress(photo, value => {
          if (!task.signal.aborted) setProgress(Math.round(100 * value));
        }, task.signal);
        task.signal.throwIfAborted();
        uploaded.current = { file: photo, url: asset.url };
      }
      const path = clip ? startClipPath(clip, prompt, uploaded.current?.url) : startPath({ mode: active, prompt, id: options.model.id, api: useApi, aspect, seconds,
        image: photo ? uploaded.current?.url : undefined });
      engineForNextPage(useApi ? "cloud" : "open");
      router.push(path);
    } catch (e) {
      if (!task.signal.aborted) setError(e instanceof Error ? e.message : "Could not open the studio. Please try again.");
    } finally {
      if (job.current === task) {
        job.current = null;
        setProgress(undefined);
      }
    }
  }

  return (
    <div id="brief" className={css.launcher} data-kind={mode} data-starter={starter ? "" : undefined}>
      <input ref={picker} type="file" accept={clip ? "video/mp4,video/webm,video/quicktime,video/x-m4v" : "image/png,image/jpeg,image/webp"} hidden aria-label={clip ? "Source clip" : "Starting picture"}
        onChange={event => { choose(event.target.files?.[0]); event.target.value = ""; }} />
      {mode === "edit" && !photo && !starter ? (
        <button className={css.choose} type="button" onClick={() => picker.current?.click()}>
          <ImagePlus size={19} /> Choose a picture
        </button>
      ) : <>
        {video && !expanded && <button type="button" className={css.reveal} onClick={() => {
          setExpanded(true);
          requestAnimationFrame(() => document.getElementById(inputId)?.focus());
        }}>Plan a shot <ArrowUpRight size={18} /></button>}
        <form className={css.compose} onSubmit={submit} data-open={expanded} aria-label="Start a project"
          onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); choose(e.dataTransfer.files[0]); }}>
          <div className={css.fields}>
            <div className={css.writing}>
              <button type="button" className={css.file} aria-label={clip ? (photo ? "Remove clip" : "Add clip") : photo ? "Remove picture" : "Add picture"} disabled={busy}
                style={!clip && photo && preview ? { backgroundImage: "linear-gradient(#0004,#0006), url(" + preview + ")" } : undefined}
                onClick={() => {
                  if (!photo) return picker.current?.click();
                  setPhoto(undefined);
                  setPreview("");
                  uploaded.current = null;
                  setError("");
                }}>
                {photo ? <X size={18} /> : clip ? <Film size={18} /> : <ImagePlus size={17} />}
              </button>
              <textarea id={inputId} aria-label="Prompt" placeholder={editing && !starter ? "What would you like to change?" : example} rows={2}
                maxLength={clip === "remove" ? 300 : 1600} disabled={busy} value={prompt} onChange={e => { setPrompt(e.target.value); setError(""); }} />
            </div>
            <div className={css.options}>
              {clip ? <>
                <span>{clip === "remove" ? "Object removal" : "Mixed Media"}</span>
                <button className={css.sample} type="button" disabled={busy} onClick={() => picker.current?.click()}>{photo ? "Replace" : "Upload"}</button>
                <button className={css.sample} type="button" disabled={busy} onClick={() => {
                  if (!prompt.trim()) { setPrompt(example); setError(""); }
                  document.getElementById(inputId)?.focus();
                }}>{prompt.trim() ? "Edit" : "Sample"}</button>
              </> : <select aria-label="Model" value={useApi ? "api" : options.model.id} disabled={busy || (editing && !useApi)}
                onChange={e => {
                  setExplicit(e.target.value !== "api");
                  if (e.target.value === "api") return;
                  setModel(e.target.value);
                  if (!startOptions(mode, e.target.value).lengths.includes(seconds)) setSeconds(5);
                }}>
                {canUseApi && engine === "cloud" && <option value="api">Connected API</option>}
                {options.family.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
              </select>}
              {video && <select aria-label="Duration" value={seconds} disabled={busy} onChange={e => setSeconds(Number(e.target.value))}>
                {options.lengths.map(d => <option key={d} value={d}>{d} s</option>)}
              </select>}
              {!editing && <select aria-label="Aspect ratio" value={aspect} disabled={busy} onChange={e => setAspect(e.target.value)}>
                {options.shapes.map(s => <option key={s}>{s}</option>)}
              </select>}
              {starter && video && <button className={css.sample} type="button" disabled={busy} onClick={() => {
                if (!prompt.trim()) { setPrompt(example); setError(""); }
                document.getElementById(inputId)?.focus();
              }}>{prompt.trim() ? "Edit" : "Sample"}</button>}
              {editing && !clip && <span>Original size</span>}
            </div>
          </div>
          {!busy ? <button type="submit" className={css.go}>{clip && !photo ? "Add clip" : editing && !photo ? "Add picture" : editing ? "Open edit" : "Open studio"} <ArrowUpRight size={17} /></button>
            : <button type="button" className={css.go} onClick={() => job.current?.abort()}>
              <Loader2 className="animate-spin" size={16} /> Cancel {progress}%
            </button>}
        </form>
      </>}
      {error ? <p role="alert" className={css.notice}>{error}</p> :
        photo && <p className={css.notice} role="status">{clip ? "Selected " + photo.name + "." : editing ? "Your picture will be the original." : "This picture is your opening frame."} Continue to save it in this studio.</p>}
    </div>
  );
}
