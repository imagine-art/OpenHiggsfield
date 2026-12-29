# OpenHiggsfield

The full studio with its own server, library and database. For the version that runs in a browser without installing anything, open the [browser studio](https://imagine-art.github.io/OpenHiggsfield/).

Plan scenes, make images and video, then cut clips with sound and captions. The full studio runs in a browser with a local Next.js server. You supply the models or compute.

[Open the browser studio](../browser-studio/README.md) · [Check your GPU](../runtime/README.md) · [Read the manual](docs/FEATURES.md)

## Let your Mac or PC pick the first image model

**Check your computer once. See the model, download size and licence before spending a byte on weights.** The [local image runner](../runtime/README.md) checks GPU memory, Apple unified memory, disk space and existing checkpoints. It recommends SDXL Base or SD 1.5 when one fits. Approve the download and it verifies the file and installs it into ComfyUI.

For the **browser studio**, run `cd browser-studio` and `npm start` from this checkout. In **Sources → Find a model for my computer**, paste the runner token and choose **Check computer**. Review the suggestion, then choose **Accept license and download → Open Image** once the checkpoint is ready.

<h3>24 studios, 134 apps, 363 effects and moves</h3>

<details><summary>108 camera motions (mix compatible moves), 255 effects and 134 apps</summary>

- <b>108 camera motions.</b> In Video, combine two different moves. Only the first can require an end frame.
- <b>255 effects.</b> Animate a still or supply two images for a transition.
- <b>134 apps.</b> Start with a task such as removing a background.
</details>

## Quick start

Use Node.js 22.23 or later and pnpm 10.34.9.

```sh
git clone https://github.com/imagine-art/OpenHiggsfield.git
cd OpenHiggsfield/studio
pnpm install --frozen-lockfile
pnpm dev
```

If your shell cannot find `pnpm` and Corepack is available, use `corepack pnpm install --frozen-lockfile` and `corepack pnpm dev`.

Open [localhost:3000](http://localhost:3000). Choose **Best model for my computer** to check for a local model or **Choose a model** to pick one. Review the download size and licence before installing weights. [Local setup and model sizes](docs/full-studio/open-models.md)

The server listens on this computer only. For deliberate network access, see [self-hosting](docs/SELF-HOSTING.md) before using `pnpm dev:network`, `pnpm start:network` or `start.bat network`.

## Choose where to run a model

1. **Your computer** — Start ComfyUI with your chosen models and nodes. Choose **Settings → ComfyUI → Check models** (usually `http://127.0.0.1:8188`). Open an installed model in Image or review the suggested download, licence and checksum. After installing, check again. With placeholder results off, run one image and open it in Library.
2. **Google Colab** — Upload the [notebook](notebooks/OpenHiggsfield-Colab.ipynb) to Colab and choose a GPU. Run steps 1–3 and download the result. Choose **Import step 3 result** in Settings → Google Colab. With paid units left, step 4 can pair Image, Edit (whole-picture restyling), Video or image Upscale. Only **Run on Colab** uses the paired GPU. GPU access depends on your plan and availability. [Pairing and shutdown guide](docs/run-on-google-colab.md)
3. **Your API key** — Add your own ImagineArt, fal or Replicate key in Settings. Choose a compatible cloud model. The shared composer asks you to confirm the provider and shows a model estimate when available. Specialized tools can submit directly. Providers receive your inputs and may charge you.

The manifest lists 286 API-format workflows, 252 of them validated according to inherited flags. Two new Wan 2.1 Compact workflows have structural checks only. Only 198 have matching acceptance records for the current files. Run `node scripts/comfy/audit-acceptance.mjs` to check. Queue acceptance alone says nothing about completed renders.

Some [tools](docs/FEATURES.md) require FFmpeg or additional node packs. Back up `data/secrets.key` securely with the database.

## Optional tracking

Before starting the server, run `python3 scripts/setup-tracking.py` with Python 3.9+ to download and verify ONNX Runtime Web, MediaPipe and three vision models. Review the [model terms](CREDITS.md) first. Body Double Live also needs your own licensed `instanthmr-nano-w16.onnx` and `mhr-body.onnx`. Add `--body-models /path/to/folder` to install them.

The separate browser studio has an [interactive GPU notebook](../runtime/Studio-Colab.ipynb) for manual import and a [helper guide](../runtime/README.md) for provider setup.

## Credits and licence

[Based on Fuobe by workingprototype and the Fuobe contributors (MIT)](https://github.com/workingprototype/Fuobe). The [original MIT licence](licenses/Fuobe-MIT.txt) applies to that code. OpenHiggsfield additions use [Apache-2.0](LICENSE). See [NOTICE](NOTICE) and [third-party credits](CREDITS.md) for attribution and separate model licences.

This edition uses illustrated covers in place of recorded previews. See [source edition](docs/source-edition.md).

## Verification

See [how to repeat the checks](docs/verify-local.md).

- **Real local runs** — On an M4 Pro with 24 GB of unified memory, Z-Image Turbo produced a 1024 × 1024 image in 104 seconds from the Image screen. The Library download matched the saved file. Kokoro produced speech, and the browser pixel-art model produced a small sprite. Times vary by hardware, prompt and model load.
- **Workflow checks** — All 286 graph structures passed. See [workflow readiness](docs/full-studio/checked-workflows.md) for extension requirements and the distinction between checking a graph and rendering its output.
- **Checked in Chrome** — 290 page URLs at 375, 768 and 1440 pixels across local builds. Checks included editor autosave and MP4 export, simulated billing, local model selection, rejection of damaged notebook files, notebook import and simulated Colab jobs, and loading the tracking models.
- **Checked in WebKit** — 14 main pages at 375 and 1440 pixels.
- **Still unverified** — Live Google Colab pairing, paid provider requests, a completed native video model render on this computer, Body Double with user weights, and physical mobile devices. Simulated jobs only test the surrounding controls.
