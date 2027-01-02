"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, Check, ChevronLeft, Cpu, LoaderCircle, SlidersHorizontal, X } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { openGpuSetup, runGpuCheck, useGpuBadges } from "@/hooks/use-gpu";
import { FIRST_MODEL_NAME, starterSize, type FirstModel as Model } from "@/lib/ai-setup/starter";
import { engineForNextPage, type StatusInfo } from "@/lib/api";
import { bestFirstModel, MODEL_TERMS, modelOptions, type ModelOption } from "./first-model-choice";
import { compactBytes, installSize } from "@/lib/ai-setup/starter-install";
import { GenerationSetup } from "./generation-setup";
import { StarterInstall } from "./starter-install";

const DISMISSED = "openhiggsfield:first-model";
const action = "min-h-11 whitespace-normal px-4";
const textLink = "inline-flex min-h-11 items-center text-sm text-brand-text underline-offset-4 hover:underline";

type Mode = "best" | "choose" | Model;

function ModelRow({ choice, select }: { choice: ModelOption; select: (model: Model) => void }) {
  const { action: next, model, gbTenths, firstRunDownload } = choice;
  const name = FIRST_MODEL_NAME[model];
  const size = gbTenths > 0 ? ` · ${starterSize(gbTenths)}` : "";
  const label = {
    open: firstRunDownload ? "Downloads on first use" : "Ready to use",
    install: `Compact · ${installSize(compactBytes)}`,
    review: "Setup required" + size,
    memory: "Needs more memory",
    unsupported: "Unavailable on this computer",
  }[next];
  return (
    <li className="flex min-w-0 flex-wrap items-center justify-between gap-3 rounded-xl border bg-background/60 p-4">
      <div>
        <h3 className="font-medium">{name}</h3>
        <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{MODEL_TERMS[model]}</p>
        <p className="mt-1 flex items-center gap-1 text-sm">{next === "open" && <Check className="size-4 text-brand-text" aria-hidden />}{label}</p>
      </div>
      {next === "open" && (
        <Button asChild className={action}>
          <Link href={`/image?model=${model}`} prefetch={false} onNavigate={() => engineForNextPage("open")}>
            Open in Image<span className="sr-only"> with {name}</span><ArrowRight />
          </Link>
        </Button>
      )}
      {next === "install" && (
        <Button type="button" className={action} onClick={() => select(model)}>
          Review download<span className="sr-only"> for {name}</span><ArrowRight />
        </Button>
      )}
      {next === "review" && (
        <Button type="button" className={action} variant="outline" onClick={() => openGpuSetup({ ref: `model:${model}#t2i`, name })}>
          Review setup<span className="sr-only"> for {name}</span>
        </Button>
      )}
    </li>
  );
}

/** Checks are read-only. Honour the server's brief cooldown when another tab just ran one. */
function cooldown(error: Error) {
  return "wait" in error && typeof error.wait === "number" && error.wait > 0 && error.wait <= 10 ? error.wait * 1000 : 0;
}

function ModelCheck({ status, back }: { status: StatusInfo; back: () => void }) {
  const client = useQueryClient();
  const badges = useGpuBadges();
  const [mode, setMode] = useState<Mode | null>(null);
  const [video, setVideo] = useState(false);
  const check = useMutation({
    mutationFn: async () => {
      const view = await runGpuCheck(() => {});
      client.setQueryData(["gpu", "readiness"], view);
      void client.invalidateQueries({ queryKey: ["gpu", "plan"] });
      await badges.refetch();
      return view;
    },
    retry: (failures, error) => !failures && !!cooldown(error),
    retryDelay: (_, error) => cooldown(error),
  });

  function start(next: Mode) {
    setMode(next);
    check.mutate();
  }

  const view = check.data;
  const options = modelOptions(view, badges.data, status.access);
  const selected = options && (mode === "best" ? bestFirstModel(options) : options.find((o) => o.model === mode));
  const detail = view?.problemDetail ?? view?.problemText ?? check.error?.message;
  const recovery = view?.report
    ? "The model list changed during the check. Check again to refresh it."
    : view?.problem === "auth" || view?.problem === "not-comfy"
      ? "The studio couldn’t access ComfyUI. Review your connection under Advanced, then try again."
      : "Couldn’t check your models. Start ComfyUI on this computer, then try again.";

  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1 basis-60">
          {mode && (
            <Button type="button" variant="ghost" className="-mt-3 -ml-2 h-11 text-brand-text" onClick={() => setMode(null)}><ChevronLeft />Back</Button>
          )}
          <h2 className="pr-6 font-heading text-2xl leading-7 tracking-tight text-balance md:text-[28px] md:leading-8">
            {mode ? (mode === "choose" ? "Choose an image model" : "Your image model") : "Make your first image"}
          </h2>
          {!mode && <p className="mt-1 text-sm leading-5 text-pretty text-muted-foreground">Check what fits. Review the size before downloading.</p>}
        </div>
        {!mode && (
          <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:pr-6">
            <Button type="button" className={action} onClick={() => start("best")}>Best model for my computer<ArrowRight /></Button>
            <Button type="button" variant="outline" className={action} onClick={() => start("choose")}><SlidersHorizontal />Choose a model</Button>
          </div>
        )}
        <Button type="button" variant="ghost" size="icon" className="absolute top-1 right-1 size-11 rounded-full" aria-label="Dismiss model setup" onClick={back}><X /></Button>
      </div>
      {mode && (
        <div className="mt-4">
          {check.isPending ? (
            <p role="status" className="flex items-center gap-2 text-sm"><LoaderCircle aria-hidden className="size-4 motion-safe:animate-spin" />Checking memory and installed models…</p>
          ) : !options ? (
            <div className="space-y-3">
              <p role="status" className="text-sm">{recovery}</p>
              <div className="flex flex-wrap gap-2">
                <Button type="button" className={action} onClick={() => start(mode)}>Check again</Button>
                <Button asChild className={action} variant="outline"><Link href="/connect">Connect this computer</Link></Button>
              </div>
            </div>
          ) : selected?.action === "install" ? (
            <StarterInstall onInstalled={() => start(selected.model)} />
          ) : (
            <>
              {!selected && mode === "best" && (
                <p role="status" className="mb-3 text-sm">We couldn’t recommend an automatic setup. Choose a model below or use a Google GPU.</p>
              )}
              {!options.length ? (
                <p className="text-sm">No starter models were found. Check your model settings or browse Image.</p>
              ) : (
                <ul className={selected ? "" : "grid gap-3 lg:grid-cols-2"}>
                  {(selected ? [selected] : options).map((o) => <ModelRow key={o.model} choice={o} select={setMode} />)}
                </ul>
              )}
            </>
          )}
          {!check.isPending && (
            <div className="mt-2 flex flex-wrap items-center gap-x-5">
              <Link href="/image/pixel-art" className={textLink}>Pixel art in your browser · 62 MB</Link>
              {selected && <button type="button" className={textLink} onClick={() => setMode("choose")}>Choose another model</button>}
              {options && <button type="button" className={textLink} onClick={() => start(mode)}>Check again</button>}
              {!selected && (
                <>
                  <Link href="/image" className={textLink} prefetch={false} onNavigate={() => engineForNextPage("open")}>Browse Image</Link>
                  <Link href="/settings#colab" className={textLink}>Use Google Colab</Link>
                  {status.engineMode === "both" && <Link href="/settings#cloud" className={textLink}>Use my API key</Link>}
                </>
              )}
            </div>
          )}
          {!check.isPending && mode === "choose" && (
            <details className="text-sm" onToggle={event => setVideo(event.currentTarget.open)}>
              <summary className="w-fit cursor-pointer py-3 font-medium">Set up video · 4.45 GB</summary>
              {video && <div className="space-y-3 pb-2">
                <p className="text-muted-foreground">Make a silent 3 or 5 second clip from text or a picture. This model uses a separate extension. Check it before downloading the weights.</p>
                <div className="flex flex-wrap gap-2">
                  <Button type="button" size="sm" variant="outline" onClick={() => openGpuSetup({ ref: "model:oss-wan21-compact#t2v", name: "Wan 2.1 Compact" })}>Check video setup</Button>
                  <Button asChild size="sm"><Link href="/video?model=oss-wan21-compact" prefetch={false} onNavigate={() => engineForNextPage("open")}>Open Video</Link></Button>
                </div>
                <StarterInstall video onInstalled={() => start("choose")} />
                <details>
                  <summary className="cursor-pointer py-2">Advanced video setup</summary>
                  <p>Use the <a href="https://github.com/city96/ComfyUI-GGUF" rel="noreferrer" target="_blank" className="text-brand-text underline">GGUF extension</a> in your own ComfyUI. Restart the engine after installing it and check again.</p>
                </details>
              </div>}
            </details>
          )}
          <details className="text-sm text-muted-foreground">
            <summary className="w-fit cursor-pointer py-3 hover:text-foreground">Advanced</summary>
            {detail && <p className="wrap-anywhere">{detail}</p>}
            <div className="flex flex-wrap gap-x-5">
              <Link href="/settings#comfyui" className={textLink}>ComfyUI settings</Link>
              <Link href="/settings#models" className={textLink}>Models and licences</Link>
            </div>
          </details>
        </div>
      )}
    </>
  );
}

export function FirstModel({ status, returning = false }: { status: StatusInfo; returning?: boolean }) {
  const [dismissed, setDismissed] = useState(() => {
    if (returning) return true;
    try {
      return localStorage.getItem(DISMISSED) === "1";
    } catch {
      return false;
    }
  });
  function dismiss(value: boolean) {
    setDismissed(value);
    try {
      localStorage.setItem(DISMISSED, value ? "1" : "0");
    } catch {}
  }
  if (dismissed) return (
    <section className="flex min-h-[216px] flex-col justify-center gap-3 rounded-[20px] border bg-linear-to-br from-primary/10 to-card px-5 py-4 md:min-h-[104px] md:flex-row md:items-center md:justify-between md:px-6">
      <div>
        <h2 className="font-heading text-2xl leading-7 tracking-tight md:text-[28px] md:leading-8">Generation settings</h2>
        <p className="mt-1 text-sm text-muted-foreground">Choose a model for images or video, or check your connection.</p>
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <Button type="button" className={action} onClick={() => dismiss(false)}><Cpu aria-hidden />Set up generation</Button>
        <Link href="/settings#get-started" prefetch={false} className={textLink}>View settings</Link>
      </div>
    </section>
  );
  return (
    <section aria-labelledby="first-model-title" className="relative flex min-h-[216px] flex-col justify-center rounded-[20px] border border-primary/25 bg-linear-to-br from-primary/10 to-card px-5 py-4 md:min-h-[104px] md:px-6">
      <h2 id="first-model-title" className="pr-10 text-center font-heading text-2xl">How do you want to run it?</h2>
      <Button type="button" variant="ghost" size="icon" className="absolute top-1 right-1" aria-label="Dismiss setup" onClick={() => dismiss(true)}><X /></Button>
      <GenerationSetup status={status} advanced={<ModelCheck status={status} back={() => dismiss(true)} />} />
    </section>
  );
}
