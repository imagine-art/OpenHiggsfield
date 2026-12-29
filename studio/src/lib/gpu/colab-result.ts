import { sniffMedia } from "@/lib/sniff";

// Match the notebook's result size limit. A checksum proves the transfer, not that ComfyUI
// wrote a complete picture or video. Some browsers will still display a truncated download.
const MAX_BYTES = 64 * 2 ** 20;
const INCOMPLETE = "The notebook file is incomplete. Download the original result again.";

/** The ACE-Step notebook writes a 30-second MPEG-1 Layer III stream with an optional ID3v2 header.
 * Check every frame boundary. A browser may happily play only the start of a cut-off MP3. */
function completeInstrumental(bytes: Uint8Array) {
  const bitrates = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320];
  const rates = [44100, 48000, 32000];
  let offset = 0, seconds = 0;
  if (bytes[0] === 73 && bytes[1] === 68 && bytes[2] === 51) {
    if (bytes.length < 10 || bytes.subarray(6, 10).some(b => b > 127)) return false;
    offset = 10 + bytes.subarray(6, 10).reduce((n, b) => n * 128 + b, 0);
  }
  while (offset < bytes.length) {
    if (offset + 4 > bytes.length || bytes[offset] !== 255 || (bytes[offset + 1] & 254) !== 250) return false;
    const header = bytes[offset + 2];
    const kbps = bitrates[header >>> 4], rate = rates[(header >>> 2) & 3];
    if (!kbps || !rate) return false;
    offset += Math.floor(144000 * kbps / rate) + ((header >>> 1) & 1);
    seconds += 1152 / rate;
    if (seconds > 31) return false;
  }
  return offset === bytes.length && seconds >= 29;
}

/** Check the boundaries of the MP4 boxes, including a fast-start movie cut off inside mdat. */
function completeMovie(bytes: DataView) {
  let movie = false;
  let media = false;
  for (let at = 0, boxes = 0; at < bytes.byteLength; boxes++) {
    const left = bytes.byteLength - at;
    if (left < 8 || boxes >= 4096) return false;
    let size = bytes.getUint32(at) || left;
    const tag = bytes.getUint32(at + 4);
    const header = size === 1 ? 16 : 8;
    if (header === 16) {
      if (left < 16 || bytes.getUint32(at + 8) !== 0) return false;
      size = bytes.getUint32(at + 12);
    }
    if (size < header || size > left) return false;
    if (tag === 0x6d6f6f76 && size > header) movie = true; // moov
    if (tag === 0x6d646174 && size > header) media = true; // mdat
    at += size;
  }
  return movie && media;
}

export async function checkNotebookFile(file: Blob, signal: AbortSignal) {
  signal.throwIfAborted();
  if (file.size > MAX_BYTES) throw new Error("Notebook results must be 64 MB or smaller.");
  const head = new Uint8Array(await file.slice(0, 64).arrayBuffer());
  if (sniffMedia(head)?.contentType !== file.type) throw new Error(INCOMPLETE);
  if (file.type === "image/png") {
    // Real-ESRGAN scales the notebook's 2 MP input by four along each axis.
    if (file.size < 45) throw new Error(INCOMPLETE);
    const info = new DataView(head.buffer);
    const w = info.getUint32(16), h = info.getUint32(20);
    if (info.getUint32(12) !== 0x49484452 || !w || !h || w > 8192 || h > 8192 || w * h > 32_000_000)
      throw new Error("Check the dimensions of the PNG downloaded from Colab.");
    const end = new DataView(await file.slice(-12).arrayBuffer());
    if (end.getUint32(0) !== 0 || end.getUint32(4) !== 0x49454e44 || end.getUint32(8) !== 0xae426082) throw new Error(INCOMPLETE);
  } else if (file.type === "audio/mpeg") {
    if (!completeInstrumental(new Uint8Array(await file.arrayBuffer()))) throw new Error(INCOMPLETE);
  } else if (file.type !== "video/mp4" || !completeMovie(new DataView(await file.arrayBuffer()))) {
    throw new Error(INCOMPLETE);
  }
  signal.throwIfAborted();
}

/** Require a decoded picture or a playable first video frame before saving a result to Library. */
export async function verifyColabResult(file: File, signal: AbortSignal) {
  await checkNotebookFile(file, signal);
  const url = URL.createObjectURL(file);
  const video = file.type === "video/mp4" ? document.createElement("video") : null;
  const player = video ?? (file.type === "audio/mpeg" ? document.createElement("audio") : null);
  const media = player ?? new Image();
  try {
    await new Promise<void>((resolve, reject) => {
      const fail = () => done(new Error("This browser could not decode the notebook result. Check the file in Colab."));
      const cancel = () => done(signal.reason);
      const timeout = setTimeout(fail, 20_000);
      function done(error?: unknown) {
        clearTimeout(timeout);
        signal.removeEventListener("abort", cancel);
        if (error) reject(error);
        else resolve();
      }
      signal.addEventListener("abort", cancel, { once: true });
      if (signal.aborted) return cancel();
      media.onerror = fail;
      if (player) {
        player.preload = "auto";
        player.muted = true;
        if (video) video.playsInline = true;
        player.onloadeddata = () => {
          if ((!video || (video.videoWidth && video.videoHeight)) && Number.isFinite(player.duration) && player.duration > 0) done();
          else fail();
        };
        player.src = url;
      } else {
        const image = media as HTMLImageElement;
        image.src = url;
        void image.decode().then(() => done(), fail);
      }
    });
    const picture = media as HTMLImageElement;
    return player
      ? { width: video?.videoWidth ?? 0, height: video?.videoHeight ?? 0 }
      : { width: picture.naturalWidth, height: picture.naturalHeight };
  } finally {
    media.onerror = null;
    if (player) player.onloadeddata = null;
    media.removeAttribute("src");
    player?.load();
    URL.revokeObjectURL(url);
  }
}
