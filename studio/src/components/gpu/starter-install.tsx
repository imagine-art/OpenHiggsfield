"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, Pause } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { activeInstall, installSize, type InstallProgress } from "@/lib/ai-setup/starter-install";


async function request(url: string, action?: "install" | "stop", run?: string, signal?: AbortSignal): Promise<InstallProgress> {
  const response = await fetch(url, action ? {
    method: "POST", headers: { "x-studio-action": action, ...(run && { "x-studio-run": run }) },
  } : { signal, cache: "no-store" });
  if (!response.ok) throw new Error("Couldn’t reach the installer on this computer.");
  return response.json();
}

export function StarterInstall({ onInstalled, video = false }: { onInstalled: () => void; video?: boolean }) {
  const url = "/api/gpu/starter-install" + (video ? "?pack=video" : "");
  const key = ["gpu", "starter-install", video ? "video" : "image"] as const;
  const client = useQueryClient();
  const own = useRef<string | undefined>(undefined);
  const status = useQuery({
    queryKey: key,
    queryFn: ({ signal }) => request(url, undefined, undefined, signal),
    refetchInterval: ({ state }) => activeInstall(state.data?.state) ? 1250 : false,
    staleTime: 0,
    retry: 1,
  });
  const info = status.data;
  const start = useMutation({
    mutationFn: async (action: "install" | "stop") => {
      await client.cancelQueries({ queryKey: key });
      return request(url, action, info?.run);
    },
    onSuccess: (next, action) => {
      own.current = action === "install" ? next.run : undefined;
      client.setQueryData(key, next);
    },
  });
  useEffect(() => {
    if (info?.state === "finished" && own.current && info.run === own.current) {
      own.current = undefined;
      onInstalled();
    }
  }, [info, onInstalled]);

  const active = activeInstall(info?.state);
  const error = status.isError || start.isError;
  return (
    <div className="space-y-3 rounded-xl border bg-background/60 p-4">
      <div className="flex flex-wrap items-center justify-between gap-1">
        <h3 className="font-medium">{video ? "Wan 2.1 Compact" : "Z-Image Turbo"}</h3>
        <span className="text-sm text-muted-foreground">Apache-2.0{info && ` · ${installSize(info.total)}`}</span>
      </div>
      {error ? (
        <div className="space-y-2">
          <p role="alert" className="text-sm">Can’t reach the installer. Open the studio on the same computer and try again.</p>
          <Button type="button" variant="outline" onClick={() => { start.reset(); void status.refetch(); }}>Reconnect</Button>
        </div>
      ) : !info ? <p role="status" className="text-sm">Looking for your model folder…</p> : <>
        {info.state !== "available" && <p role="status" className="text-sm">{info.message}</p>}
        {active ? <>
          <progress aria-label="Model setup" value={info.downloaded} max={info.total} className="block h-2 w-full accent-primary" />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs text-muted-foreground tabular-nums">{installSize(info.downloaded)} of {installSize(info.total)}</span>
            <Button type="button" variant="outline" disabled={start.isPending} onClick={() => start.mutate("stop")}><Pause />Pause</Button>
          </div>
        </> : info.state === "external" ? (
          <div className="space-y-2">
          <Button type="button" variant="outline" size="sm" onClick={() => status.refetch()} disabled={status.isFetching}>Check folder again</Button>
          <details className="text-sm text-muted-foreground">
            <summary className="cursor-pointer py-2">Advanced setup</summary>
            <p>Start ComfyUI on this computer. For a custom location, set FUOBE_COMFYUI_DIR to the folder containing models and restart the studio.</p>
            <Link href="/settings#comfyui" className="inline-block py-3 text-brand-text">Connection settings</Link>
          </details>
          </div>
        ) : info.state === "finished" ? null : <>
          <p className="text-sm text-muted-foreground">Keep the studio running while the three files are checked. You can pause and resume.</p>
          <Button type="button" className="min-h-11 whitespace-normal" disabled={start.isPending} onClick={() => start.mutate("install")}>
            <Download />{info.state === "available" ? info.remaining === 0 ? "Verify installed files" : `Download ${installSize(info.remaining)}` : "Resume setup"}
          </Button>
        </>}
      </>}
    </div>
  );
}
