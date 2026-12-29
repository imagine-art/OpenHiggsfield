// Original silent motion cards and a still reference, created in the local browser.
import { createRequire } from "node:module";

export async function cards(page) {
  await page.addScriptTag({ path: createRequire(import.meta.url).resolve("mp4-muxer") });
  const picture = await page.evaluate(() => {
    const c = Object.assign(document.createElement("canvas"), { width: 640, height: 640 });
    const g = c.getContext("2d");
    g.fillStyle = "#182f5a";
    g.fillRect(0, 0, 640, 640);
    g.fillStyle = "#ffb24b";
    g.beginPath();
    g.arc(320, 320, 192, 0, Math.PI * 2);
    g.fill();
    return c.toDataURL("image/png").split(",")[1];
  });
  return {
    video: { name: "Umbra.mp4", mimeType: "video/mp4", buffer: await createMovie(page, 0) },
    picture: { name: "Orbit.png", mimeType: "image/png", buffer: Buffer.from(picture, "base64") },
  };
}
async function createMovie(page, exposure) {
  const text = await page.evaluate(async (exposure) => {
    const width = 640, height = 360, fps = 12;
    const canvas = Object.assign(document.createElement("canvas"), { width, height });
    const g = canvas.getContext("2d");
    const target = new window.Mp4Muxer.ArrayBufferTarget();
    const muxer = new window.Mp4Muxer.Muxer({ target, fastStart: "in-memory", video: { codec: "avc", width, height, frameRate: fps } });
    let failure;
    const encoder = new VideoEncoder({
      output: (chunk, metadata) => muxer.addVideoChunk(chunk, metadata),
      error: (error) => { failure = error; },
    });
    encoder.configure({ codec: "avc1.42001f", width, height, framerate: fps, bitrate: 400000, avc: { format: "avc" } });
    const shade = (colors) => "rgb(" + colors.map((n) => Math.round(n * 2 ** exposure)).join(",") + ")";
    for (let i = 0; i < 96; i++) {
      g.fillStyle = shade(i < 48 ? [27, 45, 80] : [247, 238, 220]);
      g.fillRect(0, 0, width, height);
      g.fillStyle = shade([170, 107, 33]);
      g.fillRect(0, 260, width, 100);
      g.beginPath();
      g.arc(80 + i * 5, 180, 60, 0, Math.PI * 2);
      g.fill();
      const frame = new VideoFrame(canvas, { timestamp: Math.round(i * 1e6 / fps), duration: Math.round(1e6 / fps) });
      encoder.encode(frame, { keyFrame: i % fps === 0 });
      frame.close();
    }
    await encoder.flush();
    if (failure) throw failure;
    encoder.close();
    muxer.finalize();
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(new Blob([target.buffer], { type: "video/mp4" }));
    });
  }, exposure);
  return Buffer.from(text.split(",")[1], "base64");
}
