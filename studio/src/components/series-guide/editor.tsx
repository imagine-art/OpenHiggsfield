"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowDown, ArrowUp, ArrowUpRight, Plus, Trash2 } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useStorageClaimed } from "@/components/storage-claim";
import { MAX_FRAMES, STORYBOARD_ASPECTS } from "@/lib/catalog/storyboard";
import { readKept } from "@/lib/kept-draft";
import { blankEpisode, boardSnapshot, episodeBoard, episodeKey, previousBoardKey, readEpisode, replaceBoard, scriptText, stories, type Episode } from "./series";
import css from "./series.module.css";

type Confirm = { type: "example"; draft: Episode } |
  { type: "board" | "restore"; snapshot: ReturnType<typeof boardSnapshot> };

export function SeriesEditor() {
  const ready = useStorageClaimed();
  const query = useSearchParams();
  const example = query.get("example");
  return ready ? <Editor key={example || "new"} example={example}/> : <p role="status">Opening the draft for this tab…</p>;
}

function Editor({ example }: { example: string | null }) {
  const [initial] = useState(() => {
    const stored = readKept(episodeKey, readEpisode);
    const template = readEpisode(stories.find(s => s.slug === example));
    return { stored, template };
  });
  const [episode, setEpisode] = useState<Episode>(initial.stored || initial.template || blankEpisode());
  const [ask, setAsk] = useState<Confirm | null>(initial.stored && initial.template && JSON.stringify(initial.stored) !== JSON.stringify(initial.template)
    ? { type: "example", draft: initial.template } : null);
  const [existing] = useState(() => {
    try { return !!sessionStorage.getItem(previousBoardKey); } catch { return false; }
  });
  const [error, setError] = useState(example && !initial.template ? "This example could not be found. Try one of the starting scenes below." : "");
  const [storageError, setStorageError] = useState(false);
  const [copied, setCopied] = useState("");
  const board = episodeBoard(episode);
  useEffect(() => {
    try {
      sessionStorage.setItem(episodeKey, JSON.stringify(episode));
      // eslint-disable-next-line react-hooks/set-state-in-effect -- the browser can disable writes or reach its storage limit
      setStorageError(false);
    } catch { setStorageError(true); }
  }, [episode]);
  const change = (next: Partial<Episode>) => {
    setEpisode(prev => ({ ...prev, ...next }));
    setError("");
    setCopied("");
  };
  const reorder = (i: number, j: number) => {
    const scenes = [...episode.scenes];
    [scenes[i], scenes[j]] = [scenes[j], scenes[i]];
    change({ scenes });
  };
  const review = (type: "board" | "restore") => {
    setError("");
    try { setAsk({ type, snapshot: boardSnapshot(sessionStorage) }); }
    catch { setError("Could not read the existing storyboard safely. Open Storyboard and check its draft."); }
  };
  const confirm = () => {
    if (ask?.type === "example") {
      change(ask.draft);
      setAsk(null);
    } else if (ask && (ask.type === "restore" || board)) {
      try {
        replaceBoard(sessionStorage, ask.snapshot, ask.type === "restore" ? null : board);
        // Storyboard reads the tab draft once at mount. Reusing a cached page would leave its old scenes on screen.
        // eslint-disable-next-line @next/next/no-location-assign-relative-destination
        window.location.assign("/storyboard");
      } catch {
        setError("The storyboard changed or the browser could not save it. Your current storyboard is unchanged. Review it and try again.");
        setAsk(null);
      }
    }
  };
  const save = () => {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([scriptText(episode)], { type: "text/plain;charset=utf-8" }));
    link.download = "episode.txt";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 15000);
  };
  return <div className={css.editor}>
    <section>
      <h1>Episode studio</h1>
      <p>Start from a story or write your own. Describe one shot in each panel.</p>
      <div className={css.row}>{stories.map(s => <button key={s.slug} onClick={() => setAsk({ type: "example", draft: s })}>{s.title}</button>)}</div>
      <label>Episode title<input maxLength={100} placeholder="Give your episode a name" value={episode.title} onChange={event => change({ title: event.target.value })}/></label>
      <label>Visual direction<textarea rows={3} maxLength={400} placeholder="Describe the characters, setting and light" value={episode.style} onChange={event => change({ style: event.target.value })}/></label>
      <label>Frame shape<select value={episode.aspect} onChange={event => change({ aspect: event.target.value })}>
        {STORYBOARD_ASPECTS.map(shape => <option key={shape}>{shape}</option>)}
      </select></label>
      <p role="status">{storageError ? "Browser storage is unavailable. Save your script before leaving." : "Draft kept in this tab."}</p>
    </section>
    <section>
      <h2>Scenes</h2>
      {episode.scenes.map((scene, i) => <article key={i}>
        <div className={css.row}>
          <label htmlFor={"shot-" + i}>Scene {i + 1}</label>
          <button aria-label={"Move scene " + (i + 1) + " up"} disabled={i === 0} onClick={() => reorder(i, i-1)}><ArrowUp size={16}/></button>
          <button aria-label={"Move scene " + (i + 1) + " down"} disabled={i + 1 === episode.scenes.length} onClick={() => reorder(i, i+1)}><ArrowDown size={16}/></button>
          <button aria-label={"Remove scene " + (i + 1)} disabled={episode.scenes.length <= 2} onClick={() => change({ scenes: episode.scenes.filter((_, n) => i !== n) })}><Trash2 size={16}/></button>
        </div>
        <textarea id={"shot-" + i} rows={3} value={scene} maxLength={1000} onChange={e => change({ scenes: episode.scenes.map((s, n) => n === i ? e.target.value : s) })}/>
      </article>)}
      <button disabled={episode.scenes.length >= MAX_FRAMES} onClick={() => change({ scenes: [...episode.scenes, ""] })}><Plus size={16}/> Add scene</button>
    </section>
    <section>
      <h2>Continue production</h2>
      <p>Review your scenes before loading a storyboard. Choose a model there when you are ready.</p>
      {!board && <p>Enter a title and fill every scene to continue.</p>}
      <div className={css.row}>
        <button className={css.primary} disabled={!board || storageError} onClick={() => review("board")}>Review storyboard</button>
        {existing && <button onClick={() => review("restore")}>Restore previous board</button>}
        <button onClick={save}>Save script</button>
        <button onClick={async () => {
          try { await navigator.clipboard.writeText(scriptText(episode)); setCopied("Script copied"); }
          catch { setCopied("Save the script to copy it manually."); }
        }}>Copy script</button>
      </div>
      {error && <p role="alert">{error}</p>}
      {copied && <p role="status">{copied}</p>}
      <p>Paste your script into a narrated episode or bring your finished shots into an edit.</p>
      <div className={css.row}>
        <Link href="/faceless">Narrate <ArrowUpRight size={16}/></Link>
        <Link href="/editor">Edit clips <ArrowUpRight size={16}/></Link>
        <Link href="/original-series">Series library <ArrowUpRight size={16}/></Link>
      </div>
    </section>
    <Dialog open={!!ask} onOpenChange={open => { if (!open) setAsk(null); }}>
      <DialogContent className="max-h-[90dvh] overflow-auto">
        <DialogHeader>
          <DialogTitle>{ask?.type === "example" ? "Use this example?" : ask?.type === "restore" ? "Restore the previous storyboard?" : "Open a storyboard draft?"}</DialogTitle>
          <DialogDescription>
            {ask?.type === "example" ? "This replaces your current episode in this tab. Save your script first if you need a copy." :
              ask?.snapshot.current ? "Your current storyboard will become the previous board in this tab. Only one previous board is kept. No images will be generated." :
                "You will review the draft in Storyboard. Nothing will be generated."}
          </DialogDescription>
        </DialogHeader>
        {ask?.type !== "restore" && <pre className="whitespace-pre-wrap text-sm wrap-anywhere">{scriptText(ask?.type === "example" ? ask.draft : episode)}</pre>}
        <div className="flex flex-wrap justify-end gap-2">
          <button className="min-h-11 rounded-full border px-4" onClick={() => setAsk(null)}>Cancel</button>
          <button className="min-h-11 rounded-full bg-primary px-4 text-primary-foreground" onClick={confirm}>
            {ask?.type === "example" ? "Use example" : "Open storyboard"}</button>
        </div>
      </DialogContent>
    </Dialog>
  </div>;
}
