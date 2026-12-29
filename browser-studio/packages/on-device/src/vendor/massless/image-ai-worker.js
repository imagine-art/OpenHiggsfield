// The model worker for the Edit page's image tools. Runs ONNX Runtime Web off the main thread so the page
// stays responsive: WebGPU when the browser offers it, WebAssembly otherwise.
// Every runtime and model file is fetched at a pinned version, checked against its SHA-256 before use and
// kept in this browser's Cache API, so later visits load from the device. Images never leave the tab.

import { MODELS } from './image-models.js';
import { fetchVerified, loadRuntime, releaseModels, withModel as runModel } from './model-runtime.js';
import {
  rgbaToCHW, toMatte, upscaleTiled, downsample2x, maskBox, contextRect,
  cropRGBA, cropChannel, resizeRGBA, resizeChannel, pasteHole, fitWithin, ESRGAN_REACH,
} from './image-tools.js';
import { recognize } from '../../speech.ts';
import { inpaint } from './effects.js';

let progress = () => {};
const withModel = (id, fn) => runModel(MODELS[id], fn, progress);

// ---------------------------------------------------------------------------------------------
// Jobs
// ---------------------------------------------------------------------------------------------

async function removeBackground({ model, rgba, w, h }) {
  const birefnet = model === 'birefnet';
  return withModel(model, async ({ session: s, ort, backend }) => {
    progress(1, 'Finding the subject');
    const chw = birefnet
      ? rgbaToCHW(rgba, w, null, [0.485, 0.456, 0.406], [0.229, 0.224, 0.225])
      : rgbaToCHW(rgba, w, null, [0.5, 0.5, 0.5], [0.5, 0.5, 0.5]);
    const name = s.inputNames[0];
    const out = await s.run({ [name]: new ort.Tensor('float32', chw, [1, 3, h, w]) });
    const t = out[s.outputNames[0]];
    if (!t || t.data.length !== w*h) throw Error('The subject outline had the wrong size. Try another cutout method.');
    const matte = toMatte(t.data, birefnet);
    for (const value of Object.values(out)) value.dispose?.();
    return { result: { matte, w, h, backend }, transfer: [matte.buffer] };
  });
}

async function upscale({ rgba, w, h, factor }) {
  return withModel('esrgan', async ({ session: s, ort, backend }) => {
    const core = backend === 'webgpu' ? 320 : 160;
    progress(0, 'Upscaling');
    const up = await upscaleTiled(
      rgba, w, h, 4,
      async (chw, sw, sh) => {
        const input = new ort.Tensor('float32', chw, [1, 3, sh, sw]);
        let out;
        try {
          out = await s.run({ [s.inputNames[0]]: input });
          const tile = out[s.outputNames[0]];
          if (!tile || tile.data.length !== sw*sh*3*16) throw Error('The model returned an incomplete tile.');
          return tile.data.slice();
        } finally {
          input.dispose?.();
          if (out) for (const value of Object.values(out)) value.dispose?.();
        }
      },
      { core, pad: ESRGAN_REACH, onTile: (i, n) => progress(i / n, `Upscaling: part ${i} of ${n}`) },
    );
    const res = factor === 2 ? downsample2x(up.data, up.w, up.h) : up;
    return { result: { data: res.data, w: res.w, h: res.h, backend }, transfer: [res.data.buffer] };
  });
}

async function erase({ rgba, w, h, hole, method }) {
  const box = maskBox(hole, w, h);
  if (!box) throw new Error('Paint over what you want to remove first.');
  if (hole.every(value => value)) throw Error('Leave some background outside your selection.');
  const detailed = method === 'detail';
  // Texture copy (PatchMatch, as in the Video page's clean plate): no download, works anywhere
  progress(0.5, 'Filling in');
  const rect = contextRect(box, w, h, detailed ? 1.5 : 0.75, detailed ? 128 : 32);
  const crop = cropRGBA(rgba, w, rect);
  const holeCrop = cropChannel(hole, w, rect);
  const small = fitWithin(rect.w, rect.h, detailed ? 1024 : 512);
  const c = small.scaled ? resizeRGBA(crop, rect.w, rect.h, small.w, small.h) : crop;
  const hs = small.scaled ? resizeChannel(holeCrop.map((v) => v * 255), rect.w, rect.h, small.w, small.h).map((v) => (v > 0 ? 1 : 0)) : holeCrop;
  const n = small.w * small.h;
  const chans = [0, 1, 2].map((k) => {
    const a = new Float32Array(n);
    for (let i = 0; i < n; i++) a[i] = c[i * 4 + k];
    return a;
  });
  inpaint(chans, small.w, small.h, hs, { budget: detailed ? 52000 : 26000 });
  const filledSmall = new Uint8ClampedArray(n * 4);
  for (let i = 0; i < n; i++) {
    filledSmall[i * 4] = chans[0][i];
    filledSmall[i * 4 + 1] = chans[1][i];
    filledSmall[i * 4 + 2] = chans[2][i];
    filledSmall[i * 4 + 3] = 255;
  }
  const filled = small.scaled ? resizeRGBA(filledSmall, small.w, small.h, rect.w, rect.h) : filledSmall;
  const data = pasteHole(rgba, w, filled, rect, holeCrop);
  return { result: { data, w, h, backend: 'cpu' }, transfer: [data.buffer] };
}

/** Added for OpenHiggsfield: one depth map per picture. Sides must be a multiple of 14. */
async function depth({ rgba, w, h }) {
  return withModel('depth', async ({ session: s, ort, backend }) => {
    progress(1, 'Measuring depth');
    const chw = rgbaToCHW(rgba, w, null, [0.485, 0.456, 0.406], [0.229, 0.224, 0.225]);
    const out = await s.run({ [s.inputNames[0]]: new ort.Tensor('float32', chw, [1, 3, h, w]) });
    const t = out[s.outputNames[0]];
    let lo = Infinity;
    let hi = -Infinity;
    for (const v of t.data) { if (v < lo) lo = v; if (v > hi) hi = v; }
    if (!Number.isFinite(lo) || hi <= lo) throw new Error('The depth model gave no usable answer.');
    const data = Uint8Array.from(t.data, (v) => ((v - lo) / (hi - lo)) * 255);
    const [oh, ow] = t.dims.slice(-2);
    for (const value of Object.values(out)) value.dispose?.();
    return { result: { data, w: ow, h: oh, backend }, transfer: [data.buffer] };
  });
}

// Speech shares the verified files, runtime and serial job queue with the picture tools.
async function transcribe({ samples }) {
  await releaseModels();
  const result = await recognize(samples, await loadRuntime(progress), (file) => fetchVerified(file, 'the caption model', progress), progress);
  return { result, transfer: [] };
}

const JOBS = { transcribe, depth, 'remove-bg': removeBackground, upscale, erase };

// Changed for OpenHiggsfield: one job at a time. Jobs share one model session and one progress callback, so two at once
// mixed up their messages and could leave the second one waiting forever.
let queue = Promise.resolve();
self.onmessage = ({ data }) => { queue = queue.then(() => work(data)); };

async function work({ id, type, payload }) {
  progress = (fraction, label) => self.postMessage({ id, type: 'progress', fraction, label });
  try {
    const job = JOBS[type];
    if (!job) throw new Error(`Unknown job ${type}`);
    const { result, transfer } = await job(payload);
    self.postMessage({ id, type: 'done', result }, transfer);
  } catch (e) {
    const msg = String(e?.message || e);
    const memory = /bad_alloc|out of memory|Aborted|RangeError/i.test(msg);
    self.postMessage({
      id,
      type: 'error',
      message: type === 'transcribe' ? (memory ? 'Not enough memory for captions.' : 'Could not transcribe. Check your connection or try a shorter edit.') : memory ? 'This device ran out of memory for that model. Try a smaller image, or the lighter option.' : msg,
    });
  }
}
