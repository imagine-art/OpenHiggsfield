import { RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";

/** A failed request needs a way back, even when the last good data remains on screen. */
export function ReadError({ label, query }: {
  label: string;
  query: { isFetching: boolean; refetch: () => Promise<unknown> };
}) {
  return (
    <div role="alert" data-marketing-read-error className="mx-auto flex max-w-lg flex-wrap items-center justify-between gap-2 rounded-xl border bg-card p-3 text-sm">
      <p>{label}</p>
      <Button type="button" variant="outline" className="h-10" disabled={query.isFetching} onClick={() => void query.refetch()}>
        <RotateCcw/>{query.isFetching ? "Checking…" : "Try again"}
      </Button>
    </div>
  );
}
