"use client";

import { Eye, EyeOff, Scissors, Trash2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { MediaDrop } from "@/components/av/media-drop";
import { setAddressParams, useRememberInput } from "@/components/av/remember-input";
import { ToolHero, ToolShell } from "@/components/av/tool-shell";
import { localSelection, useSelectionAddress } from "@/components/av/video-selection";
import { useClipCuts } from "@/components/genjutsu/use-cuts";
import type { SlotValue } from "@/components/studio/media-slot";
import { VideoTrimmer } from "@/components/studio/video-trimmer";
import { Button } from "@/components/ui/button";
import { useKeptDraft } from "@/lib/kept-draft";
import { clock, type TrimRange } from "@/lib/trim-range";
import { localVideo, parseRoom, shots, tools, type Change, type Layer, type Room, type Stroke } from "./room";
import { RoomExport } from "./room-export";
import { RoomPreview } from "./room-preview";

type Meta = { duration: number; width: number; height: number };

export function EditingRoom() {
  const [file, setFile] = useState<SlotValue | null>(null);
  const [source, setSource] = useState<{ url: string; meta?: Meta }>();
  useEffect(() => {
    const { url } = localSelection(new URLSearchParams(window.location.search), 0.5);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- existing Library link
    if (url) setFile({ ref: url, preview: url, name: url.split("/").pop(), kind: "video" });
  }, []);
  useRememberInput(file, { video: "video" });
  const url = file && !file.uploading && localVideo(file.ref) ? file.ref : "";
  const info = source?.url === url ? source : null;
  return (
    <ToolShell title="Editing Room" engineSwitch={false} wide>
      {!file && <ToolHero title="Edit a moment in your footage" subtitle="Select a shot, move the camera or adjust the light. Export a clip or the full video in this browser." />}
      <div className={"space-y-4 " + (file ? "pt-3" : "mx-auto mt-8 max-w-3xl")}>
        <MediaDrop kind="video" value={file} onChange={(next) => {
          setAddressParams({ start: null, end: null });
          setFile(next);
        }} preview={false} compact title="Choose a video" hint="MP4, MOV or WebM · Up to 10 minutes and 200 MB" />
        {url && !info && (
          <div role="status" className="px-2 text-sm text-muted-foreground">Reading footage…
            <video src={url} hidden preload="metadata" onError={() => setSource({ url })} onLoadedMetadata={(e) => {
              const v = e.currentTarget;
              setSource({ url, meta: { duration: v.duration, width: v.videoWidth, height: v.videoHeight } });
            }} />
          </div>
        )}
        {url && info && (!info.meta || !Number.isFinite(info.meta.duration) || !info.meta.width || !info.meta.height ?
          <p role="alert">This clip could not be opened. Try an MP4 with H.264 video.</p>
          : info.meta.duration < 0.5 || info.meta.duration > 600 ?
            <p role="alert">Choose between half a second and ten minutes of video.</p>
            : <Workspace key={url} url={url} meta={info.meta} />)}
      </div>
    </ToolShell>
  );
}

function Workspace({ url, meta }: { url: string; meta: Meta }) {
  const { duration } = meta;
  const detected = useClipCuts(url, true);
  const [requested] = useState(() => {
    const handoff = localSelection(new URLSearchParams(window.location.search), 0.5, 600);
    return handoff.url === url && handoff.range && handoff.range.endTime <= duration + 0.01 ? handoff.range : null;
  });
  const [room, setRoom] = useState<Room>(() => ({ range: requested ?? { startTime: 0, endTime: Math.round(duration * 100) / 100 }, layers: [], cuts: [] }));
  const { range, layers } = room;
  const [time, setTime] = useState(range.startTime);
  const [type, setType] = useState<Change>("light");
  const [amount, setAmount] = useState(40);
  const [mask, setMask] = useState<Stroke[]>([]);
  const [insert, setInsert] = useState<SlotValue | null>(null);
  const spans = useMemo(() => shots(duration, [...(detected ?? []), ...room.cuts]), [duration, detected, room.cuts]);
  const setRange = (next: TrimRange) => {
    setTime(next.startTime);
    setRoom((r) => ({ ...r, range: next }));
  };
  useKeptDraft<Room>("fuobe:kept:room:" + url, room, (v) => parseRoom(v, duration), (saved) => {
    setRoom({ ...saved, range: requested ?? saved.range });
    setTime(requested?.startTime ?? saved.range.startTime);
  }, () => false);
  useSelectionAddress(url, range);
  const add = () => {
    const layer: Layer = { id: crypto.randomUUID(), type, amount, mask, ...range };
    if (type === "replace") {
      if (!localVideo(insert?.ref) || insert?.uploading) return;
      layer.replacement = insert.ref;
    }
    setRoom({ ...room, layers: [...layers, layer] });
    setMask([]);
    setInsert(null);
  };
  const canSplit = spans.some((s) => time - s.startTime >= 0.5 && s.endTime - time >= 0.5);
  const panel = "space-y-3 rounded-2xl border bg-card p-4";
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_350px] lg:items-start">
      <section className="min-w-0 space-y-4">
        <RoomPreview {...{ url, range, layers, mask, setMask, time, setTime }} />
        <div className={panel}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-medium">{spans.length} {spans.length === 1 ? "shot" : "shots"}</h2>
            <Button type="button" size="sm" variant="secondary" disabled={!canSplit}
              onClick={() => setRoom({ ...room, cuts: [...room.cuts, time] })}><Scissors />Split here</Button>
          </div>
          <div className="flex gap-1 overflow-x-auto pb-1">
            {spans.map((span, i) => (
              <Button type="button" key={span.startTime} size="sm" variant="outline" onClick={() => setRange(span)}>
                Shot {i + 1} · {clock(span.startTime)}
              </Button>
            ))}
          </div>
          <VideoTrimmer src={url} min={0.5} duration={duration} noPreview label="Edit interval" value={range} onChange={setRange} />
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="ghost" type="button" onClick={() => setRange({ startTime: 0, endTime: Math.round(duration * 100) / 100 })}>Select all</Button>
            {room.cuts.length > 0 && <Button size="sm" type="button" variant="ghost" onClick={() => setRoom({ ...room, cuts: room.cuts.slice(0, -1) })}>Undo split</Button>}
          </div>
        </div>
      </section>
      <aside className="min-w-0 space-y-4">
        <section className={panel}>
          <h2 className="font-heading text-lg">Edit selection</h2>
          <div className="flex flex-wrap gap-1.5">
            {(Object.keys(tools) as Change[]).map((key) =>
              <Button key={key} type="button" size="sm" variant={type === key ? "default" : "secondary"} aria-pressed={type === key}
                onClick={() => { setType(key); setAmount(key === "replace" || key === "mono" ? 100 : 40); }}>{tools[key]}</Button>)}
          </div>
          {type === "replace" && <>
            <MediaDrop kind="video" value={insert} onChange={setInsert} preview={false} compact title="Add a finished clip" hint="Fitted to the selection. Original sound stays." />
          </>}
          <label className="flex items-center gap-2 text-xs">Strength
            <input aria-label="Strength" type="range" min={type === "replace" || type === "mono" ? 1 : -100} max={100}
              className="min-w-12 flex-1 accent-primary" value={amount} onChange={(e) => setAmount(Number(e.target.value))} />
            <span className="font-mono">{amount}%</span>
          </label>
          <Button type="button" className="w-full rounded-full" variant="outline" disabled={!amount || layers.length >= 24 || (type === "replace" && !localVideo(insert?.ref))} onClick={add}>Apply {tools[type].toLowerCase()}</Button>
          <p className="text-xs text-muted-foreground">Up to 24 edits. Applied edits and cuts stay in this tab after reload.</p>
          <ol aria-label="Applied edits" className="space-y-1">
            {layers.map((l) => (
              <li key={l.id} className="flex items-center gap-1 rounded-lg bg-muted p-1 text-xs">
                <button type="button" className="min-w-0 flex-1 p-1 text-left" onClick={() => setRange({ startTime: l.startTime, endTime: l.endTime })}>
                  {tools[l.type]} · {l.amount}%{l.mask.length ? " · Mask" : ""}<br />{clock(l.startTime)} – {clock(l.endTime)}
                </button>
                <Button type="button" variant="ghost" size="icon-sm" aria-label={(l.muted ? "Show " : "Hide ") + tools[l.type]}
                  onClick={() => setRoom({ ...room, layers: layers.map((x) => x === l ? { ...l, muted: !l.muted } : x) })}>
                  {l.muted ? <EyeOff /> : <Eye />}
                </Button>
                <Button type="button" variant="ghost" size="icon-sm" aria-label={"Delete " + tools[l.type]}
                  onClick={() => setRoom({ ...room, layers: layers.filter((x) => x !== l) })}><Trash2 /></Button>
              </li>
            ))}
          </ol>
        </section>
        <RoomExport key={JSON.stringify([range, layers.map((l) => [l.id, l.muted])])}
          {...{ url, range, duration, layers }} maxSide={Math.max(meta.width, meta.height)} />
      </aside>
    </div>
  );
}
