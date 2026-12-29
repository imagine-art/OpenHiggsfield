"use client";

import { writeMovie } from "@/components/editor/movie";
import { probeBlob } from "@/lib/media-probe";
import { checkDuration, localVideo, maxBytes, placeVideo, type LocalDraft } from "./geometry";

function wait(video: HTMLVideoElement, event: "loadeddata" | "seeked", signal: AbortSignal, start: () => void): Promise<void> {
  signal.throwIfAborted();
  return new Promise((resolve, reject) => {
    const end = (error?: Error) => {
      clearTimeout(timeout);
      video.removeEventListener(event, ready);
      video.removeEventListener("error", failed);
      signal.removeEventListener("abort", stopped);
      if (error) reject(error);
      else resolve();
    };
    const ready = () => end();
    const failed = () => end(new Error("The browser couldn’t decode this video. Choose another clip."));
    const stopped = () => end(signal.reason);
    const timeout = setTimeout(failed, 12000);
    video.addEventListener(event, ready);
    video.addEventListener("error", failed);
    signal.addEventListener("abort", stopped, { once: true });
    start();
  });
}

export async function reframe(draft: LocalDraft, mute: boolean, signal: AbortSignal, progress: (value: number) => void) {
  if (!localVideo(draft.source)) throw new Error("Choose a clip from this Library.");
  const response = await fetch(draft.source, { cache: "no-store", signal, redirect: "error" });
  if (!response.ok) throw new Error("The clip could not be read. Check your connection and try again.");
  const sizeError = "Choose a video under 96 MB.";
  if (Number(response.headers.get("content-length")) > maxBytes) throw new Error(sizeError);
  const blob = await response.blob();
  if (blob.size > maxBytes) throw new Error(sizeError);
  const url = URL.createObjectURL(blob);
  const el = document.createElement("video");
  el.muted = el.playsInline = true;
  try {
    await wait(el, "loadeddata", signal, () => { el.src = url; });
    const seconds = el.duration;
    checkDuration(seconds);
    const { width, height, left, top, w, h } = placeVideo(el.videoWidth, el.videoHeight, draft);
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) throw new Error("This browser couldn’t prepare a video canvas.");
    // The shared browser probe understands MP4. Use the studio’s local header reader for WebM.
    let info: { fps?: number; hasAudio?: boolean } | null = await probeBlob(blob);
    if (!info) {
      const details = await fetch("/api/media/probe", {
        method: "POST", signal, redirect: "error",
        headers: { "Content-Type": "application/json" }, body: JSON.stringify({ url: draft.source }),
      });
      if (details.ok) info = await details.json();
    }
    const fps = Math.max(1, Math.min(30, Math.round(info?.fps || 24)));
    let sound: AudioBuffer | null = null;
    if (!mute && info?.hasAudio !== false) {
      const mix = new OfflineAudioContext(2, Math.ceil(seconds * 48000), 48000);
      const audio = await mix.decodeAudioData(await blob.arrayBuffer()).catch(() => null);
      if (!audio) throw new Error("The sound could not be decoded. Choose Mute to export without it.");
      const track = mix.createBufferSource();
      track.buffer = audio;
      track.connect(mix.destination);
      track.start();
      sound = await mix.startRendering();
    }
    signal.throwIfAborted();
    return await writeMovie({
      canvas, seconds, fps, signal, sound, onProgress: progress,
      async draw(_, at) {
        signal.throwIfAborted();
        if (Math.abs(el.currentTime - at) > 0.0001) await wait(el, "seeked", signal, () => { el.currentTime = at; });
        ctx.fillStyle = "#090909";
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(el, left, top, w, h);
      },
    });
  } finally {
    el.removeAttribute("src");
    el.load();
    URL.revokeObjectURL(url);
  }
}
