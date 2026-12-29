"use client";

import { useEffect, useMemo, useState } from "react";
import { measureText } from "@/components/ads/render";
import { drawDisplayList } from "@/components/motion/draw";
import { fontsReady } from "@/components/motion/fonts";
import { loadMotionInputs } from "@/components/motion/inputs";
import { drawFrame, renderClip } from "@/components/motion/render";
import { TEMPLATES } from "@/lib/catalog/marketing";
import type { Recipe } from "@/lib/motion/recipe";
import { loadScene, sceneFamilies } from "@/lib/motion/registry";
import { SHOWCASES, showcaseRecipe } from "@/lib/motion/showcase";
import { exportSize } from "@/lib/motion/sizes";

/** Every code-drawn template with its showcase recipe (at its own length). */
function showcases(): { id: string; name: string; recipe: Recipe; poster?: string }[] {
  return TEMPLATES.filter((t) => t.render === "code" && t.scene).flatMap((t) => {
    const r = showcaseRecipe(t.id, t.scene!, t.lengths?.default ?? t.duration ?? 5, { cover: true });
    const poster = SHOWCASES[t.id]?.poster;
    return r ? [{ id: t.id, name: t.name, recipe: r, ...(poster && { poster }) }] : [];
  });
}

const b64 = async (b: Blob) => {
  const buf = new Uint8Array(await b.arrayBuffer());
  let s = "";
  for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  return btoa(s);
};

async function prepare(recipe: Recipe) {
  const inputs = await loadMotionInputs({ logo: recipe.brand.logo, product: recipe.media?.product });
  await fontsReady([recipe.brand.fonts.heading, recipe.brand.fonts.body, ...sceneFamilies(recipe.scene)], { strict: true, text: Object.values(recipe.fields).join(" ") + recipe.brand.name });
  const scene = await loadScene(recipe.scene);
  return { inputs, scene };
}

declare global {
  interface Window {
    __kinetic?: {
      showcases: typeof showcases;
      render(recipe: Recipe): Promise<{ ms: number; frames: number; w: number; h: number; type: string; clip: string; poster: string }>;
      frames(recipe: Recipe, times: number[], blur?: boolean): Promise<{ out: string[]; rest: number; overflow: string[]; events: [string, number, number][] }>;
      centring?(recipe: Recipe, widths: number[], fields: string[]): Promise<{ width: number; field: string; ink: number; frame: number }[]>;
    };
  }
}

export function KineticCovers() {
  const [ready, setReady] = useState(false);
  const items = useMemo(() => showcases(), []);
  const [selected, setSelected] = useState("");
  const [query, setQuery] = useState("");
  const filtered = items.filter(item => [item.id, item.name].join(" ").toLowerCase().includes(query.trim().toLowerCase()));
  const active = filtered.find(item => item.id === selected) ?? filtered[0];
  useEffect(() => {
    window.__kinetic = {
      showcases,
      async render(recipe) {
        const { inputs, scene } = await prepare(recipe);
        const t0 = performance.now();
        const r = await renderClip(scene, recipe, { ...inputs, measure: measureText, formats: ["mp4"] });
        return { ms: performance.now() - t0, frames: r.frames, w: r.width, h: r.height, type: r.type, clip: await b64(r.blob), poster: await b64(r.poster) };
      },
      async frames(recipe, times, blur = true) {
        const { inputs, scene } = await prepare(recipe);
        const plan = scene.plan({ recipe, measure: measureText, logo: inputs.logo, images: inputs.images, outlines: inputs.outlines });
        const { w, h } = exportSize(recipe.size);
        const target = new OffscreenCanvas(w, h);
        const scratch = new OffscreenCanvas(w, h);
        const out: string[] = [];
        for (const t of times) {
          if (blur) drawFrame(plan, t, target, scratch, inputs.sources, { fps: recipe.fps, samples: recipe.export.blurSamples, shutter: recipe.export.shutter, duration: recipe.duration });
          else drawDisplayList(target.getContext("2d", { alpha: false })!, plan.evaluate(t), inputs.sources);
          out.push(await b64(await target.convertToBlob({ type: "image/png" })));
        }
        return { out, rest: plan.rest, overflow: plan.overflow, events: plan.timeline.events.map((e) => [e.id, +e.start.toFixed(3), +e.dur.toFixed(3)] as [string, number, number]) };
      },
    };
    /**
     * Where each named field's ink is drawn on the rest frame, at each pixel width: the field alone on a clear canvas,
     * its painted columns' middle against the frame's (the browser check for text measured in one face and drawn in
     * another).
     */
    window.__kinetic!.centring = async (recipe, widths, fields) => {
      const { inputs, scene } = await prepare(recipe);
      const plan = scene.plan({ recipe, measure: measureText, logo: inputs.logo, images: inputs.images, outlines: inputs.outlines });
      const list = plan.evaluate(plan.rest);
      const out: { width: number; field: string; ink: number; frame: number }[] = [];
      const texts = (nodes: typeof list.nodes): typeof list.nodes => nodes.flatMap((n) => (n.type === "group" ? texts(n.children) : n.type === "text" && !n.decor ? [n] : []));
      for (const width of widths) {
        const height = Math.round((width * list.h) / list.w);
        for (const field of fields) {
          const nodes = texts(list.nodes).filter((n) => n.type === "text" && n.field === field);
          if (!nodes.length) continue;
          const c = new OffscreenCanvas(width, height);
          const ctx = c.getContext("2d")!;
          drawDisplayList(ctx, { ...list, background: "rgba(0,0,0,0)", nodes, finish: undefined }, inputs.sources);
          const px = ctx.getImageData(0, 0, width, height).data;
          let lo = width;
          let hi = -1;
          for (let x = 0; x < width; x++) {
            for (let y = 0; y < height; y++) {
              if (px[(y * width + x) * 4 + 3] > 40) {
                lo = Math.min(lo, x);
                hi = Math.max(hi, x);
                break;
              }
            }
          }
          if (hi >= lo) out.push({ width, field, ink: (lo + hi + 1) / 2, frame: width / 2 });
        }
      }
      return out;
    };
    // Ready once the hooks are on window (a microtask later, not inside the effect itself).
    queueMicrotask(() => {
      const params = new URLSearchParams(location.hash.slice(1));
      setSelected(params.get("cover") ?? "");
      setQuery(params.get("q")?.slice(0, 80) ?? "");
      setReady(true);
    });
  }, []);
  useEffect(() => {
    if (!ready) return;
    const params = new URLSearchParams();
    if (query) params.set("q", query);
    if (active) params.set("cover", active.id);
    history.replaceState(history.state, "", "#" + params);
  }, [active, query, ready]);
  return (
    <main className="mx-auto w-full max-w-[1080px] px-4 py-6 text-sm sm:p-8">
      <h1 className="font-heading text-[32px]">Kinetic covers</h1>
      <p className="text-muted-foreground" data-kinetic-ready={ready || undefined}>{ready ? `${items.length} templates ready` : "Loading…"}</p>
      <div className="mt-6 grid items-start gap-5 md:grid-cols-[310px_minmax(0,1fr)]">
        <div className="min-w-0 space-y-3">
          <input type="search" placeholder="Search templates" aria-label="Search templates" value={query} maxLength={80}
            onChange={e => setQuery(e.target.value)} className="h-11 w-full rounded-xl border bg-card px-3" />
          <ul aria-label="Templates" className="max-h-[26svh] overflow-auto rounded-xl border md:max-h-[68svh]">
            {filtered.map(item => (
              <li key={item.id}>
                <button type="button" onClick={() => setSelected(item.id)} aria-pressed={item === active}
                  className="flex min-h-11 w-full items-center justify-between gap-2 px-3 text-left hover:bg-muted aria-pressed:bg-brand-faint aria-pressed:text-brand-text">
                  <span>{item.name}</span><span className="font-mono text-xs">{item.recipe.duration}s</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
        {active ? <FrameView key={active.id} item={active} ready={ready} /> : (
          <div className="space-y-4 rounded-2xl border p-6 text-center">
            <p>No matching templates.</p>
            <button type="button" className="font-medium text-brand-text underline" onClick={() => setQuery("")}>Clear search</button>
          </div>
        )}
      </div>
    </main>
  );
}

function FrameView({ item, ready }: { item: ReturnType<typeof showcases>[number]; ready: boolean }) {
  const [time, setTime] = useState(Math.round(item.recipe.duration * 5) / 10);
  const [frame, setFrame] = useState<{ png: string; overflow: string[] }>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [bundled, setBundled] = useState(true);
  const size = exportSize(item.recipe.size);
  const preview = async () => {
    if (!window.__kinetic || busy) return;
    setBusy(true);
    setError(false);
    try {
      const recipe = bundled ? {
        ...item.recipe,
        brand: { ...item.recipe.brand, fonts: { heading: "Kinetic Inter Tight", body: "Kinetic Geist" } },
      } : item.recipe;
      const result = await window.__kinetic.frames(recipe, [time], false);
      setFrame({ png: result.out[0], overflow: result.overflow });
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="min-w-0 space-y-4 rounded-2xl border bg-card p-4 sm:p-6">
      <div>
        <h2 className="font-heading text-[24px]">{item.name}</h2>
        <p className="text-muted-foreground">{size.w} × {size.h} · {item.recipe.fps} fps · {item.recipe.duration} s</p>
      </div>
      <div className="mx-auto grid max-h-[32svh] place-items-center overflow-hidden rounded-lg bg-muted text-center md:max-h-[46svh]" style={{ aspectRatio: size.w / size.h }}>
        {frame ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img className="h-full min-h-0 w-full object-contain" alt={item.name + " frame"} src={"data:image/png;base64," + frame.png} />
        ) : <p className="text-muted-foreground">{busy ? "Rendering…" : "Choose a time to preview the cover."}</p>}
      </div>
      <label className="flex items-center gap-4">
        <span className="shrink-0">Time</span>
        <input type="range" min={0} max={item.recipe.duration} step="0.1" value={time} disabled={busy} aria-label="Time"
          onChange={e => { setTime(Number(e.target.value)); setFrame(undefined); }} className="min-w-0 flex-1 accent-primary" />
        <span className="w-14 text-right font-mono">{time.toFixed(1)} s</span>
      </label>
      <label className="flex items-center gap-2">
        <input type="checkbox" checked={bundled} disabled={busy} onChange={e => { setBundled(e.target.checked); setFrame(undefined); setError(false); }} />
        Preview with bundled fonts
      </label>
      {error && <p role="alert">Couldn’t render the frame. Check that this template’s fonts and pictures are available, then try again.</p>}
      {frame && <p role="status">{frame.overflow.length ? "Text outside the frame in " + frame.overflow.join(", ") : "All text fits the frame."}</p>}
      <button type="button" className="h-11 rounded-full bg-primary px-5 font-medium text-primary-foreground disabled:opacity-50"
        disabled={!ready || busy} onClick={() => void preview()}>{busy ? "Rendering…" : error ? "Try again" : "Preview frame"}</button>
    </section>
  );
}
