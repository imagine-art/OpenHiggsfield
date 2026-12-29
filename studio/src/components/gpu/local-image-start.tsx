"use client";

import { ArrowRight, ImageIcon } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { openGpuSetup, useGpuBadges, type ReadinessView } from "@/hooks/use-gpu";
import { offered } from "@/lib/model-access";
import { FIRST_MODEL_NAME, localStarter } from "@/lib/ai-setup/starter";
import { placeholdersOn } from "@/lib/demo-mode";
import { engineForNextPage, useEngine, useHydrated, useStatus } from "@/lib/api";

/** An explicit hand-off from the owner's last check. Opening a plan never starts a download. */
export function LocalImageStart({ view }: { view: ReadinessView }) {
  const status = useStatus().data;
  const hydrated = useHydrated();
  const [engine] = useEngine();
  const badges = useGpuBadges().data;
  if (!hydrated || !view.connected || !view.report || view.stale || view.problem || view.target === "account") return null;
  if (!status || status.engineMode === "cloud" || status.viewer || status.pool || status.ownerPlace || status.remote?.runs) return null;
  const starter = localStarter(badges, view.report.checkedAt, status.access);
  const manual = badges?.connected && !badges.off && badges.checkedAt === view.report.checkedAt && offered(status.access, "oss-sdxl", "open") && badges.models["oss-sdxl#t2i"];
  const review = manual && (manual[0] === "r" || (manual[0] === "a" && manual[1] === 1 && manual[2] > 0 && !(manual[3] & 2))) ? (
    <details className="my-2 text-sm">
      <summary className="cursor-pointer py-3 text-muted-foreground">Advanced · Manual SDXL setup</summary>
      <p className="mb-3 text-muted-foreground">SDXL uses OpenRAIL++ with restrictions. Review the model terms before using it.</p>
      {manual[0] === "r" ? (
        <Button asChild variant="outline">
          <Link href="/image?model=oss-sdxl" prefetch={false} onNavigate={() => engineForNextPage("open")}>Open SDXL in Image <ArrowRight /></Link>
        </Button>
      ) : (
        <Button type="button" variant="outline" onClick={() => openGpuSetup({ ref: "model:oss-sdxl#t2i", name: "SDXL" })}>Set up SDXL<ArrowRight /></Button>
      )}
    </details>
  ) : null;
  if (!starter) return review;
  const { model, gbTenths } = starter;
  const name = FIRST_MODEL_NAME[model];
  const ref = `model:${model}#t2i`;
  const action = "h-11 w-full sm:w-auto";
  return (
    <div>
    <div className="flex flex-wrap items-center gap-3 rounded-xl border border-primary/20 bg-primary/5 p-4">
      <ImageIcon className="size-5 text-primary" aria-hidden />
      <div className="min-w-0 flex-1 basis-44">
        <p className="text-sm font-medium">Your first local image</p>
        <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">
          {gbTenths
            ? `${name} needs a ${(gbTenths / 10).toFixed(1)} GB download. Review the files and licence before installing.`
            : `${name} passed the setup check. Open Image to write your prompt.`}
        </p>
        {placeholdersOn(status.demoMode) && (
          <p className="mt-1 text-xs text-warning">Placeholder results are on. Turn them off in Settings before testing a model.</p>
        )}
      </div>
      {gbTenths ? (
        <Button type="button" className={action} onClick={() => openGpuSetup({ ref, name })}>Set up {name}<ArrowRight /></Button>
      ) : (
        <Button asChild className={action}>
          <Link href={`/image?model=${model}`} prefetch={false} onNavigate={() => { if (engine !== "open") engineForNextPage("open"); }}>
            Open {name} in Image <ArrowRight />
          </Link>
        </Button>
      )}
    </div>
    {review}
    </div>
  );
}
