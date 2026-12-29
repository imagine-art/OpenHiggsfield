import { zipSync, strToU8 } from "fflate";
import { type Block, checkFile, figmaSvg, type Host, HOSTS, readSize, scriptFor, texturePath } from "./package";

async function loadClip(file: File) {
  const el = document.createElement("video");
  el.preload = "metadata";
  const url = URL.createObjectURL(file);
  try {
    await new Promise<void>((resolve, reject) => {
      const fail = () => reject(Error("This browser cannot open the clip. Try a different MP4."));
      const timer = setTimeout(fail, 15000);
      el.onerror = () => { clearTimeout(timer); fail(); };
      el.onloadedmetadata = () => {
        clearTimeout(timer);
        if (el.videoWidth && el.videoHeight && Number.isFinite(el.duration) && el.duration > 0) resolve();
        else fail();
      };
      el.src = url;
    });
  } finally {
    el.removeAttribute("src");
    el.load();
    URL.revokeObjectURL(url);
  }
}

function dataURL(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(Error("The PNG could not be read."));
    reader.onload = () => resolve(String(reader.result).split(",")[1]);
    reader.readAsDataURL(file);
  });
}

async function square(image: ImageBitmap) {
  const canvas = Object.assign(document.createElement("canvas"), { width: 64, height: 64 });
  const g = canvas.getContext("2d")!;
  const side = Math.min(image.width, image.height);
  g.fillStyle = "#fff";
  g.fillRect(0, 0, 64, 64);
  g.imageSmoothingEnabled = false;
  g.drawImage(image, (image.width - side) / 2, (image.height - side) / 2, side, side, 0, 0, 64, 64);
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/png"));
  if (!blob) throw Error("Try another picture.");
  return new Uint8Array(await blob.arrayBuffer());
}

export async function transfer(host: Host, file: File, block: Block) {
  const video = checkFile(host, file);
  const data = new Uint8Array(await file.arrayBuffer());
  const entries: Record<string, Uint8Array> = {};
  if (video) {
    if (String.fromCharCode(...data.subarray(4, 8)) !== "ftyp") throw Error("Choose a standard MP4.");
    await loadClip(file);
  } else {
    const dimensions = readSize(data);
    const image = await createImageBitmap(file).catch(() => { throw Error("Choose a readable PNG."); });
    try {
      if (host === "plugins/minecraft") {
        const pixels = await square(image);
        entries["pack.mcmeta"] = strToU8(JSON.stringify({ pack: { pack_format: 15, description: "Studio • " + block.replace("_", " ") } }));
        entries[texturePath(block)] = pixels;
        entries["pack.png"] = pixels;
      }
      if (host === "plugins/figma") entries["artwork.svg"] = strToU8(figmaSvg(dimensions, await dataURL(file)));
    } finally { image.close(); }
  }
  if (host !== "plugins/minecraft") {
    entries[video ? "media.mp4" : "media.png"] = data;
    const script = scriptFor(host, video);
    if (script) entries[script.name] = strToU8(script.code);
    entries["README.txt"] = strToU8("Extract all files into a new folder. Read any script before using it.\n\n" + HOSTS[host][1]);
  }
  return new Blob([zipSync(entries, { level: 0 })], { type: "application/zip" });
}
