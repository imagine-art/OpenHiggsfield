// Adapted from OpenHiggsfield's browser voice adapter (Apache-2.0). See CREDITS.md.
"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { addClip, newEdit, type EditCard, type SavedEdit } from "@/components/editor/edit";
import { lengthOfMedia } from "@/components/editor/film";
import { edits } from "@/components/editor/requests";
import { useHydrated } from "@/lib/api";
import { postFile } from "@/lib/upload";
import { AudioLines, Check, Download, FolderOpen } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useStudio } from "@/components/studio/studio-context";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { speak } from "./client";
import { filename, planSpeechFiles, speechFiles, voices, type Voice } from "./files";
import { mb } from "./model-runtime";

const labels: Record<keyof typeof voices, string> = {
  af_heart: "Heart · Female",
  af_bella: "Bella · Female",
  am_michael: "Michael · Male",
  am_adam: "Adam · Male",
};
const speeds = ["0.75", "0.9", "1", "1.1", "1.25", "1.5"];

export default function BrowserVoice() {
  const { draft } = useStudio();
  const hydrated = useHydrated();
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" className="mb-2 rounded-full" disabled={!hydrated}>
          <AudioLines /> Free browser voice
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] grid-cols-1 overflow-y-auto sm:max-w-md">
        <DialogTitle>Turn text into a voice</DialogTitle>
        <DialogDescription>US English only. The voice is made in your browser. Saving or adding it uploads the sound to your Library.</DialogDescription>
        <Speech initial={draft.prompt} />
      </DialogContent>
    </Dialog>
  );
}

export function Speech({ initial, initialVoice = "af_heart" }: { initial: string; initialVoice?: Voice }) {
  const [text, setText] = useState(initial);
  const [voice, setVoice] = useState<Voice>(initialVoice);
  const [localFiles, setLocalFiles] = useState<File[]>([]);
  const plan = planSpeechFiles(voice, localFiles);
  const sources = [...new Set(plan.missing?.map((file) => file.url.startsWith("https://huggingface.co/") ? "Hugging Face" : "jsDelivr"))];
  const [speed, setSpeed] = useState("1");
  const [agreed, setAgreed] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [wav, setWav] = useState("");
  const [saved, setSaved] = useState("");
  const [target, setTarget] = useState("");
  const router = useRouter();
  const query = useQueryClient();
  const projects = useQuery({
    queryKey: ["editor-projects"],
    queryFn: () => edits<{ items: EditCard[] }>(),
    enabled: !!wav,
    gcTime: 0,
  });
  const job = useRef<AbortController | null>(null);
  useEffect(() => () => job.current?.abort(), []);
  useEffect(
    () => () => {
      if (wav) URL.revokeObjectURL(wav);
    },
    [wav],
  );

  function chooseFiles(selected: File[]) {
    // The weights and runtime can be in separate directories.
    const keep = selected.length && !plan.error ? localFiles.filter((f) => !selected.some((next) => next.name === f.name)) : [];
    const files = [...keep, ...selected];
    setAgreed(false);
    setError("");
    setLocalFiles(files);
    const ids = (Object.keys(voices) as Voice[]).filter((id) => files.some((file) => file.name === filename(voices[id])));
    if (ids.length && !ids.includes(voice)) setVoice(ids[0]!);
  }

  async function generate() {
    if (!agreed || plan.error || job.current) return;
    if (!/[a-z0-9]/i.test(text.normalize("NFKD"))) return setError("Enter English words or numbers.");
    const controller = new AbortController();
    job.current = controller;
    setError("");
    setWav("");
    setSaved("");
    setStatus("Starting voice…");
    try {
      const blob = await speak({ agreed, text, voice, localFiles, speed: Number(speed), signal: controller.signal, onStatus: setStatus });
      if (!controller.signal.aborted) {
        setWav(URL.createObjectURL(blob));
      }
    } catch (err) {
      if (!controller.signal.aborted) setError((err as Error).message);
    } finally {
      job.current = null;
      setStatus("");
    }
  }

  async function keep(add: boolean) {
    if (job.current) return;
    const controller = new AbortController();
    job.current = controller;
    setError("");
    setStatus(add ? "Adding voice…" : "Saving voice…");
    try {
      const blob = await (await fetch(wav, { signal: controller.signal })).blob();
      let url = saved;
      if (!url) {
        const asset = await postFile(new File([blob], "voice.wav", { type: "audio/wav" }), controller.signal, { kinetic: true });
        url = asset.url;
        setSaved(url);
        void query.invalidateQueries({ queryKey: ["assets"] });
      }
      if (!add) return;
      const full = await lengthOfMedia(blob, "audio");
      const project = target ? await edits<SavedEdit>(target) : undefined;
      const doc = addClip(project?.doc ?? newEdit("Voice"), { assetId: url, name: "Voice", kind: "audio", full, length: full });
      controller.signal.throwIfAborted();
      const card = await edits<EditCard>(target, project ? "PATCH" : "POST", { doc, revision: project?.revision });
      void query.invalidateQueries({ queryKey: ["editor-projects"] });
      if (!controller.signal.aborted) router.push("/editor?id=" + card.id);
    } catch (err) {
      if (!controller.signal.aborted) setError((err as Error).message);
    } finally {
      job.current = null;
      setStatus("");
    }
  }

  return (
    <>
      <Textarea
        aria-label="Words to read"
        placeholder="What should it say?"
        className="min-h-28 max-h-56"
        maxLength={5000}
        disabled={!!status}
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      <div className="flex gap-3 text-sm">
        <label className="grid min-w-0 flex-1 gap-1">
          Voice
          <select className="min-w-0 rounded-md border bg-background p-2" disabled={!!status} value={voice}
            onChange={(e) => {
              setVoice(e.target.value as Voice);
              setAgreed(false);
              setError("");
            }}>
            {Object.entries(labels).map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1">
          Speed
          <select className="rounded-md border bg-background p-2" disabled={!!status} value={speed} onChange={(e) => setSpeed(e.target.value)}>
            {speeds.map((s) => (
              <option key={s} value={s}>
                {s}×
              </option>
            ))}
          </select>
        </label>
      </div>
      <details className="min-w-0 rounded-lg border px-3 py-2 text-sm">
        <summary className="cursor-pointer font-medium">
          Advanced · Local Kokoro files{localFiles.length > 0 && ` (${localFiles.length} selected)`}
        </summary>
        <p className="mt-2 break-words text-xs leading-relaxed text-muted-foreground">
          Add files from one or more folders. Your browser checks them on this device and downloads only what’s missing.
        </p>
        <ul className="my-2 font-mono text-xs leading-relaxed text-muted-foreground">
          {speechFiles(voice).map((file) => (
            <li key={file.url} className="flex items-center justify-between gap-1">
              <span className="break-all">{filename(file)}</span>
              {localFiles.some((f) => f.name === filename(file) && f.size === file.size) && (
                <span className="shrink-0 text-foreground"><Check size={14} aria-hidden="true" /><span className="sr-only">Selected</span></span>
              )}
            </li>
          ))}
        </ul>
        <div className="flex items-center gap-2">
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-md bg-secondary px-3 py-2 text-xs font-medium text-secondary-foreground hover:bg-secondary/80 focus-within:ring-2 focus-within:ring-ring has-disabled:pointer-events-none has-disabled:opacity-50">
            <FolderOpen size={14} aria-hidden="true" /> Add files
            <input type="file" multiple aria-label="Local voice files" accept=".onnx,.bin,.dict,.mjs,.wasm" disabled={!!status}
              className="sr-only" onChange={(event) => {
                if (event.target.files?.length) chooseFiles(Array.from(event.target.files));
                event.target.value = "";
              }} />
          </label>
          {localFiles.length > 0 && (
            <Button type="button" variant="ghost" size="sm" disabled={!!status} onClick={() => chooseFiles([])}>Clear</Button>
          )}
        </div>
      </details>
      <p className="text-xs leading-relaxed text-muted-foreground" aria-live="polite">
        {plan.bytes
          ? `First use downloads about ${mb(plan.bytes)} from ${sources.join(" and ")}. Your browser checks and saves downloads for reuse. `
          : plan.bytes === 0 && "All files selected. No downloads needed. "}
        <a className="underline" target="_blank" rel="noreferrer" href="/vendor/openhiggsfield/Apache-2.0.txt">
          Kokoro · Apache 2.0
        </a>
        {" · "}
        <a className="underline" target="_blank" rel="noreferrer" href="/vendor/openhiggsfield/cmudict.txt">
          CMUdict license
        </a>
      </p>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" className="accent-primary" checked={agreed} disabled={!!status || !!plan.error} onChange={(e) => setAgreed(e.target.checked)} />
        {plan.bytes === 0 ? "Use the selected files for this voice" : "Allow downloads for this voice"}
      </label>
      {(plan.error || error) && (
        <p role="alert" className="break-words text-sm text-destructive">
          {plan.error || error}
        </p>
      )}
      {status ? (
        <div className="flex items-center justify-between gap-2 text-sm">
          <span role="status">{status}</span>
          <Button variant="secondary" onClick={() => job.current?.abort()}>
            Stop
          </Button>
        </div>
      ) : (
        <Button disabled={!agreed || !!plan.error || !text.trim() || text.length > 5000} onClick={generate}>
          Make voice
        </Button>
      )}
      {text.length > 5000 && <p role="alert">Use up to 5,000 characters.</p>}
      {wav && (
        <>
          <audio controls src={wav} className="w-full min-w-0" />
          {projects.isError && <p role="alert">Could not load recent edits. You can start a new one.</p>}
          {!!projects.data?.items.length && (
            <label className="grid min-w-0 gap-1 text-sm">
              Add voice to
              <select className="w-full min-w-0 rounded-md border bg-background p-2" value={target} onChange={(e) => setTarget(e.target.value)}>
                <option value="">New edit</option>
                {projects.data.items.map((card) => <option key={card.id} value={card.id}>{card.name}</option>)}
              </select>
            </label>
          )}
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline" size="sm">
              <a href={wav} download="voice.wav"><Download />Download WAV</a>
            </Button>
            <Button size="sm" variant="secondary" disabled={!!status || !!saved} onClick={() => void keep(false)}>
              {saved ? "Saved to Library" : "Save to Library"}
            </Button>
            <Button size="sm" disabled={!!status} onClick={() => void keep(true)}>Add to edit</Button>
          </div>
        </>
      )}
    </>
  );
}
