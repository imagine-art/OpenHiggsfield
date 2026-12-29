/**
 * Body Double Live off the main thread: camera frames in (ImageBitmap), each person's body out, ready to draw
 * (positions and normals in three.js space). InstantHMR runs here on WebGPU or WebAssembly (src/lib/body-double/hmr.ts),
 * so the page keeps drawing the camera at its own frame rate. Nothing leaves the browser.
 */
import { createHmr, type DrawBody, type Hmr, toDrawBody } from "@/lib/body-double/hmr";
import { createPose, topology } from "@/lib/body-double/pose";
import { createOutlineFinder, type Outline, type OutlineFinder, outlineBox } from "@/lib/body-double/outline";

export type LiveRequest =
  | { type: "start"; pose?: Uint8Array<ArrayBuffer> }
  | { type: "frame"; bitmap: ImageBitmap; width: number; height: number; at: number }
  | { type: "reset" };

export type LiveReply =
  | { type: "progress"; share: number }
  | { type: "ready"; faces: Uint32Array; engine: Hmr["engine"] | "Pose" }
  | { type: "body"; body: DrawBody; outline: Outline | null; focal: number; width: number; height: number; at: number; ms: number }
  | { type: "skip"; at: number }
  | { type: "error"; message: string };

const post = (r: LiveReply, transfer: Transferable[] = []) => (self as unknown as Worker).postMessage(r, transfer);

let tracker: Awaited<ReturnType<typeof createPose>> | null = null;
let hmr: Hmr | null = null;
/** The full outline (MediaPipe person segmenter); Live goes on with the body alone if it can't load. */
let outlines: OutlineFinder | null = null;
let starting: Promise<void> | null = null;

self.onmessage = async (e: MessageEvent<LiveRequest>) => {
  const m = e.data;
  if (m.type === "start") {
    if (m.pose) {
      try {
        tracker = await createPose(m.pose);
        post({ type: "ready", faces: topology(), engine: "Pose" });
      } catch (err) {
        post({ type: "error", message: err instanceof Error ? err.message : "Couldn’t load the pose tracker. Check the tracking runtime." });
      }
      return;
    }
    starting ??= createHmr((share) => post({ type: "progress", share }))
      .then((h) => {
        hmr = h;
        // A copy: the worker keeps its own faces for the normals.
        post({ type: "ready", faces: h.faces.slice(), engine: h.engine });
        // The outline loads after the body (one GPU set-up at a time); frames until then carry no outline.
        createOutlineFinder()
          .then((o) => (outlines = o))
          .catch(() => (outlines = null));
      })
      .catch((err: unknown) => {
        starting = null;
        post({ type: "error", message: err instanceof Error ? err.message : "Live didn't start" });
      });
    return;
  }
  if (m.type === "reset") {
    hmr?.resetTrack();
    return;
  }
  if (tracker) {
    try {
      const start = performance.now();
      const result = tracker(m.bitmap, m.width, m.height, m.at);
      if (!result) return post({ type: "skip", at: m.at });
      const { body, focal } = result;
      post({ type: "body", body, focal, outline: null, width: m.width, height: m.height, at: m.at, ms: performance.now() - start },
        [body.positions.buffer, body.normals.buffer]);
    } catch {
      post({ type: "error", message: "Could not track that frame. Choose a clear, well-lit clip and try again." });
    } finally {
      m.bitmap.close();
    }
    return;
  }
  if (!hmr) {
    m.bitmap.close();
    post({ type: "skip", at: m.at });
    return;
  }
  const t0 = performance.now();
  try {
    // The outline first: it covers clothes and hair, and its box is where the body model looks this frame.
    let outline: Outline | null = null;
    try {
      outline = outlines ? await outlines.find(m.bitmap, m.width, m.height, m.at) : null;
    } catch {
      outline = null;
    }
    const res = await hmr.step(m.bitmap, m.width, m.height, m.at / 1000, outline && outlineBox(outline, m.width, m.height));
    const body = toDrawBody(res.verts, res.cam, hmr.faces);
    const transfer: Transferable[] = [body.positions.buffer, body.normals.buffer];
    if (outline) transfer.push(outline.data.buffer);
    post({ type: "body", body, outline, focal: res.f, width: m.width, height: m.height, at: m.at, ms: performance.now() - t0 }, transfer);
  } catch (err) {
    post({ type: "error", message: err instanceof Error ? err.message : "Live stopped" });
  } finally {
    m.bitmap.close();
  }
};
