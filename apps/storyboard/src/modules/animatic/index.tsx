import { useEffect, useRef, useState } from "react";
import { download, fileName } from "../../core/assets.ts";
import { useProject } from "../../core/store.ts";
import type { UiModule } from "../../modules.ts";
import { play } from "./player.ts";
import { recordingType } from "./timeline.ts";

function Animatic() {
  const project = useProject();
  const canvas = useRef<HTMLCanvasElement>(null);
  const running = useRef<AbortController | null>(null);
  const [status, setStatus] = useState<"idle" | "playing" | "recording">("idle");
  const [captions, setCaptions] = useState(true);
  const [error, setError] = useState("");
  const format = typeof MediaRecorder === "undefined" ? null : recordingType((t) => MediaRecorder.isTypeSupported(t));
  const total = project.shots.reduce((sum, s) => sum + s.durationSec, 0);

  useEffect(() => () => running.current?.abort(), []);

  const start = async (record: boolean) => {
    const context = canvas.current?.getContext("2d");
    if (!context || !project.shots.length) return;
    const controller = new AbortController();
    running.current = controller;
    setError("");
    setStatus(record ? "recording" : "playing");
    let recorder: MediaRecorder | undefined;
    const chunks: Blob[] = [];
    try {
      await play(context, project.shots, captions, controller.signal, () => {
        if (!record || !format) return;
        recorder = new MediaRecorder(canvas.current!.captureStream(30), { mimeType: format.type, videoBitsPerSecond: 6_000_000 });
        recorder.ondataavailable = (e) => chunks.push(e.data);
        recorder.start();
      });
      if (recorder) {
        const stopped = new Promise((resolve) => (recorder!.onstop = resolve));
        recorder.stop();
        await stopped;
        if (!controller.signal.aborted) download(new Blob(chunks, { type: format!.type }), fileName(project.title, format!.extension));
      }
    } catch (cause) {
      setError(`Could not play or record: ${cause instanceof Error ? cause.message : cause}`);
    }
    setStatus("idle");
  };

  return (
    <>
      <h2>Animatic</h2>
      <p className="muted">Plays your shots back to back with simulated camera moves on the reference images, and any video clip a shot has. It is a timing preview without sound, not generated video.</p>
      <canvas ref={canvas} width={1280} height={720} aria-label="Animatic player" />
      <div className="row">
        <button disabled={status !== "idle" || !total} onClick={() => void start(false)}>Play {total} s</button>
        <button disabled={status !== "idle" || !total || !format} onClick={() => void start(true)}>Export {format?.extension ?? "video"}</button>
        <button disabled={status === "idle"} onClick={() => running.current?.abort()}>Stop</button>
        <label><span><input type="checkbox" checked={captions} disabled={status !== "idle"} onChange={(e) => setCaptions(e.target.checked)} /> Captions</span></label>
      </div>
      {status === "recording" && <p role="status">Recording in real time, about {total} s. Keep this tab visible.</p>}
      {!format && <p className="muted">This browser cannot record video, so export is off.</p>}
      {error && <p role="alert">{error}</p>}
    </>
  );
}

export default { id: "animatic", title: "Animatic", order: 30, Component: Animatic } satisfies UiModule;
