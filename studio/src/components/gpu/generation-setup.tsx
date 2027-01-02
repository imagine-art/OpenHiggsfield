"use client";

import { useState, type ReactNode } from "react";
import { ArrowLeft, Copy, Cpu, KeyRound } from "lucide-react";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useEngine, type StatusInfo } from "@/lib/api";
import { copyWithToast } from "@/lib/clipboard";
import { ApiProviders } from "@/components/keys/api-providers";
import { Button } from "@/components/ui/button";
import { runGpuCheck, useGpuBadges } from "@/hooks/use-gpu";
import { offered } from "@/lib/model-access";
import { bestFirstModel, modelOptions } from "./first-model-choice";
import { StarterInstall } from "./starter-install";
import type { CloudProvider } from "@/lib/cloud-providers";

type Ready = (engine: "cloud" | "open", model?: string, provider?: CloudProvider) => void;

function GpuSetup({ status, video, ready, advanced }: {
  status: StatusInfo; video: boolean; ready: Ready; advanced?: ReactNode;
}) {
  const client = useQueryClient();
  const badges = useGpuBadges();
  const [busy, wait] = useState(false);
  const [message, warn] = useState("");
  const [install, offer] = useState(false);
  const command = "node runtime/setup-gpu.mjs " + (video ? "video" : "image") + " --full";
  const starter = video ? "oss-wan21-compact" : "oss-z-image-turbo";
  const connected = !!status.providers.comfyui?.configured;
  async function check() {
    wait(true);
    warn("");
    try {
      const view = await runGpuCheck(() => {});
      client.setQueryData(["gpu", "readiness"], view);
      const { data } = await badges.refetch();
      await client.invalidateQueries({ queryKey: ["status"] });
      const options = modelOptions(view, data, status.access);
      const chosen = options && bestFirstModel(options);
      const clip = options && data?.models[starter + "#t2v"];
      if (video && clip?.[0] === "r" && offered(status.access, starter, "open")) return ready("open", starter);
      if (!video && chosen?.action === "open") return ready("open", chosen.model);
      if (!video && chosen?.action === "install") return offer(true);
      warn(view.problemText || "No compatible model was ready. Check the setup terminal or open Advanced.");
    } catch (e) { warn((e as Error).message); }
    finally { wait(false); }
  }
  return <div className="space-y-3 text-sm">
    {!connected && offered(status.access, starter, "open") && <>
      <p>Run this from the repository root, one level above studio. It checks your GPU, installs ComfyUI and starts {video ? "Wan 2.1 Compact (4.4 GB)" : "Z-Image Turbo (12.2 GB)"}.</p>
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-muted p-3">
        <code className="select-all text-xs">{command}</code>
        <Button type="button" size="sm" onClick={() => void copyWithToast(command, "Setup command copied")}><Copy />Copy command</Button>
      </div>
      <p className="text-xs text-muted-foreground">Requires Git and Python or uv. The model uses Apache-2.0. Leave the terminal open, then connect below.</p>
    </>}
    {install ? <StarterInstall onInstalled={() => { offer(false); void check(); }} /> :
      <Button type="button" disabled={busy} onClick={() => void check()}>{busy ? "Checking…" : connected ? "Find a compatible model" : "Connect GPU"}</Button>}
    {message && <p role="alert">{message}</p>}
    <details>
      <summary className="w-fit cursor-pointer py-2 text-muted-foreground">Advanced</summary>
      <div className="relative space-y-4 pt-2">
        <Link href="/connect" className="text-brand-text underline">Manual setup</Link>
        {advanced}
      </div>
    </details>
  </div>;
}

export function GenerationSetup({ status, video: requested, onReady, advanced }: {
  status: StatusInfo; video?: boolean; onReady?: Ready; advanced?: ReactNode;
}) {
  const [page, setPage] = useState<"api" | "gpu">();
  const [task, selectTask] = useState<"image" | "video">("image");
  const video = requested ?? task === "video";
  const [, setEngine] = useEngine();
  const ready: Ready = (engine, model, provider) => {
    setEngine(engine);
    onReady?.(engine, model, provider);
    if (!onReady && model) window.location.assign((video ? "/video" : "/image") + "?model=" + encodeURIComponent(model));
    if (!onReady && provider) toast.success("Connected to " + provider);
  };
  return <div className="mx-auto w-full max-w-2xl space-y-4 py-2">
    {page && <Button type="button" variant="ghost" size="sm" onClick={() => setPage(undefined)}><ArrowLeft />Back</Button>}
    {page && requested === undefined && <div className="flex justify-center gap-2">
      {(["image", "video"] as const).map(kind => <Button key={kind} type="button" size="sm"
        variant={task === kind ? "default" : "outline"} aria-pressed={task === kind}
        onClick={() => selectTask(kind)}>{kind === "image" ? "Image" : "Video"}</Button>)}
    </div>}
    {!page ? <div className="grid gap-3 sm:grid-cols-2">
      {status.engineMode !== "open" && <Button type="button" className="min-h-12" onClick={() => setPage("api")}><KeyRound />Use API</Button>}
      {status.engineMode !== "cloud" && <Button type="button" className="min-h-12" variant="outline" onClick={() => setPage("gpu")}><Cpu />Run on your own GPU</Button>}
    </div> : page === "api" ? <ApiProviders video={video} onUse={provider => ready("cloud", undefined, provider)} /> :
      <GpuSetup key={task} status={status} video={video} ready={ready} advanced={advanced} />}
  </div>;
}
