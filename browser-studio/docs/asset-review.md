# Browser media and dependencies

Reviewed 29 December 2026. This review covers the browser studio and its first-use downloads. Connections to independently installed software and provider accounts remain separate.

## What ships

The [notice generator](../scripts/notices.mjs) reads the production dependency tree, checks package licences and includes text for adapted code from the [source ledger](../scripts/borrowed.json). The current [summary](../THIRD-PARTY-NOTICES.md) lists 15 credited projects and 49 packages. The three Embla Carousel packages share the [MIT licence at release 8.6.0](https://github.com/davidjerleke/embla-carousel/blob/v8.6.0/LICENSE). Full notices ship alongside the page. For the ONNX Runtime packages, the [v1.30.0 MIT licence](https://github.com/microsoft/onnxruntime/blob/v1.30.0/LICENSE) is kept locally. The transitive [guid-typescript package](https://www.npmjs.com/package/guid-typescript/v/1.0.9) declares ISC and lists its author. Its tarball omits a licence file, so the notices include the author metadata and [ISC text](https://spdx.org/licenses/ISC.html).

The [preview recipes](preview-media.json) describe 58 stills and six silent four-second clips rendered from the studio’s procedural scenes. They replace inherited example media with uncertain permissions. The browser model results in [local-runs](local-runs/) record their prompts, model releases and file hashes.

The comparison slider also includes one [transparent PNG](../apps/web/public/example-cutout.png), created from the studio’s [procedural product shot](../apps/web/public/reel/product-shot.jpg). The [local record](local-runs/cutout.json) identifies the 600 × 640 example, model and output hash. The [U²-NetP model card](https://huggingface.co/nfa04/u2netp-onnx) identifies [U²-Net](https://github.com/xuebinqin/U-2-Net) as the Apache-2.0 source. The ONNX file is distributed through [rembg](https://github.com/danielgatis/rembg), whose preprocessing code is MIT licensed. The [pinned revision](https://huggingface.co/nfa04/u2netp-onnx/tree/8e72726f035efc3d1918c96b020d536f2b69ba0c) and [worker](../packages/on-device/src/subject-worker.js) use SHA-256 `309c8469258dda742793dce0ebea8e6dd393174f89934733ecc8b14c76f4ddd8`. The PNG ships in the site. The weights are separate.

## What downloads on demand

| Use | Model terms |
| --- | --- |
| Pixel art | [Mini Pixel Art L-P1](https://huggingface.co/AnticPan/mini-pixel-art), MIT |
| English voice | [Kokoro-82M v1.0 ONNX](https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX), Apache-2.0, with [CMUdict](../licenses/cmudict.txt) pronunciation data under its BSD terms |
| English captions | [Whisper tiny.en](https://huggingface.co/Xenova/whisper-tiny.en), Apache-2.0 |
| Quick subject cutout | [U²-NetP ONNX](https://huggingface.co/nfa04/u2netp-onnx), Apache-2.0. The launcher can serve a verified local copy. Otherwise the first use needs 4,574,861 bytes of weights. |
| Foreground masks | [BiRefNet lite](https://huggingface.co/studioludens/birefnet-lite-512), MIT, or [MODNet](https://huggingface.co/Xenova/modnet), Apache-2.0 |
| Depth | [Depth Anything V2 Small](https://huggingface.co/onnx-community/depth-anything-v2-small), Apache-2.0 |
| Enlargement | [Real-ESRGAN](https://github.com/xinntao/Real-ESRGAN/blob/master/LICENSE), BSD-3-Clause |
| Paired image and video | [Z-Image Turbo](https://huggingface.co/Comfy-Org/Z-Image-Turbo) and [Wan 2.1 VACE](https://huggingface.co/Wan-AI/Wan2.1-VACE-1.3B), Apache-2.0 |

For optional ComfyUI graphs, review the [individual file sources](../packages/providers/src/workflows/weights.json) and terms before installing. SDXL and SD 1.5 require a manual choice and separate review of use restrictions. The launcher talks to ComfyUI as a separate application.

## Replacements

- **Erase and Layers** use the MIT [massless](https://github.com/ChuckGPTX/massless) PatchMatch implementation with two resolution limits. The [MI-GAN authors](https://github.com/Picsart-AI-Research/MI-GAN#license) exclude their pretrained weights from the MIT code licence. The previous model download was removed.
- **Voice** uses the pronunciation dictionary and browser ONNX package. The studio omits the eSpeak-based phonemizer.
- **Video and audio export** use browser codecs, [oflow](https://github.com/anvaka/oflow), [MP4Box.js](https://github.com/gpac/mp4box.js) and [mp4-muxer](https://github.com/Vanilagy/mp4-muxer). The previous FFmpeg WebAssembly core download was removed.

## Check a build

From `browser-studio`, run `npm run check`, then `node scripts/render-previews.mjs --check` and `node scripts/check-licensed-assets.mjs`. The second script checks the built credits, all 64 preview hashes, the cutout result and original input, the bundled WebAssembly bytes, the image worker download manifest and both offline erase modes. An unexpected media or weight file fails the inventory check. `node scripts/check-video-export.mjs` tests actual browser exports with remote requests blocked.
