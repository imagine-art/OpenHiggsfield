import { orientedImageSize } from "@/lib/image-size";
import { enlargeRgba, outputSize, type Scale } from "@/lib/upscale-lanczos";

export type ResizeUpdate = { percent: number } | { result: Blob } | { error: string };
const send = (update: ResizeUpdate) => self.postMessage(update);

self.onmessage = async ({ data: { blob, scale } }: MessageEvent<{ blob: Blob; scale: Scale }>) => {
  try {
    // Read dimensions before allocating an image. Recheck against the decoder's actual size.
    const size = orientedImageSize(new Uint8Array(await blob.slice(0, 1024 * 1024).arrayBuffer()));
    if (!size) throw new Error("Try saving the image as a PNG or JPEG and opening it again.");
    outputSize(size.width, size.height, scale);
    const image = await createImageBitmap(blob);
    const { width, height } = image;
    outputSize(width, height, scale);
    const canvas = new OffscreenCanvas(width, height);
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Use a browser with image processing support, such as Chrome.");
    ctx.drawImage(image, 0, 0);
    image.close();
    const pixels = ctx.getImageData(0, 0, width, height);
    const next = enlargeRgba(pixels.data, width, height, scale, (percent) => send({ percent }));
    canvas.width = next.width;
    canvas.height = next.height;
    ctx.putImageData(new ImageData(next.data, next.width, next.height), 0, 0);
    send({ result: await canvas.convertToBlob({ type: "image/png" }) });
  } catch (error) {
    send({ error: error instanceof Error && error.name === "Error" ? error.message : "Couldn’t resize that image. Try a smaller PNG or JPEG in a recent browser." });
  }
};
