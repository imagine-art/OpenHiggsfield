import { Button } from "@/components/ui/button";

/** Keep navigation, filters and editors available when one of the project lists fails. */
export function ListRecovery({ what, retry, pending }: { what: string; retry: () => void; pending: boolean }) {
  return (
    <div role="alert" className="flex flex-wrap items-center justify-center gap-3 rounded-2xl border border-dashed px-4 py-8 text-center text-sm">
      <span>Couldn’t load {what}. Check your connection to the studio.</span>
      <Button size="sm" variant="outline" disabled={pending} onClick={retry}>
        {pending ? "Trying again…" : "Try again"}
      </Button>
    </div>
  );
}
