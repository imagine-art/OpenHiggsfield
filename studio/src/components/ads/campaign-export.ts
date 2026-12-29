"use client";

import { postFile } from "@/lib/upload";
import { CAMPAIGN_CARD_SECONDS, approvedVersions, campaignPhoto, exportList, type Campaign, type Version } from "./campaign";
import { planAd } from "./layout";
import { ensureFont, exportPng, loadImage, measureText, renderAd } from "./render";
import { zipFiles } from "./zip";

export type CampaignTask = { signal: AbortSignal; update: (label: string, progress: number) => void };

export async function checkPhoto(url: string, signal: AbortSignal) {
  const missing = "The product photo is unavailable. Choose another picture or retry.";
  if (!campaignPhoto(url)) throw new Error(missing);
  // A decoded image can outlive the file in Library. Refuse to deliver an old or blank visual.
  const response = await fetch(url, { method: "HEAD", cache: "no-store", signal, redirect: "error" });
  if (!response.ok || !response.headers.get("content-type")?.startsWith("image/")) throw new Error(missing);
  const image = await loadImage(url);
  signal.throwIfAborted();
  if (!image.naturalWidth || !image.naturalHeight) throw new Error(missing);
  return image;
}

async function preflight(c: Campaign, versions: Version[], task: CampaignTask) {
  if (!versions.length) throw new Error("Review and approve a version first.");
  task.update("Checking the product photo", 0.02);
  const image = await checkPhoto(c.photo, task.signal);
  const { theme } = versions[0].input;
  await Promise.all([ensureFont(theme.heading), ensureFont(theme.body)]);
  for (const v of versions) {
    task.signal.throwIfAborted();
    const { ratio, layout, content } = v.input;
    const plan = planAd({ ratio, layout, content, theme, measure: measureText, image: { w: image.naturalWidth, h: image.naturalHeight } });
    // Some Ads layouts condense long text. A condensed claim might say something else.
    const printed = [plan.headline, plan.body, plan.cta?.text, plan.brand].flatMap((part) => part?.lines ?? []);
    if ((content.body && !plan.body) || printed.some((line) => line.endsWith("…") && !Object.values(content).some((s) => s?.includes(line)))) {
      throw new Error(`Shorten the words in hook ${v.hook}, ${ratio}, or choose another layout. Some text does not fit.`);
    }
  }
}

export async function campaignArchive(c: Campaign, task: CampaignTask) {
  const approved = approvedVersions(c);
  await preflight(c, approved, task);
  const list = exportList(c);
  const files = [];
  for (const [i, { input }] of approved.entries()) {
    task.signal.throwIfAborted();
    task.update(`Drawing ${i + 1} of ${approved.length}`, 0.1 + 0.8 * i / approved.length);
    const png = await exportPng(input);
    const data = new Uint8Array(await png.arrayBuffer());
    files.push({ name: list[i].file, data });
  }
  task.signal.throwIfAborted();
  task.update("Bundling approved images", 0.95);
  files.push({ name: "review.json", data: new TextEncoder().encode(JSON.stringify(list, null, 2)) });
  return new Blob([zipFiles(files) as BlobPart], { type: "application/zip" });
}

/** A silent cut of the reviewed vertical cards. Each approved image stays uncropped throughout its segment. */
export async function campaignClip(c: Campaign, task: CampaignTask) {
  const versions = approvedVersions(c).filter((v) => v.ratio === "9:16");
  await preflight(c, versions, task);
  const { avcCodec, encodeMp4, encodeVp8, vp8Supported } = await import("@/components/cinema/video-encode");
  const { signal, update } = task;
  const width = 720, height = 1280, fps = 24, perCard = fps * CAMPAIGN_CARD_SECONDS;
  const count = versions.length * perCard;
  const cards: HTMLCanvasElement[] = [];
  for (const v of versions) {
    signal.throwIfAborted();
    const canvas = document.createElement("canvas");
    await renderAd(canvas, v.input, width / 1080);
    cards.push(canvas);
  }
  function frame(index: number) {
    if (index % 4 === 0) update("Encoding the vertical clip", 0.1 + 0.8 * index / count);
    return cards[Math.floor(index / perCard)];
  }
  const codec = await avcCodec(width, height, fps);
  if (!codec && !(await vp8Supported(width, height, fps))) throw new Error("This browser cannot make video. Try Chrome or Edge or export the images.");
  const bytes = codec
    ? await encodeMp4(codec, count, width, height, fps, frame, { signal })
    : (await encodeVp8(count, width, height, fps, 1, (i) => [frame(i)], { signal }))[0];
  signal.throwIfAborted();
  update("Saving the clip in Library", 0.93);
  const ext = codec ? "mp4" : "webm";
  const file = new File([bytes as BlobPart], "campaign." + ext, { type: "video/" + ext });
  const asset = await postFile(file, signal, { kinetic: true });
  if (asset.kind !== "video" || !asset.url.startsWith("/api/files/")) throw new Error("The clip could not be saved to this studio. Retry the export.");
  return asset.url;
}
