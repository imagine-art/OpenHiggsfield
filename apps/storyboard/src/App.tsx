import { useState } from "react";
import { useStoreError } from "./core/store.ts";
import { modules } from "./modules.ts";
import { Storyboard } from "./Storyboard.tsx";

export function App() {
  const error = useStoreError();
  const [active, setActive] = useState(modules[0]?.id);
  const current = modules.find((m) => m.id === active);
  return (
    <main>
      <h1>OpenHiggsfield</h1>
      {error && <p role="alert">{error}</p>}
      <Storyboard />
      {modules.length > 0 && (
        <>
          <nav className="row" aria-label="Tools">
            {modules.map((m) => <button key={m.id} aria-pressed={m.id === active} onClick={() => setActive(m.id)}>{m.title}</button>)}
          </nav>
          {current && <section className="panel" aria-label={current.title}><current.Component /></section>}
        </>
      )}
    </main>
  );
}
