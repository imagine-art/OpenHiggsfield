// Adapted from OpenHiggsfield for this studio (Apache-2.0). See CREDITS.md.
import { lengthOf, newId, setTransition, transitionLimit, type Caption, type CaptionStyle, type Edit, type TransitionKind } from "./edit";
import { parseCaptions, writeCaptions } from "./captions";
import { Button } from "@/components/ui/button";
import { Popover, PopoverTrigger, PopoverContent } from "@/components/ui/popover";
import { toast } from "sonner";
import type { ReactNode, ComponentProps } from "react";
import { Blend, Captions, Plus, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import { clock, save } from "./media";

export function IconButton({ label, ...props }: ComponentProps<typeof Button> & { label: string }) {
  return <Button variant="ghost" size="icon-sm" title={label} aria-label={label} {...props} />;
}
function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="grid min-w-0 gap-1 text-xs text-muted-foreground">
      {label}
      {children}
    </label>
  );
}
export function Range({
  label,
  show,
  onChange,
  ...props
}: {
  label: string;
  show: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
}) {
  return (
    <Field label={label}>
      <span className="flex items-center gap-2">
        <input aria-label={label} className="min-w-0 flex-1 accent-primary" type="range" {...props} onChange={(e) => onChange(e.target.valueAsNumber)} />
        {show}
      </span>
    </Field>
  );
}
type Put = (f: (e: Edit) => Edit, group?: boolean) => void;
const names: Record<TransitionKind, string> = {
  fade: "Cross-fade",
  black: "Dip to black",
  left: "Wipe left",
  right: "Wipe right",
  up: "Wipe up",
  down: "Wipe down",
  slide: "Slide",
  push: "Push",
  zoom: "Zoom",
  blur: "Blur",
};
export function Join({ edit, i, zoom, put, seek }: { edit: Edit; i: number; zoom: number; put: Put; seek: (t: number) => void }) {
  const [open, setOpen] = useState(false);
  const a = edit.clips[i]!;
  const b = edit.clips[i + 1]!;
  const effect = a.transition;
  const max = transitionLimit(edit, i);
  const length = effect?.length ?? 0;
  const label = effect ? names[effect.kind] + " · " + length + " s" : "Cut";
  function change(kind?: TransitionKind, seconds = length || 0.5, group = false) {
    const next = setTransition(edit, i, kind, seconds);
    const clip = next.clips[i]!;
    put(() => next, group);
    seek(clip.start + clip.length - (clip.transition?.length ?? 0) / 2);
  }
  return (
    <div className="join" data-active={effect ? true : undefined} style={{ left: b.start * zoom, width: length * zoom }}>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger className="join-button" aria-label={`Transition ${i + 1} · ${label}`}>
          {effect ? <Blend size={15} /> : <Plus size={14} />}
        </PopoverTrigger>
        <PopoverContent side="top" className="grid w-60 gap-3">
          <Field label={`Clips ${i + 1} and ${i + 2}`}>
            <select
              className="rounded-md border bg-background p-2 text-foreground"
              aria-label="Transition"
              value={effect?.kind ?? ""}
              disabled={!max}
              onChange={(e) => change((e.target.value || undefined) as TransitionKind | undefined)}
            >
              <option value="">Cut</option>
              {Object.entries(names).map(([key, name]) => (
                <option key={key} value={key}>
                  {name}
                </option>
              ))}
            </select>
          </Field>
          {effect && (
            <Range
              label="Overlap"
              min={Math.min(0.05, max)}
              max={max}
              step={0.01}
              value={length}
              show={length + " s"}
              onChange={(v) => change(effect.kind, v, true)}
            />
          )}
          <p className="text-xs text-muted-foreground">
            {max ? "Overlap shortens the picture track. Other tracks stay in place." : "Shorten a nearby transition or lengthen a clip first."}
          </p>
          <Button size="sm" variant="secondary" onClick={() => setOpen(false)}>
            Done
          </Button>
        </PopoverContent>
      </Popover>
    </div>
  );
}

const ms = (n: number) => Math.round(n * 1000) / 1000;
export function Seconds({ label, value, onChange }: { label: string; value: number; onChange: (n: number) => void }) {
  const [draft, setDraft] = useState<string>();
  return (
    <Field label={label}>
      <input
        type="number"
        className="input"
        min={0}
        step={0.001}
        value={draft ?? ms(value)}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
          if (e.key === "Escape") setDraft(undefined);
        }}
        onBlur={(e) => {
          const n = e.currentTarget.valueAsNumber;
          setDraft(undefined);
          if (!Number.isSafeInteger(Math.round(n * 1000)) || n < 0) toast.error("Enter a time in seconds.");
          else if (ms(n) !== ms(value)) onChange(ms(n));
        }}
      />
    </Field>
  );
}

export function CaptionTools({
  edit,
  time,
  chosen,
  put,
  select,
  drop,
}: {
  edit: Edit;
  time: number;
  chosen?: string;
  put: Put;
  select: (c: Caption) => void;
  drop: () => void;
}) {
  const file = useRef<HTMLInputElement>(null);
  const cues = edit.captions ?? [];
  const cue = cues.find((c) => c.id === chosen);
  const patch = (change: Partial<Caption>, group = false) =>
    put((e) => ({ ...e, captions: e.captions?.map((c) => (c.id === chosen ? { ...c, ...change } : c)) }), group);
  function append(rows: Caption[]) {
    if (!rows.length) return;
    put((e) => ({ ...e, captions: [...(e.captions ?? []), ...rows] }));
    select(rows[0]!);
  }
  const fail = (error: unknown) => toast.error((error as Error).message);
  const read = async (f: File) => {
    try {
      append(parseCaptions(await f.text()));
    } catch (err) {
      fail(err);
    }
  };
  function download(format: "srt" | "vtt") {
    try {
      const type = format === "srt" ? "application/x-subrip" : "text/vtt";
      save(new Blob([writeCaptions(cues, format)], { type }), (edit.name || "Captions") + "." + format);
    } catch (err) {
      fail(err);
    }
  }
  const remaining = lengthOf(edit) - time;
  const badTime = () => toast.error("End must come after start.");
  return (
    <section className="edit-props stack caption-tools" aria-label="Captions">
      <div className="row">
        <Captions size={17} />
        <strong className="grow">Captions</strong>
        <Button
          size="sm"
          variant="secondary"
          aria-label="Add caption"
          onClick={() => append([{ id: newId("caption"), text: "", start: ms(time), length: remaining > 0 ? Math.max(0.001, ms(Math.min(2, remaining))) : 2 }])}
        >
          <Plus size={14} />
          Add
        </Button>
      </div>
      {cues.length > 0 && (
        <>
          <select className="input" aria-label="Choose caption" value={cue?.id ?? ""} onChange={(e) => select(cues.find((c) => c.id === e.target.value)!)}>
            <option value="" disabled>
              Choose a line
            </option>
            {cues
              .toSorted((a, b) => a.start - b.start)
              .map((c) => (
                <option key={c.id} value={c.id}>
                  {clock(c.start)} · {c.text || "Empty caption"}
                </option>
              ))}
          </select>
          {cue && (
            <div className="stack" key={cue.id}>
              <textarea className="input" aria-label="Caption text" value={cue.text} onChange={(e) => patch({ text: e.target.value }, true)} />
              <div className="row">
                <Seconds
                  label="Start (s)"
                  value={cue.start}
                  onChange={(start) => (start >= ms(cue.start + cue.length) ? badTime() : patch({ start, length: ms(cue.start + cue.length - start) }))}
                />
                <Seconds
                  label="End (s)"
                  value={cue.start + cue.length}
                  onChange={(end) => (end <= cue.start ? badTime() : patch({ length: ms(end - cue.start) }))}
                />
              </div>
            </div>
          )}
          <div className="row">
            <select
              className="input grow"
              aria-label="Caption style"
              value={edit.captionStyle ?? "box"}
              onChange={(e) => put((n) => ({ ...n, captionStyle: e.target.value as CaptionStyle }))}
            >
              <option value="box">Black box</option>
              <option value="outline">Outlined</option>
              <option value="yellow">Yellow</option>
            </select>
            {cue && (
              <IconButton label="Remove caption" onClick={drop}>
                <Trash2 size={15} />
              </IconButton>
            )}
          </div>
        </>
      )}
      <input
        hidden
        ref={file}
        type="file"
        accept=".srt,.vtt"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void read(f);
          e.target.value = "";
        }}
      />
      <div className="row">
        <Button size="sm" variant="secondary" className="grow" onClick={() => file.current?.click()} title="Add lines from SRT or VTT">
          Import
        </Button>
        {(["srt", "vtt"] as const).map((f) => (
          <Button key={f} size="sm" variant="secondary" disabled={!cues.length} aria-label={"Export " + f.toUpperCase()} onClick={() => download(f)}>
            {f.toUpperCase()}
          </Button>
        ))}
      </div>
    </section>
  );
}
