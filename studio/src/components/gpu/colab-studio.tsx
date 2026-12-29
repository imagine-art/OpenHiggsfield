"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useStudio, useStudioActions } from "@/components/studio/studio-context";
import { useEngineMode, useHydrated, useViewer } from "@/lib/api";
import { colabKind } from "@/lib/gpu/colab-studios";
import type { ColabProject } from "@/lib/gpu/colab-transport";
import { ColabSource } from "./colab-source";
import { usePagePlace } from "./use-page-place";

const OpenColab = createContext<(() => void) | null>(null);

function usePrivateColab() {
  const place = usePagePlace();
  const hydrated = useHydrated();
  const viewer = useViewer().data;
  const mode = useEngineMode();
  return hydrated && place === "here" && viewer?.owner && !viewer.publicSignup && mode !== "cloud";
}

const initialPane = (): "studio" | "setup" | "colab" =>
  typeof window !== "undefined" && window.location.hash === "#colab" && window.opener ? "setup" : "studio";

/** Canvas and Cinema take one notebook asset into the Library. Neither sends the project to Google. */
export function ColabProjectButton({ project }: { project: ColabProject }) {
  const enabled = usePrivateColab();
  const [pane, setPane] = useState(initialPane);
  if (!enabled) return null;
  const canvas = project === "canvas";
  return (
    <>
      <Button type="button" variant="outline" className="w-fit rounded-full" onClick={() => setPane("setup")}>
        {canvas ? "Colab image" : "Colab shot"}
      </Button>
      {pane !== "studio" && (
        <ColabSource studio={{
          project, title: canvas ? "Canvas" : "Cinema", kind: canvas ? "image" : "video", paired: pane === "colab",
          enter: () => setPane("colab"), close: () => setPane("studio"),
        }} />
      )}
    </>
  );
}

export function ColabStudio() {
  const open = useContext(OpenColab);
  return open ? <Button type="button" size="sm" variant="outline" onClick={open}>Colab</Button> : null;
}

function StudioSource({ close, paired, enter }: { close: () => void; paired: boolean; enter: () => void }) {
  const { config, draft } = useStudio();
  const kind = colabKind(config);
  if (!kind) return (
    <Dialog open onOpenChange={open => { if (!open) close(); }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Colab for Audio</DialogTitle>
          <DialogDescription>This notebook makes 30-second instrumentals. Speech, voice tools and sound effects need the regular studio.</DialogDescription>
        </DialogHeader>
        <Button asChild className="h-11"><Link href="/audio/music">Open Music</Link></Button>
      </DialogContent>
    </Dialog>
  );
  return <ColabSource studio={{ kind, title: config.title, close, paired, enter }}
    initialPrompt={draft.prompt} image={draft.slots.image?.ref} />;
}

/** Preserve the studio draft above the two composers. Only one can accept a run at a time. */
export function ColabWorkspace({ children, clearStart }: { children: ReactNode; clearStart: () => void }) {
  const { config } = useStudioActions();
  const [pane, setPane] = useState(initialPane);
  const enabled = usePrivateColab() && (colabKind(config) !== null || config.feature === "audio");
  const enter = () => {
    // Home can hand the regular composer a one-shot Start. Never replay it on return.
    clearStart();
    setPane("colab");
  };
  return (
    <OpenColab.Provider value={enabled ? () => setPane("setup") : null}>
      {pane !== "colab" && children}
      {enabled && pane !== "studio" && (
        <StudioSource paired={pane === "colab"} enter={enter} close={() => setPane("studio")} />
      )}
      {!enabled && pane === "colab" && (
        <div className="mx-auto space-y-3 p-6">
          <p role="status">Colab disconnected. Check your studio settings.</p>
          <Button type="button" onClick={() => setPane("studio")}>Back to studio</Button>
        </div>
      )}
    </OpenColab.Provider>
  );
}
