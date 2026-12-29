import { addClip, changeClip, newEdit } from "@/components/editor/edit";
import { localSelection } from "@/components/av/video-selection";
import { rangeProblem, SHORTS, SHORTS_RATIOS, type ShortsRatio } from "@/lib/catalog/shorts";
import { storedPath } from "@/lib/share";
import { clampRange, type TrimRange } from "@/lib/trim-range";

/** A browser may include the AAC tail beyond the last video frame. The
 * server trims picture frames, so the selection must stop at that boundary. */
export function fitShortsCut(range: TrimRange | null, duration?: number) {
  if (!range || !duration) return range;
  return clampRange(range, { duration, min: SHORTS.minSeconds, max: SHORTS.maxSeconds }, "end");
}

export function readShortsCut(search: URLSearchParams) {
  const ratio = SHORTS_RATIOS.find((r) => r.value === search.get("ratio"))?.value ?? "9:16";
  return { ...localSelection(search, SHORTS.minSeconds, SHORTS.maxSeconds), ratio };
}

/** The original remains intact, so either edge can still be extended in Editor. */
export function shortsEdit(url: string, name: string, duration: number, range: TrimRange, ratio: ShortsRatio) {
  if (!storedPath(url) || url !== "/api/files/" + storedPath(url) || !Number.isFinite(duration) || duration <= 0) {
    throw Error("Choose an uploaded clip first.");
  }
  const { startTime: start, endTime: end } = range;
  const error = rangeProblem({ start, end }, duration);
  if (error) throw Error(error);
  const title = name.replace(/\.[^.]+$/, "").trim().slice(0, 72) || "Short clip";
  const doc = addClip({ ...newEdit(title), aspect: ratio }, {
    assetId: url, name: name.slice(0, 120), kind: "video", full: duration, length: end - start,
  });
  return changeClip(doc, doc.clips[0].id, { from: start });
}
