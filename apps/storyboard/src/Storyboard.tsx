import { putAsset, useAssetUrl } from "./core/assets.ts";
import { newShot, type Project, type Shot } from "./core/model.ts";
import { selectShot, updateProject, updateShot, useProject, useSelectedShot } from "./core/store.ts";

const setShots = (change: (shots: Shot[]) => Shot[]) => updateProject((p: Project) => ({ ...p, shots: change(p.shots) }));

export function moveShot(shots: Shot[], id: string, by: number): Shot[] {
  const from = shots.findIndex((s) => s.id === id);
  const to = from + by;
  if (from < 0 || to < 0 || to >= shots.length) return shots;
  const next = [...shots];
  [next[from], next[to]] = [next[to]!, next[from]!];
  return next;
}

function Card({ shot, index, selected }: { shot: Shot; index: number; selected: boolean }) {
  const url = useAssetUrl(shot.imageId);
  return (
    <button className={`card${selected ? " selected" : ""}`} aria-pressed={selected} onClick={() => selectShot(shot.id)}>
      {url ? <img src={url} alt="" /> : <span className="noimage">No reference</span>}
      <strong>{String(index + 1).padStart(2, "0")} {shot.title}</strong>
      <span className="muted">{shot.durationSec} s, {shot.framing}, {shot.move}</span>
    </button>
  );
}

export function Storyboard() {
  const project = useProject();
  const shot = useSelectedShot();
  const total = project.shots.reduce((sum, s) => sum + s.durationSec, 0);

  const add = (next: Shot) => {
    setShots((shots) => [...shots, next]);
    selectShot(next.id);
  };
  const attach = async (file: File | undefined) => {
    if (!file || !shot) return;
    try {
      updateShot(shot.id, { imageId: await putAsset(file) });
    } catch {
      alert("Could not store that image in this browser.");
    }
  };

  return (
    <section aria-label="Storyboard">
      <div className="row">
        <label>Sequence title<input value={project.title} onChange={(e) => updateProject((p) => ({ ...p, title: e.target.value }))} /></label>
        <label className="grow">Look and light<input value={project.look} onChange={(e) => updateProject((p) => ({ ...p, look: e.target.value }))} /></label>
        <span>{project.shots.length} shots, {total} s</span>
      </div>
      <div className="strip">
        {project.shots.map((s, i) => <Card key={s.id} shot={s} index={i} selected={s.id === shot?.id} />)}
        <button className="card" onClick={() => add(newShot())}>Add shot</button>
      </div>
      {shot && (
        <div className="panel">
          <div className="row">
            <label>Shot title<input value={shot.title} onChange={(e) => updateShot(shot.id, { title: e.target.value })} /></label>
            <label>Seconds<input type="number" min={1} max={60} value={shot.durationSec}
              onChange={(e) => { const n = Number(e.target.value); if (n >= 1 && n <= 60) updateShot(shot.id, { durationSec: n }); }} /></label>
            <label>Reference image<input type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => { void attach(e.target.files?.[0]); e.target.value = ""; }} /></label>
          </div>
          <label>Action<textarea rows={2} value={shot.action} onChange={(e) => updateShot(shot.id, { action: e.target.value })} /></label>
          <div className="row">
            <button onClick={() => setShots((shots) => moveShot(shots, shot.id, -1))}>Move earlier</button>
            <button onClick={() => setShots((shots) => moveShot(shots, shot.id, 1))}>Move later</button>
            <button onClick={() => add({ ...shot, id: newShot().id, title: `${shot.title} copy`, extras: {} })}>Duplicate</button>
            <button onClick={() => confirm(`Delete "${shot.title}"?`) && setShots((shots) => shots.filter((s) => s.id !== shot.id))}>Delete shot</button>
          </div>
        </div>
      )}
    </section>
  );
}
