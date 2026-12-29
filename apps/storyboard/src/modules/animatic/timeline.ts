export interface Position {
  index: number;
  /** 0 to 1 through the shot. */
  progress: number;
  /** Seconds since the shot started. */
  local: number;
}

/** Which shot is on screen at `seconds`, or null once the sequence has ended. */
export function positionAt(durations: number[], seconds: number): Position | null {
  let start = 0;
  for (const [index, duration] of durations.entries()) {
    if (seconds < start + duration) {
      const local = Math.max(0, seconds - start);
      return { index, local, progress: local / duration };
    }
    start += duration;
  }
  return null;
}

export function recordingType(supported: (type: string) => boolean): { type: string; extension: string } | null {
  const type = ["video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm", "video/mp4"].find(supported);
  return type ? { type, extension: type.startsWith("video/mp4") ? "mp4" : "webm" } : null;
}
