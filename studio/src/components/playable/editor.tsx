"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Download, RotateCcw, Save, Upload } from "lucide-react";
import { useStorageClaimed } from "@/components/storage-claim";
import { imageSize } from "@/lib/image-size";
import { defaultGame, gameDocument, palettes, projectError, projectLabel, readGame, startGame, type ExportTarget, type Playable } from "@/lib/av/playable";
import css from "./playable.module.css";

const memory = "fuobe.studioMemory.playable.v1";
type Version = { project: Playable; time: number };

function recover() {
  const linked = startGame(new URLSearchParams(location.search));
  const history: Version[] = [];
  let draft: Playable | undefined;
  let warning = "";
  try {
    const stored = JSON.parse(localStorage.getItem(memory) || "null");
    if (stored) {
      draft = readGame(JSON.stringify(stored.draft));
      for (const version of stored.history.slice(0, 6)) {
        if (Number.isSafeInteger(version.time)) history.push({ project: readGame(JSON.stringify(version.project)), time: version.time });
      }
    }
  } catch { warning = "Could not read all saved versions. Download your project to keep a copy."; }
  if (linked && draft && JSON.stringify(draft) !== JSON.stringify(linked)) history.unshift({ project: draft, time: Date.now() });
  return { draft: linked || draft || defaultGame(), history: history.slice(0, 6), warning };
}

async function preparePicture(file: File) {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 20_000_000) throw new Error();
  const size = imageSize(new Uint8Array(await file.slice(0, 512 * 1024).arrayBuffer()));
  if (!size || size.width * size.height > 40_000_000) throw new Error();
  const image = await createImageBitmap(file);
  try {
    const canvas = Object.assign(document.createElement("canvas"), { width: 320, height: 320 });
    const context = canvas.getContext("2d");
    if (!context) throw new Error();
    context.imageSmoothingQuality = "high";
    const shortest = Math.min(image.width, image.height);
    context.drawImage(image, (image.width - shortest) / 2, (image.height - shortest) / 2, shortest, shortest, 0, 0, 320, 320);
    return canvas.toDataURL("image/jpeg", 0.89);
  } finally { image.close(); }
}

function save(bytes: BlobPart, type: string, name: string) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([bytes], { type }));
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 15000);
}

export function PlayableStudio() {
  const claimed = useStorageClaimed();
  return claimed ? <Editor /> : <p className={css.loading} role="status">Opening the project on this device…</p>;
}

function Editor() {
  const [project, setProject] = useState(recover);
  const { draft, history, warning } = project;
  const [target, setTarget] = useState<ExportTarget>("browser");
  const [storageError, setStorageError] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [restart, setRestart] = useState(0);
  const photo = useRef<HTMLInputElement>(null);
  const editable = useRef<HTMLInputElement>(null);
  const validation = projectError(draft, target);
  const preview = gameDocument(draft, "preview");
  const html = validation ? "" : gameDocument(draft, target);
  const bytes = new TextEncoder().encode(html).length;
  const label = projectLabel(draft);
  useEffect(() => {
    if (startGame(new URLSearchParams(location.search))) window.history.replaceState(null, "", "/playable");
  }, []);
  useEffect(() => {
    try {
      localStorage.setItem(memory, JSON.stringify({ draft, history }));
      // eslint-disable-next-line react-hooks/set-state-in-effect -- storage availability is only known after the write
      setStorageError(false);
    } catch { setStorageError(true); }
  }, [draft, history]);
  const update = (change: Partial<Playable>) => {
    setError("");
    setProject(prev => ({ ...prev, draft: { ...prev.draft, ...change } }));
  };
  const keep = (replacement?: Playable) => {
    setProject(prev => ({
      draft: replacement || prev.draft,
      warning: "",
      history: [{ project: prev.draft, time: Date.now() }, ...prev.history].slice(0, 6),
    }));
    setError("");
  };
  const importFile = async (file: File, picture: boolean) => {
    setBusy(true);
    try {
      if (picture) update({ picture: await preparePicture(file) });
      else {
        if (file.size > 280000) throw new Error();
        keep(readGame(await file.text()));
      }
    } catch {
      setError(picture ? "Choose a readable PNG, WebP or JPEG up to 20 MB and 40 megapixels." : "Choose a project downloaded from this editor. Your current game is unchanged.");
    } finally { setBusy(false); }
  };
  const downloadPackage = async () => {
    if (!html) return;
    setBusy(true);
    try {
      const { strToU8, zipSync, unzipSync } = await import("fflate");
      const bundle = zipSync({ "index.html": strToU8(html) });
      const files = unzipSync(bundle);
      if (Object.keys(files).length !== 1 || new TextDecoder().decode(files["index.html"]) !== html) throw new Error();
      save(new Uint8Array(bundle), "application/zip", label + ".zip");
    } catch { setError("Could not make a package. Try saving the HTML file instead."); }
    finally { setBusy(false); }
  };
  return <div role="main" className={css.workspace}>
    <div className={css.top}><h1>Game editor</h1>
      <span role="status">{storageError ? "Download a copy to keep this game" : "Saved on this device"}</span>
      <button disabled={busy || !draft.title.trim()} onClick={() => keep()}><Save size={15}/> Save version</button>
    </div>
    <section className={css.view} aria-label="Interactive preview">
      <iframe key={restart} title="Game preview" sandbox="allow-scripts" referrerPolicy="no-referrer" srcDoc={preview}/>
      <div className={css.row}><button onClick={() => setRestart(n => n + 1)}><RotateCcw size={15}/> Restart</button>
        <small>Links stay off in preview.</small></div>
    </section>
    <section className={css.controls} aria-label="Game design">
      <h2>Design</h2>
      <fieldset disabled={busy}>
        <label>Game name<input value={draft.title} maxLength={64} onChange={e => update({ title: e.target.value })}/></label>
        <label>How to play<select value={draft.game} onChange={e => update({ game: e.target.value as Playable["game"] })}>
          <option value="pairs">Match the pairs</option><option value="catch">Catch the target</option>
        </select></label>
        <label>Time limit<select value={draft.duration} onChange={e => update({ duration: Number(e.target.value) as Playable["duration"] })}>
          {[20, 30, 60].map(n => <option key={n} value={n}>{n} seconds</option>)}
        </select></label>
        <label>Colours<select value={draft.palette} onChange={e => update({ palette: e.target.value as Playable["palette"] })}>
          {Object.keys(palettes).map(key => <option key={key}>{key}</option>)}
        </select></label>
        <input hidden type="file" aria-label="Picture" ref={photo} accept="image/jpeg,image/png,image/webp" onChange={event => {
          const file = event.target.files?.[0]; event.target.value = ""; if (file) void importFile(file, true);
        }}/>
        <div className={css.row}>
          <button onClick={() => photo.current?.click()}><Upload size={15}/> {draft.picture ? "Change picture" : "Add picture"}</button>
          {draft.picture && <button onClick={() => update({ picture: "" })}>Remove</button>}
        </div>
        <small>A square crop appears on the opening screen and the matching cards. The image stays on this device.</small>
      </fieldset>
      <h2>Versions</h2>
      {history.length ? <ol>{history.map((v, index) =>
        <li key={v.time + "-" + index}><span>{v.project.title || "Untitled"}<small>{new Date(v.time).toLocaleString()}</small></span>
          <button disabled={busy} onClick={() => keep(v.project)}>Restore</button></li>)}</ol> :
        <small>Keep up to six versions on this device. Your current game is saved before you restore an earlier one.</small>}
      <div className={css.row}>
        <button disabled={busy} onClick={() => keep(defaultGame())}>New game</button>
        <Link href="/games-intro">Examples</Link>
      </div>
    </section>
    <section className={css.outputs} aria-label="Export game">
      <h2>Take it with you</h2>
      <p>Play offline or send someone a copy. The game runs on its own in a browser.</p>
      <label>Destination after play <small>Optional</small>
        <input type="url" value={draft.destination} placeholder="https://" maxLength={1000} onChange={event => update({ destination: event.target.value })}/>
      </label>
      {draft.destination && <label>Button label<input value={draft.end} maxLength={32} onChange={event => update({ end: event.target.value })}/></label>}
      <details>
        <summary>Advanced export</summary>
        <label>Player<select value={target} onChange={event => setTarget(event.target.value as ExportTarget)}>
          <option value="browser">Web browser</option><option value="host">MRAID host</option>
        </select></label>
        {target === "host" && <small>The destination button needs a player that supplies mraid.open. Check its package limits before distribution.</small>}
      </details>
      {validation ? <p role="alert">{validation}</p> : <small>{bytes.toLocaleString()} bytes · Self-contained HTML</small>}
      <button className={css.primary} disabled={busy || !!validation} onClick={() => save(html, "text/html;charset=utf-8", label + ".html")}><Download size={16}/> Save HTML</button>
      <button disabled={busy || !!validation} onClick={downloadPackage}>Save ZIP</button>
      <h2>Editable project</h2>
      <p>Take your settings and picture to another device. Open a project here to make changes.</p>
      <button disabled={busy} onClick={() => save(JSON.stringify(draft), "application/json", label + ".json")}>Save project</button>
      <button disabled={busy} onClick={() => editable.current?.click()}>Open project</button>
      <input hidden type="file" aria-label="Project file" ref={editable} accept=".json" onChange={event => {
        const file = event.target.files?.[0]; event.target.value = ""; if (file) void importFile(file, false);
      }}/>
      {(error || warning) && <p role="alert">{error || warning}</p>}
    </section>
  </div>;
}
