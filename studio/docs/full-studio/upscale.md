# Upscale

## Choose how to enlarge a still

On a self-hosted owner installation, open **Upscale → Image → Enlarge locally**. Add a PNG, JPEG or WebP from the computer or this Library. Pick **2×** or **4×**, then **Enlarge**. Use the comparison handle or the arrow keys. Download the PNG or save it to Library and open the saved result.

This option enlarges existing pixels with Lanczos interpolation. It does not use AI, download models or add new detail. Processing runs in a browser worker. Files added through the picker go to the studio’s Library. The draft stores the local file reference and scale for this viewer in this tab. Save or download the result before reloading. Resize reads up to 25 MiB and limits the output to 16,777,216 pixels with no side above 8192 pixels. Animated formats produce a single still.

The main composer remains available for model-based image and video upscaling. Its resolution, frame rate, dynamic range and export options depend on the selected model and setup. This review did not submit model jobs.

## Screen review

The signed-out image (`/upscale`) and video (`/upscale/video`) addresses returned a loading view with no accessible editor at either review width. The comparison used those pages in memory, plus the public guide (`/creator-hub/help-center/tools/how-do-i-use-upscale`) for the controls. No login was used. The signed-in editor geometry could not be compared.

| Width | Public view | Local controls |
| --- | --- | --- |
| 1440 × 960 | Navigation over the waiting screen | Main navigation, title bar, setup and five mode tabs. The image tab adds a local-resize action above the centered model composer. Model search and settings open beside the controls. |
| 390 × 844 | Waiting screen with no available editor | Compact setup controls, scrollable tabs, bottom navigation and model and settings sheets. The comparison and two save actions stack vertically in the resize dialog. |

## Sources and limits

The studio keeps [Fuobe](https://github.com/workingprototype/Fuobe) (MIT) for mode controls, uploads, before/after comparison, draft handling and Library. We checked [Real-ESRGAN](https://github.com/xinntao/Real-ESRGAN) and [RIFE](https://github.com/hzwer/ECCV2022-RIFE) for the existing model lanes. Neither replaces a deterministic no-model enlargement. Existing Canvas and Layers previews use browser scaling without this filter. [Sharp](https://github.com/lovell/sharp) uses a [cubic interpolator for enlargement](https://sharp.pixelplumbing.com/api-resize/), and [pica](https://github.com/nodeca/pica) is outside the installed dependency set. The separate original kernel uses a normalized six-tap Lanczos window, premultiplied alpha and linear-light colors. Six cached source rows keep intermediate memory bounded. Sharp is used only to prepare and inspect local test images.

## Verify

Start the illustrated production copy in local owner mode on an isolated data directory. Use demo mode off. Substitute its port below and set `CHROMIUM_PATH` to a local Chrome executable if needed.

```sh
node scripts/check-upscale-flow.mjs --run 3435
node scripts/check-upscale-flow.mjs
npx --no-install vitest run tests/upscale*.test.ts tests/image-studios.test.ts tests/slot-and-picker-focus.test.ts tests/compare-source.test.ts tests/studio-drafts.test.ts tests/instant-tabs.test.ts --maxWorkers=1
```

The first command opens both image addresses and all four clip modes, checks model search, settings, mode reload and Back. It adds an original transparent 768 × 448 test illustration, interrupts a file read, retries, enlarges to 1536 × 896, restores the source and scale after reload, stops a worker during processing, retries to 3072 × 1792 and adjusts the comparison by keyboard. It checks the PNG dimensions, selected pixels and transparency, compares the saved bytes against the download, opens the Library viewer and removes the two test uploads at each width. The second command verifies local artifacts under `coverage/upscale-flow`. These are resampling checks and do not count toward any model-generation requirement.

The production test also changed and restored a choice in Video, FPS Boost, SDR to HDR and Export at each width. It found four resolution choices, five frame rates, three HDR formats and six export formats. The focused suite passed 109 tests. The review found one tooltip obscuring the source instructions when the dialog opened. Initial focus now lands on its title and the source is marked required.
