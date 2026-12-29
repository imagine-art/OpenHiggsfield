"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { CLOUD_KEY } from "@/lib/cloud-providers";
import { formatCost } from "@/lib/format";
import { listenForPaidReviews, paidTotal, PUBLIC_REFERENCE_NOTE, type PaidReview } from "@/lib/paid-review";

const estimate = (usd: number | null) => usd === null ? "Price unknown" : usd === 0 ? "$0 estimated" : "≈ " + formatCost(usd);

export function PaidReviewDialog() {
  const pathname = usePathname();
  const [current, setCurrent] = useState<PaidReview>();
  const answer = useRef<((yes: boolean) => void) | null>(null);

  useEffect(() => {
    const stop = listenForPaidReviews(review => new Promise(resolve => {
      // Never replace an open review with a second tool's request.
      if (answer.current) return resolve(false);
      answer.current = yes => {
        answer.current = null;
        setCurrent(undefined);
        resolve(yes);
      };
      setCurrent(review);
    }));
    return () => { stop(); answer.current?.(false); };
  }, [pathname]);

  if (!current) return null;
  const { lines } = current;
  const providers = new Set(lines.map(line => line.provider));
  return (
    <Dialog open onOpenChange={open => { if (!open) answer.current?.(false); }}>
      <DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Review paid run</DialogTitle>
          <DialogDescription>Your inputs will go to the providers below. Each provider sets the final charge to your account.</DialogDescription>
        </DialogHeader>
        <ul className="space-y-2">
          {lines.map(({ provider, model, jobs, usd, publicReferences }, i) => (
            <li key={i} className="space-y-1 rounded-xl border bg-muted/40 p-3">
              <div className="flex flex-wrap justify-between gap-2 font-semibold">
                <span>{CLOUD_KEY[provider].label}</span>
                <span>{estimate(usd)}</span>
              </div>
              <p className="text-sm text-muted-foreground">{model} · {jobs} {jobs === 1 ? "job" : "jobs"}</p>
              {publicReferences && <p className="text-sm">{PUBLIC_REFERENCE_NOTE}</p>}
            </li>
          ))}
        </ul>
        {lines.length > 1 && <p className="text-sm font-medium">Total estimate · {estimate(paidTotal(lines))}</p>}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => answer.current?.(false)}>Cancel</Button>
          <Button type="button" onClick={() => answer.current?.(true)}>
            {providers.size === 1 ? "Run on " + CLOUD_KEY[lines[0].provider].label : "Run on " + providers.size + " providers"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
