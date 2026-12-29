import { useState } from "react";
import { download, fileName } from "../../core/assets.ts";
import { useProject } from "../../core/store.ts";
import type { UiModule } from "../../modules.ts";
import { buildPrompt, toCsv, toMarkdown } from "./prompts.ts";

function Prompts() {
  const project = useProject();
  const [copied, setCopied] = useState("");
  const copy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(id);
    } catch {
      alert("The browser blocked copying. Select the text and copy it.");
    }
  };
  const save = (text: string, type: string, extension: string) => download(new Blob([text], { type }), fileName(project.title, extension));
  return (
    <>
      <h2>Prompts and shot list</h2>
      <p className="muted">One prompt per shot, with the same characters, wardrobe and light. Paste them into any video model.</p>
      {project.shots.map((shot, i) => (
        <div className="row" key={shot.id}>
          <pre className="grow"><strong>{i + 1}. {shot.title}</strong>{"\n"}{buildPrompt(project, shot)}</pre>
          <button aria-label={`Copy prompt ${i + 1}`} onClick={() => void copy(shot.id, buildPrompt(project, shot))}>{copied === shot.id ? "Copied" : "Copy"}</button>
        </div>
      ))}
      <div className="row">
        <button onClick={() => save(toMarkdown(project), "text/markdown", "md")}>Download Markdown</button>
        {/* The byte order mark makes spreadsheet apps read the file as UTF-8. */}
        <button onClick={() => save(`\ufeff${toCsv(project)}`, "text/csv", "csv")}>Download CSV</button>
      </div>
    </>
  );
}

export default { id: "prompts", title: "Prompts", order: 50, Component: Prompts } satisfies UiModule;
