"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { ArrowDown, Download, Upload } from "lucide-react";
import { Scene } from "@/components/launch/art";
import { blocks, canUseVideo, checkFile, HOSTS, type Host, type Block, scriptFor } from "./package";
import s from "./plugin-entry.module.css";

const widths: Record<Host, [number, number]> = {
  "plugins/after-effects": [642, 245],
  "plugins/blender": [562, 214],
  "plugins/davinci": [703, 268],
  "plugins/figma": [562, 214],
  "plugins/minecraft": [842, 358],
  "plugins/photoshop": [568, 216],
  "plugins/premiere-pro": [615, 234],
};

function Hosts({ page }: { page: Host }) {
  const bar = useRef<HTMLElement>(null);
  useEffect(() => {
    const rail = bar.current;
    const active = rail?.querySelector<HTMLElement>("[aria-current]");
    if (rail && active) rail.scrollLeft = active.offsetLeft - (rail.clientWidth - active.offsetWidth) / 2;
  }, [page]);
  return <nav ref={bar} className={s.hosts} aria-label="Creative apps">
    {(Object.keys(HOSTS) as Host[]).map((p) => <Link key={p} href={"/" + p} aria-current={page === p ? "page" : undefined}>{HOSTS[p][0]}</Link>)}
  </nav>;
}

export function PluginEntry({ page }: { page: Host }) {
  const [host, instructions] = HOSTS[page];
  const [wide, small] = widths[page];
  const video = canUseVideo(page);
  const texture = page === "plugins/minecraft";
  const [block, setBlock] = useState<Block>("white_wool");
  const [file, setFile] = useState<File>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const panel = useRef<HTMLElement>(null);
  const script = scriptFor(page, file?.type === "video/mp4");
  const [download, setDownload] = useState("");
  useEffect(() => () => { if (download) URL.revokeObjectURL(download); }, [download]);

  function reset() {
    setFile(undefined);
    setError("");
    setDownload("");
    if (input.current) input.current.value = "";
  }

  function select(file: File | undefined) {
    if (!file || busy) return;
    reset();
    try {
      checkFile(page, file);
      setFile(file);
    } catch (e) { setError(e instanceof Error ? e.message : "Choose another file."); }
    panel.current?.focus();
  }

  async function prepare() {
    if (!file || busy) return;
    setBusy(true);
    setError("");
    try {
      const { transfer } = await import("./transfer");
      const ready = await transfer(page, file, block);
      if (panel.current) setDownload(URL.createObjectURL(ready));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Try a smaller file.");
    } finally { setBusy(false); }
  }

  const choose = <button className={s.choose} type="button" disabled={busy} onClick={() => input.current?.click()}><Upload size={16} /> Choose file</button>;
  return <div className={s.main} data-blocks={texture || undefined}>
    <section className={s.hero}>
      <h1 style={{ "--wide": wide + "px", "--small": small + "px" } as CSSProperties}>
        {texture ? <>Minecraft<br />texture maker</> : <>Studio files for<br />{host}</>}
      </h1>
      <div className={s.ctas}>{choose}{texture && <a href="#prepare">How it works</a>}</div>
      {!texture && <Hosts page={page} />}
      <div className={s.art} aria-hidden="true">
        <Scene mode={texture ? "image" : video ? "video" : "edit"} tag="bridge" />
        {!texture && <div className={s.strip}>
          <span>{video ? "PNG · MP4" : "PNG"}</span>
          <span>{host}</span>
        </div>}
      </div>
      {!texture && <a className={s.guide} href="#prepare">Prepare files <ArrowDown size={15} /></a>}
    </section>
    <section className={s.prepare} ref={panel} id="prepare" tabIndex={-1}>
      <h2>{texture ? "Make a wool block" : "Open your work in " + host}</h2>
      <p>{texture ? "A 64 × 64 center crop replaces one wool texture. Transparent areas become white." :
        "Start with a file from your computer or download one from your studio Library."} Everything stays in your browser.</p>
      <div className={s.form}>
        <input type="file" hidden ref={input} aria-label="Source media" accept={video ? "image/png,video/mp4" : "image/png"}
          onChange={(e) => select(e.target.files?.[0])} disabled={busy} />
        <p>PNG up to 12 MB{video && " or MP4 up to 80 MB"}</p>
        {texture && <label>Replace block
          <select value={block} disabled={busy} onChange={(e) => {
            setBlock(e.target.value as Block);
            setDownload("");
          }}>
            {blocks.map((b) => <option value={b} key={b}>{b.replace("_", " ")}</option>)}
          </select>
        </label>}
        {file && <p>{file.name}</p>}
        {error && <p role="alert">{error}</p>}
        <div className={s.ctas}>
          {!file ? choose : <button type="button" onClick={reset} disabled={busy}>Remove file</button>}
          {download ?
            <a href={download} download={"studio-" + page.split("/")[1] + ".zip"}><Download size={16} /> Save ZIP</a> :
            <button type="button" disabled={!file || busy} onClick={() => void prepare()}>{busy ? "Preparing…" : "Prepare ZIP"}</button>}
        </div>
      </div>
      <h3>Using the download</h3>
      {!texture && <p>Extract the ZIP into a new folder. Keep the files together. {script && "Read the script before running it yourself."}</p>}
      <p>{instructions.replace("white wool", block.replace("_", " "))}</p>
      {script && <details><summary>Inspect {script.name}</summary><pre>{script.code}</pre></details>}
      <p>Independent file exchange. Requires your own copy of {host}. {script && "Application versions and scripting support vary. You can always import the media file directly."}</p>
      <div className={s.ctas}>
        <Link href="/library">Open Library</Link>
        <Link href={video ? "/editor" : "/layers"}>{video ? "Edit a clip" : "Draw an image"}</Link>
        <Link href="/studio-api">Explore the API</Link>
      </div>
      {texture && <Hosts page={page} />}
    </section>
  </div>;
}
