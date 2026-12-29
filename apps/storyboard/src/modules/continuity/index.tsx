import { selectShot, useProject } from "../../core/store.ts";
import type { UiModule } from "../../modules.ts";
import { checkContinuity } from "./check.ts";

function Continuity() {
  const issues = checkContinuity(useProject());
  return (
    <>
      <h2>Continuity check</h2>
      <p className="muted">Rules run on your text and settings. They do not look inside images or video.</p>
      <p role="status">{issues.length ? `${issues.length} thing${issues.length === 1 ? "" : "s"} to look at` : "No problems found."}</p>
      {issues.map((issue) => (
        <div className="row" key={`${issue.shotId} ${issue.message}`}>
          <span className="grow">{issue.message}</span>
          {issue.shotId && <button onClick={() => selectShot(issue.shotId!)}>Open shot</button>}
        </div>
      ))}
    </>
  );
}

export default { id: "continuity", title: "Continuity", order: 60, Component: Continuity } satisfies UiModule;
