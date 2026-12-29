import { nanoid } from "nanoid";
import { uploadFile } from "@/lib/api";
import { initialDoc, MAX_NODES, type LayerDoc } from "@/lib/layers";
import { MAX_ARCHIVE, openRasterEntries, pngDimensions, rasterDimensions } from "@/lib/layers-archive";
import { toBlob, uploadDerived } from "./render";

function readNumber(element: Element, key: string, fallback: number) {
  const raw = element.getAttribute(key);
  const n = raw === null ? fallback : Number(raw);
  if (!Number.isFinite(n) || Math.abs(n) > 100000 || raw?.trim() === "") throw new Error("A layer has invalid dimensions or position.");
  return n;
}

/** Import a standard PNG stack, preserving hidden layers, position and opacity. */
export async function importOra(file: File, progress: (text: string) => void): Promise<LayerDoc> {
  if (file.size > MAX_ARCHIVE) throw new Error("Choose an OpenRaster file up to 64 MB.");
  const { read, xml } = openRasterEntries(new Uint8Array(await file.arrayBuffer()));
  const root = new DOMParser().parseFromString(xml, "application/xml").documentElement;
  const stack = root.firstElementChild;
  if (root.tagName !== "image" || root.children.length !== 1 || stack?.tagName !== "stack") {
    throw new Error("This file has no readable OpenRaster layer list.");
  }
  if (stack.children.length < 1 || stack.children.length > MAX_NODES) throw new Error(`Import an image with 1–${MAX_NODES} layers.`);
  const { width, height } = rasterDimensions(readNumber(root, "w", 0), readNumber(root, "h", 0));
  let pixels = width * height;
  const blobs = new Map<string, Blob>();
  const layers = Array.from(stack.children).reverse().map((item) => {
    if (item.tagName !== "layer" || item.childElementCount || (item.getAttribute("composite-op") ?? "svg:src-over") !== "svg:src-over") {
      throw new Error("Use ungrouped PNG layers with Normal blending. Flatten any special effects before importing.");
    }
    const opacity = readNumber(item, "opacity", 1);
    const visibility = item.getAttribute("visibility") ?? "visible";
    if (opacity < 0 || opacity > 1 || !["hidden", "visible"].includes(visibility)) throw new Error("A layer has invalid visibility or opacity.");
    const path = item.getAttribute("src") ?? "";
    if (!path.startsWith("data/") || !/\.png$/i.test(path)) throw new Error("OpenRaster import needs embedded PNG layers.");
    if (blobs.has(path)) throw new Error("Save a separate PNG for each layer before importing.");
    const bytes = read(path);
    const { width: w, height: h } = pngDimensions(bytes);
    pixels += w * h;
    if (pixels > 48 * 1024 * 1024) throw new Error("Use a smaller OpenRaster project. The canvas and its layers together exceed 48 megapixels.");
    const blob = new Blob([bytes as BlobPart], { type: "image/png" });
    blobs.set(path, blob);
    return {
      name: item.getAttribute("name")?.trim().slice(0, 80) || "Imported layer",
      x: readNumber(item, "x", 0), y: readNumber(item, "y", 0), w, h, hidden: visibility === "hidden", opacity, blob,
    };
  });

  // Build the preview from the same layers that will be imported, never from an untrusted mergedimage.
  const scene = Object.assign(document.createElement("canvas"), { width, height });
  const ctx = scene.getContext("2d")!;
  for (const { blob, w, h, hidden, opacity, x, y } of layers) {
    const image = await createImageBitmap(blob).catch(() => { throw new Error("A layer could not be opened. Export the file again."); });
    try {
      if (image.width !== w || image.height !== h) throw new Error("A layer's dimensions do not match the image.");
      if (!hidden) {
        ctx.globalAlpha = opacity;
        ctx.drawImage(image, x, y);
      }
    } finally {
      image.close();
    }
  }
  const preview = new File([await toBlob(scene)], "openraster.png", { type: "image/png" });
  scene.width = 1;
  const doc = initialDoc((await uploadFile(preview)).url, width, height);
  doc.nodes = [];
  for (const [z, { blob, ...layer }] of layers.entries()) {
    progress(`Importing layer ${z + 1} of ${layers.length}…`);
    const src = await uploadDerived(blob, "imported-layer");
    const natural: [number, number] = [layer.w, layer.h];
    doc.nodes.push({
      ...layer, id: nanoid(8), z, src, natural, revision: 0, rotation: 0,
      revisions: [{ label: "Imported", src, natural, at: Date.now() }],
    });
  }
  return doc;
}
