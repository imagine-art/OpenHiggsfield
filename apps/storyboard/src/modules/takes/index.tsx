import { useEffect, useRef, useState } from "react";
import { loadImage, putAsset, useAssetUrl } from "../../core/assets.ts";
import { drawShot } from "../../core/camera.ts";
import { FRAMINGS, MOVES, type Framing, type Move, type Shot } from "../../core/model.ts";
import { updateProject, updateShot, useSelectedShot } from "../../core/store.ts";
import type { UiModule } from "../../modules.ts";
import { removeTake, savedAs, saveTake, takesOf, useTake, type Setup } from "./takes.ts";

const change = (shotId: string, edit: (shot: Shot) => Shot) =>
  updateProject((p) => ({ ...p, shots: p.shots.map((s) => (s.id === shotId ? edit(s) : s)) }));

function View({ label, setup }: { label: string; setup: Setup }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const clip = useAssetUrl(setup.videoId);
  const { imageId, videoId, move, speed, durationSec } = setup;
  useEffect(() => {
    let frame = 0;
    let stopped = false;
    if (!videoId)
      void loadImage(imageId).then((image) => {
        const context = canvas.current?.getContext("2d");
        if (stopped || !context) return;
        // Both views share the page clock, so they restart together when lengths match.
        const tick = (now: number) => {
          drawShot(context, image, { move, speed }, (now % (durationSec * 1000 + 500)) / (durationSec * 1000));
          frame = requestAnimationFrame(tick);
        };
        frame = requestAnimationFrame(tick);
      });
    return () => {
      stopped = true;
      cancelAnimationFrame(frame);
    };
  }, [imageId, videoId, move, speed, durationSec]);
  return (
    <figure className="grow" style={{ margin: 0 }}>
      <figcaption>{label}: <span className="muted">{setup.durationSec} s, {setup.framing}, {setup.move}, {setup.speed}x</span></figcaption>
      {videoId ? <video src={clip} controls muted loop className="frame" /> : <canvas ref={canvas} width={480} height={270} aria-label={label} />}
    </figure>
  );
}

function Takes() {
  const shot = useSelectedShot();
  const [compareId, setCompareId] = useState("");
  if (!shot) return <p>Add a shot to record takes.</p>;
  const takes = takesOf(shot);
  const current = savedAs(shot);
  const compare = takes.find((t) => t.id === compareId) ?? takes.find((t) => t.id !== current?.id);
  const attach = async (file: File | undefined) => {
    if (!file) return;
    try {
      const videoId = await putAsset(file);
      change(shot.id, (s) => ({ ...saveTake(s), videoId }));
    } catch {
      alert("Could not store that video in this browser.");
    }
  };
  return (
    <>
      <h2>Takes of {shot.title}</h2>
      <p className="muted">Save this setup, change the camera or action, then compare. Other shots are never touched.</p>
      <div className="row">
        <label>Move<select value={shot.move} onChange={(e) => updateShot(shot.id, { move: e.target.value as Move })}>{MOVES.map((m) => <option key={m}>{m}</option>)}</select></label>
        <label>Framing<select value={shot.framing} onChange={(e) => updateShot(shot.id, { framing: e.target.value as Framing })}>{FRAMINGS.map((f) => <option key={f}>{f}</option>)}</select></label>
        <label>Speed {shot.speed}x<input type="range" min={0.25} max={2} step={0.25} value={shot.speed} onChange={(e) => updateShot(shot.id, { speed: Number(e.target.value) })} /></label>
        <label>Video clip for this shot<input type="file" accept="video/mp4,video/webm,video/quicktime" onChange={(e) => { void attach(e.target.files?.[0]); e.target.value = ""; }} /></label>
        <button disabled={!!current} onClick={() => change(shot.id, saveTake)}>{current ? `Saved as ${current.label}` : "Save as take"}</button>
      </div>
      <div className="row">
        <View label="Now" setup={shot} />
        {compare && <View label={compare.label} setup={compare} />}
      </div>
      {takes.map((take) => (
        <div className="row" key={take.id}>
          <span className="grow">{take.label} <span className="muted">{take.durationSec} s, {take.framing}, {take.move}, {take.speed}x{take.videoId ? ", video clip" : ""}</span></span>
          <button aria-label={`Compare ${take.label}`} aria-pressed={compare?.id === take.id} onClick={() => setCompareId(take.id)}>Compare</button>
          <button aria-label={`Use ${take.label}`} disabled={current?.id === take.id} onClick={() => change(shot.id, (s) => useTake(s, take.id))}>Use</button>
          <button aria-label={`Delete ${take.label}`} onClick={() => change(shot.id, (s) => removeTake(s, take.id))}>Delete</button>
        </div>
      ))}
    </>
  );
}

export default { id: "takes", title: "Takes", order: 40, Component: Takes } satisfies UiModule;
