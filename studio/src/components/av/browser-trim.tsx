"use client";

import { Download, Film, Loader2, Save } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { postFile } from "@/lib/upload";
import type { TrimRange } from "@/lib/trim-range";

export function BrowserTrim({ url, range }: { url: string; range: TrimRange }) {
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [result, setResult] = useState("");
  const pending = useRef<AbortController | null>(null);
  useEffect(() => () => pending.current?.abort(), []);
  const start = async () => {
    if (pending.current) return;
    const ctl = new AbortController();
    pending.current = ctl;
    setProgress(0);
    setError("");
    try {
      const { exportSelection } = await import("./export-selection");
      const file = await exportSelection({ url, range, signal: ctl.signal, onProgress: (p) => {
        if (!ctl.signal.aborted) setProgress(Math.round(p * 100));
      } });
      setProgress(100);
      const asset = await postFile(file, ctl.signal);
      if (!ctl.signal.aborted) setResult(asset.url);
    } catch (err) {
      if (!ctl.signal.aborted) setError(err instanceof Error ? err.message : "Try a shorter clip.");
    } finally {
      if (pending.current === ctl) {
        pending.current = null;
        setProgress(null);
      }
    }
  };
  return (
    <section aria-label="Browser trim" className="mt-4 space-y-3 border-t pt-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-medium">Trim in this browser</h3>
          <p className="text-xs text-muted-foreground">Up to 1920 px · Saves an MP4 to Library</p>
        </div>
        {progress !== null ? (
          <Button type="button" variant="outline" size="sm" onClick={() => pending.current?.abort()}>
            <Loader2 className="animate-spin" />{progress === 100 ? "Saving" : progress + "%"} · Cancel
          </Button>
        ) : result ? (
          <div className="flex flex-wrap gap-2">
            <Button asChild size="sm"><a href={result} download="Selection.mp4"><Download />Download MP4</a></Button>
            <Button asChild size="sm" variant="outline"><Link href={"/editor?kind=video&media=" + encodeURIComponent(result)}><Film />Open in Editor</Link></Button>
          </div>
        ) : (
          <Button type="button" size="sm" variant="outline" className="rounded-full" onClick={() => void start()}>
            <Save />{error ? "Retry MP4" : "Save MP4"}
          </Button>
        )}
      </div>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {result && <video controls playsInline className="max-h-72 w-full rounded-xl bg-black" aria-label="Play trimmed selection" src={result} />}
    </section>
  );
}
