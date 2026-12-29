import { useEffect, useRef } from "react";
import { storedPath } from "@/lib/share";
import type { TrimRange } from "@/lib/trim-range";
import { setAddressParams } from "./remember-input";

export function localSelection(search: URLSearchParams, min: number, max = 86400) {
  const value = search.get("video");
  const key = storedPath(value);
  const url = key && value === "/api/files/" + key ? value : null;
  const read = (field: string) => {
    const raw = search.get(field);
    return raw && /^\d{1,6}(?:\.\d{1,2})?$/.test(raw) ? Number(raw) : NaN;
  };
  const startTime = read("start"), endTime = read("end");
  const length = endTime - startTime;
  const range = url && length >= min - 1e-6 && length <= max + 1e-6 && endTime <= 86400
    ? { startTime, endTime } : null;
  return { url, range };
}

/** Run after useRememberInput. Avoid changing history for every pointer move. */
export function useSelectionAddress(url: string | undefined, range: TrimRange | null) {
  const hadClip = useRef(false);
  useEffect(() => {
    if (!url) {
      if (hadClip.current) setAddressParams({ start: null, end: null });
      hadClip.current = false;
      return;
    }
    hadClip.current = true;
    if (!range) return;
    const save = () => {
      if (new URLSearchParams(window.location.search).get("video") !== url) return;
      setAddressParams({ start: String(range.startTime), end: String(range.endTime) });
    };
    const timer = window.setTimeout(save, 100);
    window.addEventListener("pagehide", save);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("pagehide", save);
    };
  }, [url, range]);
}
