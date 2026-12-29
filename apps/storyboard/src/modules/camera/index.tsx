import { useEffect, useRef, useState } from "react";
import { loadImage } from "../../core/assets.ts";
import { drawShot } from "../../core/camera.ts";
import { FRAMINGS, MOVES, type Framing, type Move, type Shot } from "../../core/model.ts";
import { updateProject, updateShot, useProject, useSelectedShot } from "../../core/store.ts";
import type { UiModule } from "../../modules.ts";
import { applyPreset, BUILT_IN, deletePreset, savedPresets, savePreset } from "./presets.ts";

function Preview({ shot }: { shot: Shot }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const { imageId, move, speed, durationSec } = shot;
  useEffect(() => {
    let frame = 0;
    let stopped = false;
    void loadImage(imageId).then((image) => {
      const context = canvas.current?.getContext("2d");
      if (stopped || !context) return;
      const start = performance.now();
      const tick = (now: number) => {
        // Play the shot, hold for half a second, repeat.
        drawShot(context, image, { move, speed }, (Math.max(0, now - start) % (durationSec * 1000 + 500)) / (durationSec * 1000));
        frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
    });
    return () => {
      stopped = true;
      cancelAnimationFrame(frame);
    };
  }, [imageId, move, speed, durationSec]);
  return <canvas ref={canvas} width={640} height={360} aria-label="Camera move preview" />;
}

function Camera() {
  const project = useProject();
  const shot = useSelectedShot();
  const [name, setName] = useState("");
  const saved = savedPresets(project);
  if (!shot) return <p>Add a shot to direct its camera.</p>;
  return (
    <>
      <h2>Camera for {shot.title}</h2>
      <Preview shot={shot} />
      <p className="muted">A flat simulation of the move on your reference image, not generated video.</p>
      <div className="row">
        <label>Framing<select value={shot.framing} onChange={(e) => updateShot(shot.id, { framing: e.target.value as Framing })}>
          {FRAMINGS.map((f) => <option key={f}>{f}</option>)}</select></label>
        <label>Move<select value={shot.move} onChange={(e) => updateShot(shot.id, { move: e.target.value as Move })}>
          {MOVES.map((m) => <option key={m}>{m}</option>)}</select></label>
        <label>Speed {shot.speed}x<input type="range" min={0.25} max={2} step={0.25} value={shot.speed} onChange={(e) => updateShot(shot.id, { speed: Number(e.target.value) })} /></label>
      </div>
      <h2>Director presets</h2>
      {[...BUILT_IN.map((p) => ({ ...p, own: false })), ...saved.map((p) => ({ ...p, own: true }))].map((preset) => (
        <div className="row" key={`${preset.own} ${preset.name}`}>
          <span className="grow">{preset.name} <span className="muted">{preset.framing}, {preset.move}, {preset.speed}x</span></span>
          <button aria-label={`Use ${preset.name}`} onClick={() => updateProject((p) => applyPreset(p, preset, [shot.id]))}>Use on this shot</button>
          <button aria-label={`Use ${preset.name} on all shots`} onClick={() => updateProject((p) => applyPreset(p, preset, p.shots.map((s) => s.id)))}>All shots</button>
          {preset.own && <button aria-label={`Delete ${preset.name}`} onClick={() => updateProject((p) => deletePreset(p, preset.name))}>Delete</button>}
        </div>
      ))}
      <form className="row" onSubmit={(e) => { e.preventDefault(); if (name.trim()) { updateProject((p) => savePreset(p, name.trim(), shot)); setName(""); } }}>
        <label>New preset name<input value={name} onChange={(e) => setName(e.target.value)} /></label>
        <button type="submit" disabled={!name.trim()}>Save this camera setup</button>
      </form>
    </>
  );
}

export default { id: "camera", title: "Camera", order: 10, Component: Camera } satisfies UiModule;
