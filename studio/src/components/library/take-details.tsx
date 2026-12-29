"use client";

import { useState } from "react";
import Link from "next/link";
import { Copy, Download, Film, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import type { Generation } from "@/lib/catalog/types";
import { copyWithToast } from "@/lib/clipboard";
import { reuseHrefFor } from "@/lib/run-trouble";
import { localFile, takeRecord } from "./take-history";

function download(g: Generation) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([JSON.stringify(takeRecord(g), null, 2)], { type: "application/json" }));
  link.download = "take-" + g.id + ".json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}

export function TakeDetails({ generation: g, onClose }: { generation: Generation; onClose: () => void }) {
  const record = takeRecord(g);
  const [sent, showSent] = useState(false);
  const data = !sent && record.requested ? record.requested : record.sent;
  const reuse = reuseHrefFor(g);
  const seed = record.made?.seed ?? data.params.seed;
  const available = g.outputs.filter((o) => ["video", "image", "audio"].includes(o.kind) && localFile(o.url) && !/\.svg$/i.test(o.url));
  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-h-[90dvh] grid-cols-[minmax(0,1fr)] overflow-y-auto sm:max-w-lg">
        <div className="space-y-1 pr-8">
          <DialogTitle>Take inputs</DialogTitle>
          <DialogDescription>{g.modelName || g.modelId} · {new Date(g.createdAt).toLocaleString()}</DialogDescription>
        </div>
        {record.requested && (
          <div className="flex gap-2">
            <Button size="sm" aria-pressed={!sent} variant={sent ? "outline" : "secondary"} onClick={() => showSent(false)}>Original request</Button>
            <Button size="sm" aria-pressed={sent} variant={sent ? "secondary" : "outline"} onClick={() => showSent(true)}>Model inputs</Button>
          </div>
        )}
        {([["Prompt", data.prompt], ["Negative prompt", data.negativePrompt]] as const).map(([name, text]) => text && (
          <div key={name} className="space-y-1.5">
            <div className="flex items-center justify-between">
              <h3 className="font-medium">{name}</h3>
              <Button size="icon-sm" variant="ghost" aria-label={`Copy ${name.toLowerCase()}`} onClick={() => void copyWithToast(text, "Copied")}><Copy /></Button>
            </div>
            <p className="rounded-lg bg-muted p-3 text-sm whitespace-pre-wrap wrap-anywhere">{text}</p>
          </div>
        ))}
        {data.files.length > 0 && (
          <div className="space-y-2">
            <h3 className="font-medium">Original files</h3>
            {data.files.map(({ slot, index, url }) => (
              <div key={slot + index} className="flex items-center justify-between gap-2 text-xs">
                <span>{slot} · {index + 1}</span>
                {url ? <a className="inline-flex min-w-0 items-center gap-1 text-brand-text hover:underline" href={url} download>
                  <Download className="size-3.5 shrink-0" /><span className="truncate">{url.split("/").at(-1)}</span>
                </a> : <span className="text-muted-foreground">No local copy</span>}
              </div>
            ))}
          </div>
        )}
        {g.provider !== "local" && (
          <p className="text-xs text-muted-foreground">{typeof seed === "number" && seed >= 0 ? `Seed ${seed}` : "No fixed seed recorded"}. A model update can change the result.</p>
        )}
        <details className="rounded-lg border p-3">
          <summary className="cursor-pointer text-sm font-medium">Advanced settings</summary>
          <pre className="mt-2 text-xs whitespace-pre-wrap wrap-anywhere">{JSON.stringify({
            model: data.model, operation: data.operation, engine: data.engine, preset: data.preset,
            strength: data.strength, options: data.options, mix: data.mix, adapters: data.adapters,
            params: data.params, grade: data.grade, made: record.made,
          }, null, 2)}</pre>
        </details>
        <p className="text-xs text-muted-foreground">The settings file links to local inputs. Download those files separately.{data.hasProviderOptions && " Custom provider options stay in this studio."}</p>
        <div className="flex flex-wrap gap-2">
          {reuse && <Button asChild size="sm"><Link href={reuse} onClick={onClose}><RotateCcw />Reuse settings</Link></Button>}
          <Button variant="secondary" size="sm" onClick={() => download(g)}><Download />Save settings</Button>
          {available.map((o, i) => <Button asChild key={i} variant="outline" size="sm">
            <Link href={`/editor?media=${encodeURIComponent(o.url)}&kind=${o.kind}`} onClick={onClose}><Film />Open {available.length > 1 ? `${i + 1} ` : ""}in Editor</Link>
          </Button>)}
        </div>
      </DialogContent>
    </Dialog>
  );
}
