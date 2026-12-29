import { addClip, changeClip, newEdit } from "@/components/editor/edit";
import { drawFrame, mixSound, Pictures } from "@/components/editor/film";
import { movieSize, writeMovie } from "@/components/editor/movie";
import { probeUrl } from "@/lib/media-probe";
import { storedPath } from "@/lib/share";
import type { TrimRange } from "@/lib/trim-range";

export interface SelectionExport {
  url: string;
  range: TrimRange;
  signal: AbortSignal;
  onProgress: (fraction: number) => void;
  longSide?: number;
  fps?: number;
  paint?: (canvas: HTMLCanvasElement, sourceTime: number) => void | Promise<void>;
}

/** Render exactly the selected interval. The MP4 writer, picture seeks and audio mix
 * are shared with Editor. No model, network service or provider credential is needed. */
export async function exportSelection({ url, range, signal, onProgress, longSide, fps, paint }: SelectionExport) {
  const path = storedPath(url);
  const { startTime: start, endTime: end } = range;
  const seconds = end - start;
  if (!path || url !== "/api/files/" + path || start < 0 || !(seconds >= 0.49 && seconds <= 600)) {
    throw Error("Choose a saved clip and select between half a second and ten minutes.");
  }
  const pictures = new Pictures();
  const canvas = document.createElement("canvas");
  try {
    const info = await probeUrl(url);
    signal.throwIfAborted();
    const doc = addClip(newEdit(), { assetId: url, kind: "video", name: "Selection", full: end, length: seconds });
    const edit = changeClip(doc, doc.clips[0].id, { from: start });
    const video = await pictures.video(edit.clips[0]);
    if (!video?.videoWidth || !video.videoHeight || end > video.duration + 0.05) throw Error("This browser cannot read that selection. Try a shorter range or an MP4.");
    const longest = Math.max(video.videoWidth, video.videoHeight);
    const size = movieSize(video.videoWidth / video.videoHeight, longSide ?? Math.min(1920, longest));
    Object.assign(canvas, size);
    signal.throwIfAborted();
    const sound = info?.hasAudio === false ? null : await mixSound(edit, seconds);
    if (info?.hasAudio && !sound) throw Error("The soundtrack cannot be decoded by this browser. Try the full trim tool.");
    signal.throwIfAborted();
    const blob = await writeMovie({
      canvas, seconds, fps: fps ?? Math.min(60, Math.max(1, Math.round(info?.fps ?? 24))), sound,
      draw: async (_, t) => {
        await drawFrame(canvas, edit, t, pictures, true);
        if (paint) await paint(canvas, start + t);
      },
      signal, onProgress,
    });
    signal.throwIfAborted();
    if (blob.size > 200 * 1024 * 1024) throw Error("The result is over 200 MB. Choose a shorter selection or a smaller size.");
    return new File([blob], "Selection.mp4", { type: "video/mp4" });
  } finally {
    pictures.dispose();
    canvas.width = canvas.height = 0;
  }
}
