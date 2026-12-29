"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { CLOUD_KEY, type CloudProvider } from "@/lib/cloud-providers";
import type { GenerationRequest } from "@/lib/catalog/types";
import { formatCost } from "@/lib/format";
import { quoteRun, type RunQuote } from "@/lib/run-review";

export interface Review {
  request: GenerationRequest;
  providers: CloudProvider[];
  send: (request: GenerationRequest & { paidApproval?: string }) => void;
}

export function RunReview({ review, close }: { review: Review; close: () => void }) {
  const [rows, setRows] = useState<Partial<Record<CloudProvider, RunQuote | string>>>({});
  const sent = useRef(false);
  useEffect(() => {
    const c = new AbortController();
    let live = true;
    const timeout = setTimeout(() => c.abort(), 20000);
    for (const provider of review.providers) {
      quoteRun(review.request, provider, c.signal)
        .catch((e: Error) => c.signal.aborted ? "The estimate timed out. Close this window and try again." : e.message || "No quote available")
        .then(row => { if (live) setRows(old => ({ ...old, [provider]: row })); });
    }
    return () => { live = false; clearTimeout(timeout); c.abort(); };
  }, [review]);

  return (
    <Dialog open onOpenChange={open => { if (!open) close(); }}>
      <DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Review paid run</DialogTitle>
          <DialogDescription>Choose where to send your inputs. Estimates use model pricing and may be the same across providers. Your provider sets the final charge.</DialogDescription>
        </DialogHeader>
        {review.providers.map(provider => {
          const row = rows[provider];
          const label = CLOUD_KEY[provider].label;
          return (
            <section key={provider} className="space-y-2 rounded-xl border bg-muted/40 p-4">
              <div className="flex justify-between gap-2 font-semibold">
                {label}
                {row && typeof row !== "string" && <span>{row.usd === null ? "Price unknown" : row.usd === 0 ? "$0 estimated" : "≈ " + formatCost(row.usd)}</span>}
              </div>
              {row && typeof row !== "string" ? <>
                <p className="text-sm">{row.model} · {row.outputs} {row.outputs === 1 ? "output" : "outputs"}</p>
                {row.notes.map((note, i) => <p key={i} className="text-sm text-muted-foreground">{note}</p>)}
                <Button type="button" className="w-full" onClick={() => {
                  if (sent.current) return;
                  sent.current = true;
                  close();
                  review.send({ ...review.request, prefer: provider, paidApproval: row.approval });
                }}>Run on {label}</Button>
              </> : <p role="status" className="text-sm text-muted-foreground">{row ?? "Checking settings…"}</p>}
            </section>
          );
        })}
        <Button type="button" variant="outline" onClick={close}>Cancel</Button>
      </DialogContent>
    </Dialog>
  );
}
