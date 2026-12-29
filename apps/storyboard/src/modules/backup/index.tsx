import { useState } from "react";
import { download, fileName } from "../../core/assets.ts";
import { updateProject, useProject } from "../../core/store.ts";
import type { UiModule } from "../../modules.ts";
import { exportBundle, importBundle } from "./bundle.ts";

function Backup() {
  const project = useProject();
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const work = async (task: () => Promise<string>) => {
    setBusy(true);
    setStatus("Working...");
    try {
      setStatus(await task());
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Something went wrong");
    }
    setBusy(false);
  };
  const save = () =>
    work(async () => {
      const { file, missing } = await exportBundle(project);
      download(file, fileName(project.title, "openhiggsfield.json"));
      return missing ? `Saved, but ${missing} media file(s) were not found in this browser.` : "Project file saved.";
    });
  const open = (file: File) =>
    work(async () => {
      const loaded = await importBundle(await file.text());
      if (!confirm(`Replace "${project.title}" with "${loaded.title}"? Save a project file first if you want to keep it.`)) return "Nothing changed.";
      updateProject(() => loaded);
      return `Opened ${loaded.title}.`;
    });
  return (
    <>
      <h2>Project file</h2>
      <p className="muted">Save the storyboard with its images and clips to one file, to back it up or move it to another computer.</p>
      <div className="row">
        <button disabled={busy} onClick={() => void save()}>Save project file</button>
        <label>Open project file<input type="file" accept=".json,application/json" disabled={busy} onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ""; if (file) void open(file); }} /></label>
      </div>
      <p role="status">{status}</p>
    </>
  );
}

export default { id: "backup", title: "Project file", order: 90, Component: Backup } satisfies UiModule;
