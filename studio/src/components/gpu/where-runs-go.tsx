"use client";

import { CLOUD_KEY, displayKey, isCloudProvider } from "@/lib/cloud-providers";
import { RunOnList } from "@/components/studio/run-on";
import { Switch } from "@/components/ui/switch";
import { runViewer, useHydrated, useStatus, type RunViewer } from "@/lib/api";
import { placeOf } from "@/lib/place-name";
import { placeRows } from "@/lib/run-place";
import { useSetRunOn } from "@/lib/run-on";
import { useSetSiteFallback } from "@/lib/site-fallback";
import { siteFallbackLabel } from "@/lib/site-run";
import { cn } from "@/lib/utils";

/**
 * Settings → Your GPU, at the top while hosted runs are on: "Where your runs go", the same rows as the Run on list (this
 * studio's GPUs, the account's GPU, its key), kept for every device. With nothing of its own, one line instead. With a GPU
 * of its own, the switch for running on this studio's GPUs automatically when that GPU can't (src/server/site-fallback.ts).
 * Nothing while hosted runs are off (self-hosters keep today's page). The same block for a linked Fuobe the person
 * signed in to: that Fuobe is the first row, by its name.
 */
export function WhereRunsGo({ className }: { className?: string }) {
  const status = useStatus().data;
  const hydrated = useHydrated();
  // (With a linked Fuobe the person signed in to, that Fuobe is the place beside their own: runViewer.)
  const v: RunViewer | undefined = hydrated ? runViewer(status) : status?.viewer;
  const setRunOn = useSetRunOn();
  const setFallback = useSetSiteFallback();
  if (!v?.hosted || v.kind !== "account") return null;
  const auto = v.linked ? status?.remote?.auto : v.siteFallback;
  const place = placeOf(v.placeName);
  const keys = v.paidAllowed === false ? [] : (v.keys ?? []);
  const provider = displayKey(keys, v.runKey);
  const rows = placeRows(v, { key: provider ? { provider } : null, cloud: true });
  return (
    <div id="where-runs-go" className={cn("scroll-mt-28 space-y-1.5 rounded-xl border p-3 sm:max-w-[36rem] md:scroll-mt-20", className)}>
      <h3 className="px-2.5 text-[13px] font-semibold">Where your runs go</h3>
      {rows ? (
        <>
          {/* No verb agrees with the place name (it may be one GPU or many). */}
          <p className="px-2.5 text-[12px] text-muted-foreground">Runs on {place.text}: nothing to set up. Your own GPU or key is there whenever you want it.</p>
          <RunOnList
            rows={rows.rows}
            footer={null}
            label="Where your runs go"
            disabled={setRunOn.isPending}
            onPick={(id) => setRunOn.mutate({ runOn: id, ...(id === "key" && provider && { key: provider }) })}
          />
          {!v.linked && keys.length > 1 && (
            <label className="flex items-center justify-between gap-3 px-2.5 text-[13px]">
              Paid provider
              <select
                className="rounded-md border bg-background p-2"
                value={v.runKey ?? ""}
                disabled={setRunOn.isPending}
                onChange={(e) => {
                  const key = e.target.value;
                  if (isCloudProvider(key)) setRunOn.mutate({ runOn: "key", key });
                }}
              >
                <option disabled value="">Choose a key</option>
                {keys.map((key) => <option key={key} value={key}>{CLOUD_KEY[key].label}</option>)}
              </select>
            </label>
          )}
          {v.gpu?.connected && (
            <label className="flex cursor-pointer items-center justify-between gap-3 rounded-lg px-2.5 py-1.5 text-[13px] hover:bg-accent">
              <span>{siteFallbackLabel(place.text)}</span>
              <Switch checked={auto === "on"} disabled={setFallback.isPending} onCheckedChange={(on) => setFallback.mutate(on)} aria-label={siteFallbackLabel(place.text)} />
            </label>
          )}
        </>
      ) : (
        <p className="px-2.5 text-[12px] text-muted-foreground">Your runs go to {place.text}. Connect a GPU or add a key to have a choice.</p>
      )}
    </div>
  );
}
