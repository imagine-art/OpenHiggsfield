"use client";

import { useEffect, useState } from "react";
import { ArrowRight, Check, ExternalLink } from "lucide-react";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { providerRates, rateExample, videoRates, videoRateExample } from "@/lib/provider-rates";
import { ConnectField, useSettings } from "@/components/connect-field";
import { CLOUD_KEY, isCloudProvider, type CloudProvider } from "@/lib/cloud-providers";
import { saveSettings } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { KeyAccountDetails } from "./key-account-details";

export function ApiProviders({ onUse, video = false }: { video?: boolean; onUse?: (provider: CloudProvider) => void }) {
  const settings = useSettings().data;
  const qc = useQueryClient();
  const [selected, select] = useState<CloudProvider>();
  useEffect(() => {
    if (onUse) return;
    function openAnchor() {
      const id = window.location.hash.slice(1);
      if (isCloudProvider(id)) select(id);
    }
    openAnchor();
    window.addEventListener("hashchange", openAnchor);
    return () => window.removeEventListener("hashchange", openAnchor);
  }, [onUse]);
  const [busy, wait] = useState(false);
  async function selectSaved(id: CloudProvider) {
    wait(true);
    try {
      await saveSettings({ cloudProvider: id });
      await Promise.all(["settings", "status", "models"].map(key => qc.invalidateQueries({ queryKey: [key] })));
      onUse?.(id);
    } catch { toast.error("Couldn’t select the provider. Check your connection and try again."); }
    finally { wait(false); }
  }
  return <div className="min-w-0 space-y-2 text-left">
    <p className="mb-3 text-xs text-muted-foreground">Price example · {video ? videoRateExample : rateExample}</p>
    {(video ? videoRates : providerRates).map(({ id, url, price, saving }) => {
      if (!isCloudProvider(id)) return null;
      const p = CLOUD_KEY[id];
      const setting = settings?.find(s => s.name === p.setting);
      const open = selected === id;
      return <div key={id} id={onUse || id === "fal" ? undefined : id} className="scroll-mt-24 rounded-xl border bg-background data-[best=true]:border-primary/40 data-[best=true]:bg-primary/5" data-best={!!saving}>
        <button type="button" onClick={() => select(open ? undefined : id)} aria-expanded={open}
          className="flex w-full items-center gap-2 rounded-xl p-4 text-left text-sm hover:bg-accent">
          <span className="flex min-w-0 flex-1 items-center gap-1.5 font-medium">{p.label}{setting?.isSet && <Check aria-label="Connected" className="size-4 text-brand-text" />}</span>
          <span className="text-right tabular-nums">{price}{saving > 0 && <span className="block text-xs text-brand-text">{saving}% less than fal</span>}</span>
          <ArrowRight className="size-4" />
        </button>
        {open && <div className="space-y-3 px-4 pb-4">
          {setting?.isSet && onUse && <Button type="button" disabled={busy} onClick={() => void selectSaved(id)}>Use {p.label}</Button>}
          <ConnectField name={p.setting} setting={setting} provider={id} label={p.field} placeholder={p.placeholder}
            extraValues={onUse ? { cloudProvider: id } : undefined} onConnected={() => onUse?.(id)}
            hint={<span className="flex gap-4 text-brand-text">
              <a href={p.keysUrl} target="_blank" rel="noreferrer">{p.getKey} <ExternalLink className="inline size-3" /></a>
              <a href={url} target="_blank" rel="noreferrer">Pricing <ExternalLink className="inline size-3" /></a>
            </span>}>
            {setting?.isSet && <KeyAccountDetails provider={id} scope="owner" className="mt-2" />}
          </ConnectField>
        </div>}
      </div>;
    })}
    <p className="pt-1 text-xs text-muted-foreground">Prices vary by model and settings. Keys work across compatible tools.</p>
    <Link className="inline-flex py-2 text-sm text-brand-text underline" href="/settings#text-ai">Text provider &amp; API key</Link>
  </div>;
}
