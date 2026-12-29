"use client";

import { ArrowRight, Check, Download, Film, RotateCcw, ShieldCheck, X } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useBrands, useProducts } from "@/components/marketing/hooks";
import { MarketingHeader } from "@/components/marketing/shell";
import { SelfHostNote } from "@/components/self-host-note";
import { MediaSlot, type SlotValue } from "@/components/studio/media-slot";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useIsOwner, useIsVisitor } from "@/lib/api";
import { useKeptDraft } from "@/lib/kept-draft";
import { cn } from "@/lib/utils";
import { AdCanvas } from "./ad-canvas";
import {
  CAMPAIGN_CARD_SECONDS, approvedVersions, blankCampaign, campaignClaims, campaignPhoto, campaignVersions, editCampaign, restoreCampaign,
  reviewBlocker, setCampaignLayout, toggleApproval, type Campaign, type CampaignWords, type Version,
} from "./campaign";
import { campaignArchive, campaignClip, checkPhoto } from "./campaign-export";
import { AD_LAYOUTS, sizeFor, type AdLayout } from "./layout";
import { downloadBlob } from "./render";

const labelStyle = "grid min-w-0 gap-1.5 text-[13px] font-medium";
const selectStyle = "h-10 w-full min-w-0 truncate rounded-lg border bg-background px-2 text-base md:text-sm";
const panelStyle = "min-w-0 rounded-2xl border bg-card p-4 sm:p-5";
const draftStart = JSON.stringify(blankCampaign());

function Preview({ version, approved, canApprove, onApprove, onLayout }: {
  version: Version; approved: boolean; canApprove: boolean;
  onApprove: () => void; onLayout: (layout: AdLayout) => void;
}) {
  const { input, hook, ratio, layout, id } = version;
  const { w, h } = sizeFor(ratio);
  return (
    <article className={cn("flex min-w-0 flex-col gap-3 rounded-2xl border p-3", approved ? "border-primary/60 bg-primary/5" : "bg-card")} data-version={id}>
      <div className="flex items-center justify-between gap-1 text-sm">
        <strong>Hook {hook} · {ratio}</strong>
        <span className="text-xs text-muted-foreground tabular-nums">{w} × {h}</span>
      </div>
      <div className="grid flex-1 place-items-center rounded-xl bg-muted/40">
        {input.image ? (
          <AdCanvas input={input} label={`Hook ${hook} at ${ratio}`} className="rounded-lg" />
        ) : (
          <div className="grid w-full place-items-center rounded-lg border border-dashed border-border-strong p-2 text-center text-sm text-muted-foreground" style={{ aspectRatio: w / h }}>
            {ratio === "1:1" ? "Square" : ratio === "4:5" ? "Portrait" : "Vertical"}
          </div>
        )}
      </div>
      <select className={selectStyle} aria-label={`Layout for hook ${hook} at ${ratio}`} value={layout} onChange={(e) => onLayout(e.target.value as AdLayout)}>
        {AD_LAYOUTS.map(({ id, name }) => <option value={id} key={id}>{name}</option>)}
      </select>
      <Button variant={approved ? "default" : "outline"} className="h-10" disabled={!canApprove} aria-label={`Approve hook ${hook} at ${ratio}`} aria-pressed={approved} onClick={onApprove}>
        {approved && <Check/>}{approved ? "Approved" : "Approve"}
      </Button>
    </article>
  );
}

type Output = "images" | "clip";

function CampaignEditor({ brandId }: { brandId?: string }) {
  const products = useProducts(brandId);
  const brands = useBrands();
  const cache = useQueryClient();
  const [c, set] = useState(blankCampaign);
  const [upload, setUpload] = useState<SlotValue | null>(null);
  const [photoState, setPhotoState] = useState({ url: "", success: false });
  const [retryPhoto, setRetryPhoto] = useState(0);
  const [progress, setProgress] = useState({ label: "", value: 0 });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState<Output | null>(null);
  const [clip, setClip] = useState("");
  const [confirmClear, setConfirmClear] = useState(false);
  const controller = useRef<AbortController | null>(null);
  useKeptDraft("fuobe:draft:ad-campaign:" + (brandId || "all"), c, restoreCampaign, set, (d) => JSON.stringify(d) === draftStart);

  useEffect(() => () => controller.current?.abort(), []);
  useEffect(() => {
    if (!c.photo) return;
    const task = new AbortController();
    const finish = (success: boolean) => {
      if (!task.signal.aborted) setPhotoState({ url: c.photo, success });
    };
    void checkPhoto(c.photo, task.signal).then(() => finish(true), () => finish(false));
    return () => task.abort();
  }, [c.photo, retryPhoto]);

  const imageReady = !!c.photo && photoState.url === c.photo && photoState.success;
  const missing = !!c.photo && photoState.url === c.photo && !photoState.success;
  const selected: SlotValue | null = upload ?? (c.photo ? { kind: "image", ref: c.photo, preview: c.photo } : null);
  const claims = campaignClaims(c);
  const blocker = reviewBlocker(c);
  const versions = campaignVersions(c);
  const approved = approvedVersions(c);
  const vertical = approved.filter((v) => v.ratio === "9:16");
  const canApprove = imageReady && c.checked && !blocker;
  const choices = products.data?.filter((item) => item.images.some(campaignPhoto)) ?? [];
  const brand = brands.data?.find((b) => b.id === brandId);

  function change(next: Campaign) {
    if (controller.current) return;
    setError("");
    setRetry(null);
    setConfirmClear(false);
    setProgress({ label: "", value: 0 });
    setClip("");
    set(next);
  }
  function edit(values: CampaignWords) {
    change(editCampaign(c, values));
  }
  function pick(value: SlotValue | null) {
    if (controller.current) return;
    setUpload(value?.uploading ? value : null);
    setPhotoState({ url: "", success: false });
    const photo = value?.ref ?? "";
    edit({ photo: campaignPhoto(photo) ? photo : "" });
    if (value && !value.uploading && !campaignPhoto(photo)) setError("Choose a local product photo in PNG, JPEG, WebP, AVIF or GIF format.");
  }

  async function send(kind: Output) {
    if (controller.current || !canApprove || !approved.length || (kind === "clip" && !vertical.length)) return;
    const control = new AbortController();
    controller.current = control;
    const { signal } = control;
    const update = (label: string, value: number) => { if (!signal.aborted) setProgress({ label, value }); };
    setError("");
    setBusy(true);
    setRetry(null);
    try {
      if (kind === "images") {
        const blob = await campaignArchive(c, { signal, update });
        signal.throwIfAborted();
        downloadBlob(blob, "approved-campaign.zip");
        update("Your download is ready.", 1);
      } else {
        const url = await campaignClip(c, { signal, update });
        signal.throwIfAborted();
        setClip(url);
        void cache.invalidateQueries({ queryKey: ["assets"] });
        update("Clip saved to Library.", 1);
      }
    } catch (e) {
      setProgress({ label: "", value: 0 });
      setError(signal.aborted ? "Export stopped. Your approvals are still here." : e instanceof Error && !/Failed to fetch|NetworkError/i.test(e.message) ? e.message : "The studio did not respond. Check the connection and retry.");
      setRetry(kind);
    } finally {
      controller.current = null;
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto w-full max-w-[1352px] px-4 pt-6 pb-28 sm:px-6" data-campaign>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="font-heading text-[32px]/9 sm:text-[40px]/12">{brand ? brand.name + " campaign" : "Build a campaign"}</h2>
          <p className="mt-2 text-sm text-muted-foreground">Review each size before exporting. Your draft stays in this tab. Nothing is posted.</p>
        </div>
        {confirmClear ? (
          <div className="flex flex-wrap items-center gap-2 text-sm">Clear this draft?
            <Button variant="outline" onClick={() => setConfirmClear(false)}>Cancel</Button>
            <Button onClick={() => change(blankCampaign())}>Clear draft</Button>
          </div>
        ) : <Button variant="outline" disabled={busy || !!upload} onClick={() => setConfirmClear(true)}><RotateCcw/>Start over</Button>}
      </div>
      <div className="grid min-w-0 gap-5 lg:grid-cols-[340px_minmax(0,1fr)] xl:grid-cols-[376px_minmax(0,1fr)]">
        <fieldset disabled={busy} inert={busy} className="min-w-0 space-y-4">
          <section className={cn(panelStyle, "grid gap-4")}>
            <h3 className="text-lg font-semibold">1. Product and copy</h3>
            {!!choices.length && (
              <label className={labelStyle}>Saved product
                <select disabled={!!upload} className={selectStyle} value="" onChange={(event) => {
                  const product = choices.find((p) => p.id === event.target.value);
                  if (!product) return;
                  const accent = brands.data?.find((b) => b.id === product.brandId)?.colors.find((v) => /^#[0-9a-f]{6}$/i.test(v));
                  edit({ photo: product.images.find(campaignPhoto)!, product: product.name.slice(0, 48), ...(accent ? { accent } : {}) });
                }}>
                  <option value="" disabled>Use a saved photo and name</option>
                  {choices.map((product) => <option value={product.id} key={product.id}>{product.name}</option>)}
                </select>
              </label>
            )}
            <div className="flex items-center gap-4">
              <MediaSlot required label="Product photo" kind="image" size="lg" value={selected} onChange={pick} slotKey="campaign-image" />
              <div className="text-sm">
                {missing ? <><span role="alert">This photo is unavailable.</span> <button type="button" onClick={() => setRetryPhoto((n) => n + 1)} className="underline">Retry photo</button></> :
                  imageReady ? "Photo ready" : upload ? "Preparing the photo" : c.photo ? "Checking your photo" : "Upload or pick from Library"}
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">Keep the product near the centre for a clean crop.</p>
              </div>
            </div>
            <div className="grid grid-cols-[1fr_54px] gap-3">
              <label className={labelStyle}>Product name<Input className="h-10" maxLength={48} value={c.product} onChange={(e) => edit({ product: e.target.value })} placeholder="Tide lamp" /></label>
              <label className={labelStyle}>Colour<input type="color" className="h-10 w-full cursor-pointer rounded-lg border bg-background p-1" value={c.accent} onChange={(e) => edit({ accent: e.target.value })} /></label>
            </div>
            <label className={labelStyle}>Hook A<Input className="h-10" value={c.A} onChange={(e) => edit({ A: e.target.value })} placeholder="A warm welcome home" maxLength={64} /></label>
            <label className={labelStyle}>Hook B (optional)<Input className="h-10" value={c.B} onChange={(e) => edit({ B: e.target.value })} placeholder="Give the same product another angle" maxLength={64} /></label>
            <label className={labelStyle}>Details<Textarea value={c.body} onChange={(e) => edit({ body: e.target.value })} maxLength={110} placeholder="Add one useful detail or offer" /></label>
            <label className={labelStyle}>Call to action<Input className="h-10" value={c.cta} onChange={(e) => edit({ cta: e.target.value })} maxLength={24} placeholder="See the finish" /></label>
          </section>
          <section className={cn(panelStyle, "grid gap-3")}>
            <h3 className="flex items-center gap-2 text-lg font-semibold"><ShieldCheck className="size-5"/>2. Review claims</h3>
            <p className="text-sm leading-relaxed text-muted-foreground">Check offers, dates, numbers and rights to the photo. Word hints can miss claims.</p>
            {!!claims.length && <p className="rounded-xl bg-muted p-3 text-sm break-words">Check the wording around <strong>{claims.join(", ")}</strong></p>}
            <label className={labelStyle}>Private review note{!claims.length && " (optional)"}
              <Textarea value={c.notes} maxLength={480} onChange={(e) => edit({ notes: e.target.value })} placeholder="What supports this wording?" />
            </label>
            <label className="flex items-start gap-3 text-sm leading-5">
              <input type="checkbox" disabled={!!blocker || !imageReady} className="size-5 shrink-0 accent-primary" checked={c.checked} onChange={(e) => change({ ...c, checked: e.target.checked, approved: [] })}/>
              I checked the claims and have permission to use this photo.
            </label>
            {blocker && <p className="text-xs text-muted-foreground">{blocker}</p>}
          </section>
        </fieldset>
        <div className="min-w-0">
          <fieldset disabled={busy} className="min-w-0">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-lg font-semibold">3. Review each size</h3>
              <span className="rounded-full bg-muted px-3 py-1 text-sm tabular-nums" role="status">{approved.length} of {versions.length} approved</span>
            </div>
            <p className="mb-4 text-sm text-muted-foreground">Check the crop and wording. A layout change reopens that size. Editing copy or colour clears all approvals.</p>
            <div className="grid gap-3 sm:grid-cols-3">
              {versions.map((v) => <Preview key={v.id} version={v} approved={c.approved.includes(v.id)} canApprove={canApprove}
                onApprove={() => change(toggleApproval(c, v.id))} onLayout={(layout) => change(setCampaignLayout(c, v.id, layout))}/>)}
            </div>
          </fieldset>
          <section className={cn(panelStyle, "mt-5 space-y-3")}>
            <h3 className="text-lg font-semibold">4. Export approved versions</h3>
            <p className="text-sm text-muted-foreground">The ZIP contains full-size PNGs and a list of approved versions. Your private note stays here.</p>
            <div className="flex flex-wrap gap-2">
              <Button className="h-11" disabled={busy || !canApprove || !approved.length} onClick={() => void send("images")}><Download/>Download ZIP</Button>
              <Button className="h-11" variant="outline" disabled={busy || !canApprove || !vertical.length} onClick={() => void send("clip")}><Film/>Save vertical clip</Button>
            </div>
            <p className="text-xs leading-relaxed text-muted-foreground">Each approved 9:16 card plays for {CAMPAIGN_CARD_SECONDS} seconds. Save the silent clip to Library before opening it in Shorts.</p>
            {busy && <div className="flex items-center gap-3">
              <progress className="min-w-0 flex-1 accent-primary" max={1} value={progress.value} aria-label="Export progress"/>
              <Button variant="outline" onClick={() => controller.current?.abort()}><X/>Stop</Button>
            </div>}
            {progress.label && <p role="status" className="text-sm">{progress.label}</p>}
            {error && <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-destructive/40 p-3 text-sm">
              {error}{retry && <Button variant="outline" disabled={!canApprove || busy} onClick={() => void send(retry)}>Retry export</Button>}
            </div>}
            {!!clip && <div className="flex flex-wrap items-center gap-4">
              <video controls playsInline src={clip} className="aspect-[9/16] w-36 rounded-xl" aria-label="Approved clip"/>
              <div className="grid gap-2">
                <Button asChild><Link prefetch={false} href={"/shorts?video=" + encodeURIComponent(clip)}>Open in Shorts<ArrowRight/></Link></Button>
                <Button variant="outline" asChild><a href={clip} download>Download clip</a></Button>
              </div>
            </div>}
          </section>
        </div>
      </div>
    </div>
  );
}

function CampaignParams() {
  const query = useSearchParams();
  const value = query.get("brand") ?? "";
  const brandId = /^[a-zA-Z0-9_-]{1,100}$/.test(value) ? value : undefined;
  return <CampaignEditor brandId={brandId} key={brandId ?? "all"} />;
}

export function CampaignStudio() {
  const owner = useIsOwner();
  const visitor = useIsVisitor();
  const loading = <p role="status" className="p-6 text-muted-foreground">Opening your campaign…</p>;
  return (
    <div className="min-h-content min-w-0">
      <MarketingHeader title="Campaign" active="campaign"/>
      {owner ? <Suspense fallback={loading}><CampaignParams/></Suspense> :
        visitor ? <SelfHostNote className="mx-auto mt-8 max-w-lg p-4">Campaigns use the studio owner’s private Library.</SelfHostNote> : loading}
    </div>
  );
}
