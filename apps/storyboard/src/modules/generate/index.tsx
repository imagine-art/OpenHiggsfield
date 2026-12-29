import { useEffect, useRef, useState } from "react";
import { getAsset, putAsset, useAssetUrl } from "../../core/assets.ts";
import type { Project, Shot } from "../../core/model.ts";
import { updateProject, useProject, useSelectedShot } from "../../core/store.ts";
import type { UiModule } from "../../modules.ts";
import { api, clipSeconds, defaultPrompt } from "./request.ts";

/** Changes one shot's data without overwriting edits made while a job was running. */
const change = (shotId: string, edit: (shot: Shot) => Shot) =>
  updateProject((p) => ({ ...p, shots: p.shots.map((s) => (s.id === shotId ? edit(s) : s)) }));
const jobOf = (shot: Shot) => (shot.extras.generate as { jobId?: string } | undefined)?.jobId;
const setJob = (shotId: string, jobId?: string) => change(shotId, (s) => ({ ...s, extras: { ...s.extras, generate: { jobId } } }));

// Kept in memory only, so it survives switching tabs but not a reload.
let rememberedKey = "";
// Shots whose job is being started, so switching tabs cannot start (and pay for) a second one.
const starting = new Set<string>();

function Form({ project, shot }: { project: Project; shot: Shot }) {
  const [key, setKey] = useState(rememberedKey);
  const [prompt, setPrompt] = useState(() => defaultPrompt(project, shot));
  const [useImage, setUseImage] = useState(!!shot.imageId);
  const [resolution, setResolution] = useState("720p");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const stop = useRef(new AbortController());
  const clip = useAssetUrl(shot.videoId);
  const jobId = jobOf(shot);
  const seconds = clipSeconds(shot);

  useEffect(() => {
    stop.current = new AbortController();
    return () => stop.current.abort();
  }, []);

  const follow = async (id: string) => {
    const { signal } = stop.current;
    for (let attempt = 0; attempt < 240; attempt++) {
      const job = (await (await api(`status?id=${encodeURIComponent(id)}`, key, { signal })).json()) as { status: string };
      if (job.status === "failed") {
        setJob(shot.id);
        throw new Error("The generation failed. ImagineArt refunds failed jobs.");
      }
      if (job.status === "completed") {
        setStatus("Downloading the video...");
        const video = await (await api(`video?id=${encodeURIComponent(id)}`, key, { signal })).blob();
        const videoId = await putAsset(video);
        change(shot.id, (s) => ({ ...s, videoId, extras: { ...s.extras, generate: {} } }));
        return setStatus("The video is saved on this shot.");
      }
      setStatus("Generating. This can take several minutes.");
      await new Promise((resolve) => setTimeout(resolve, 5000));
      signal.throwIfAborted();
    }
    throw new Error("Still running. Use Check job later.");
  };

  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    try {
      await work();
    } catch (error) {
      if (!stop.current.signal.aborted) setStatus(error instanceof Error ? error.message : "Something went wrong");
    }
    setBusy(false);
  };

  const generate = () => {
    if (!confirm(`Generate a ${seconds} s ${resolution} video? This spends credits on your ImagineArt account.`)) return;
    starting.add(shot.id);
    void run(async () => {
      let image_url: string | undefined;
      if (useImage) {
        const image = await getAsset(shot.imageId!);
        if (!image) throw new Error("The reference image is missing from this browser.");
        setStatus("Uploading the reference image...");
        image_url = ((await (await api("upload", key, { method: "POST", headers: { "content-type": image.type }, body: image })).json()) as { url: string }).url;
      }
      setStatus("Starting...");
      const model = useImage ? "kling-4.0-frames" : "kling-4.0";
      const job = (await (await api("start", key, { method: "POST", body: JSON.stringify({ model, prompt, duration: seconds, resolution, image_url }) })).json()) as { id: string };
      setJob(shot.id, job.id);
      starting.delete(shot.id);
      await follow(job.id);
    }).finally(() => starting.delete(shot.id));
  };

  return (
    <>
      <p className="muted">
        Uses Kling 4 on the ImagineArt API with your own key. The key goes to the local server and on to ImagineArt, and is not saved.
        This connection has only been tested against a stand-in, not the real service.
      </p>
      <label>ImagineArt API key<input type="password" autoComplete="off" value={key} onChange={(e) => setKey((rememberedKey = e.target.value.trim()))} /></label>
      <label>Prompt<textarea rows={4} maxLength={2000} value={prompt} onChange={(e) => setPrompt(e.target.value)} /></label>
      <div className="row">
        <label>Resolution<select value={resolution} onChange={(e) => setResolution(e.target.value)}><option>720p</option><option>1080p</option></select></label>
        <label><span><input type="checkbox" checked={useImage} disabled={!shot.imageId} onChange={(e) => setUseImage(e.target.checked)} /> Start from the reference image</span></label>
        <span className="muted">{seconds} s clip{seconds !== shot.durationSec ? " (the model takes 3 to 30 s)" : ""}</span>
      </div>
      <div className="row">
        <button disabled={busy || starting.has(shot.id) || !key || !prompt.trim() || !!jobId} onClick={generate}>Generate video (uses credits)</button>
        {jobId && <button disabled={busy || !key} onClick={() => void run(() => follow(jobId))}>Check job</button>}
        {jobId && <button disabled={busy} onClick={() => confirm("Stop tracking this job? It may still finish and be charged.") && setJob(shot.id)}>Forget job</button>}
      </div>
      <p role="status">{status}</p>
      {clip && <video src={clip} controls className="frame" />}
    </>
  );
}

function Generate() {
  const project = useProject();
  const shot = useSelectedShot();
  return (
    <>
      <h2>Generate video{shot ? ` for ${shot.title}` : ""}</h2>
      {shot ? <Form key={shot.id} project={project} shot={shot} /> : <p>Add a shot first.</p>}
    </>
  );
}

export default { id: "generate", title: "Generate video", order: 70, Component: Generate } satisfies UiModule;
