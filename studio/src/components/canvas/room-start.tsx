"use client";

import { Loader2, Users } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toastError } from "@/lib/refusals";
import { keepSession, roomAction } from "./room-api";

/** A room starts with a saved copy. Opening a source canvas again resumes its existing room. */
export function RoomStart({ id, saved }: { id: string; saved: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const start = async () => {
    setBusy(true);
    try {
      const href = keepSession(await roomAction({ action: "start", canvas: id }));
      router.push(href);
    } catch (err) {
      toastError(err);
      setBusy(false);
    }
  };
  return (
    <>
      <Button aria-label="Share canvas" size="sm" variant="secondary" className="h-8 rounded-full px-2.5" onClick={() => setOpen(true)}>
        <Users /><span className="hidden xl:inline">Share</span>
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Share a workflow</DialogTitle>
            <DialogDescription>Open a private room for 24 hours. The room starts with a copy of the saved steps, prompts and notes. Files, results and private references stay out. If this board has an active room, you’ll resume it.</DialogDescription>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">Invite people who have access to this studio. They can view or edit the copy without running models. Review the prompts for anything private before inviting them.</p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button disabled={busy || !saved} onClick={() => void start()}>{busy && <Loader2 className="animate-spin" />}{saved ? "Open room" : "Waiting for save…"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
