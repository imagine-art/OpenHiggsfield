import type { Scale } from "@/lib/upscale-lanczos";

export type ResizeDraft = { source: string; scale: Scale };
export const initial: ResizeDraft = { source: "", scale: 2 };

const photo = /^\/api\/files\/(?:uploads|outputs)\/(?:[a-z0-9_-]+\/)*[a-z0-9_-]+(?:\.[a-z0-9_-]+)*\.(?:png|jpe?g|webp)$/i;
export const localPhoto = (url: unknown): url is string => typeof url === "string" && url.length <= 600 && photo.test(url);

export function restoreResize(value: unknown): ResizeDraft | null {
  if (!value || typeof value !== "object" || !("source" in value) || !("scale" in value)) return null;
  const { source, scale } = value;
  return (localPhoto(source) || source === "") && (scale === 2 || scale === 4) ? { source, scale } : null;
}

const missing = "The studio couldn’t open this image. Try again or pick another image.";
export async function readLocalPhoto(source: string, signal: AbortSignal) {
  if (!localPhoto(source)) throw new Error(missing);
  const res = await fetch(source, { cache: "no-store", signal, redirect: "error" });
  if (!res.ok || !/^image\/(jpeg|png|webp)\b/i.test(res.headers.get("content-type") || "")) throw new Error(missing);
  const limit = 25 * 1024 ** 2;
  const smaller = "Choose a PNG, JPEG or WebP under 25 MB.";
  if (Number(res.headers.get("content-length")) > limit) throw new Error(smaller);
  const blob = await res.blob();
  if (blob.size > limit) throw new Error(smaller);
  return blob;
}
