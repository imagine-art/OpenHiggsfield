import { useMemo, useState } from "react";
import { selectShot, updateProject, useProject } from "../../core/store.ts";
import type { UiModule } from "../../modules.ts";
import { breakdown } from "./breakdown.ts";

function Breakdown() {
  const { characters } = useProject();
  const [scene, setScene] = useState("");
  const shots = useMemo(() => breakdown(scene, characters), [scene, characters]);
  const use = (replace: boolean) => {
    if (replace && !confirm("Replace every shot in the storyboard?")) return;
    updateProject((p) => ({ ...p, shots: replace ? shots : [...p.shots, ...shots] }));
    selectShot(shots[0]!.id);
    setScene("");
  };
  return (
    <>
      <h2>Start from a written scene</h2>
      <p className="muted">One sentence becomes one shot. Framing, move and length are guessed from the words with simple English rules, not by an AI model. Edit them afterwards.</p>
      <label>Scene<textarea rows={5} value={scene} onChange={(e) => setScene(e.target.value)} placeholder="A courier runs across the empty street. Her phone buzzes. She stares at the message." /></label>
      {shots.length > 0 && (
        <table>
          <thead><tr><th>Shot</th><th>Seconds</th><th>Camera</th><th>Action</th></tr></thead>
          <tbody>
            {shots.map((s, i) => <tr key={i}><td>{i + 1}</td><td>{s.durationSec}</td><td>{s.framing}, {s.move}</td><td>{s.action}</td></tr>)}
          </tbody>
        </table>
      )}
      <div className="row">
        <button disabled={!shots.length} onClick={() => use(false)}>Add to storyboard</button>
        <button disabled={!shots.length} onClick={() => use(true)}>Replace storyboard</button>
      </div>
    </>
  );
}

export default { id: "breakdown", title: "Scene to shots", order: 5, Component: Breakdown } satisfies UiModule;
