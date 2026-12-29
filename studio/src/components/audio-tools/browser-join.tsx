"use client";

import { Download, Film, Loader2, Mic2 } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { uploadFile } from "@/lib/api";
import { renderJoin, type JoinDraft } from "./join-local";

export function BrowserJoin(props: JoinDraft) {
  const stop = useRef<AbortController | null>(null);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<{ url: string; reduced: boolean }>();
  useEffect(() => () => stop.current?.abort(), []);

  const join = async () => {
    if (stop.current) return;
    const controller = new AbortController();
    stop.current = controller;
    setWorking(true);
    setError("");
    try {
      const { file, reduced } = await renderJoin(props, controller.signal);
      controller.signal.throwIfAborted();
      const asset = await uploadFile(file);
      if (!controller.signal.aborted) setResult({ url: asset.url, reduced });
    } catch (err) {
      if (!controller.signal.aborted) setError(err instanceof Error ? err.message : "Joining failed. Check the clips and try again.");
    } finally {
      stop.current = null;
      if (!controller.signal.aborted) setWorking(false);
    }
  };

  return (
    <section aria-label="Browser export" className="rounded-2xl border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-medium">Join in this browser</h3>
          <p className="text-xs text-muted-foreground">Up to 3 minutes · {props.seconds ? `${props.seconds} s crossfade` : "No overlap"} · Saves a WAV to Library</p>
        </div>
        {!result && <Button type="button" size="sm" className="rounded-full" disabled={working} onClick={() => void join()}>
          {working && <Loader2 className="animate-spin" />} {working ? "Joining…" : error ? "Retry join" : "Save WAV"}
        </Button>}
      </div>
      {error && <p role="alert" className="mt-2 text-sm text-destructive">{error}</p>}
      {result && <div className="mt-3 space-y-3">
        {result.reduced && <p className="text-xs text-muted-foreground">Volume reduced slightly to prevent clipping.</p>}
        <audio controls src={result.url} aria-label="Play joined recording" className="w-full" />
        <div className="flex flex-wrap gap-2">
          <Button asChild size="sm" variant="secondary"><a href={result.url} download="Joined recordings.wav"><Download />Download WAV</a></Button>
          <Button asChild size="sm" variant="secondary"><Link href={"/editor?kind=audio&media=" + encodeURIComponent(result.url)}><Film />Open in Editor</Link></Button>
          <Button asChild size="sm" variant="secondary"><Link href={"/lipsync?audio=" + encodeURIComponent(result.url)}><Mic2 />Use in Lipsync</Link></Button>
        </div>
      </div>}
    </section>
  );
}
